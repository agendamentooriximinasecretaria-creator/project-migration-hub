BEGIN;

-- Bundle de atendimento: caso, agenda, visita e resultado são uma só transação.
-- p_request_id também é o UUID do caso e torna o RPC idempotente sem novas colunas.
CREATE OR REPLACE FUNCTION public.fn_create_service_case_bundle(
  p_request_id uuid,
  p_case_type text,
  p_citizen_id uuid,
  p_reference_year_id uuid DEFAULT NULL,
  p_appointment_date date DEFAULT NULL,
  p_appointment_time text DEFAULT NULL,
  p_situation text DEFAULT NULL,
  p_visit_status text DEFAULT 'agendado',
  p_observation text DEFAULT NULL,
  p_result text DEFAULT NULL,
  p_result_detail text DEFAULT NULL,
  p_assigned_to uuid DEFAULT NULL,
  p_reception_id uuid DEFAULT NULL,
  p_origin text DEFAULT 'app'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_org_id uuid;
  v_case_type public.case_type;
  v_situation public.situation;
  v_visit_status public.visit_status;
  v_final_case_status public.visit_status;
  v_origin text;
  v_existing public.service_cases%ROWTYPE;
  v_appointment_id uuid;
  v_visit_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.fn_can_write() THEN
    RAISE EXCEPTION 'Acesso de escrita não autorizado ou organização suspensa.';
  END IF;
  v_org_id := public.fn_current_org();
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organização do usuário não identificada.';
  END IF;
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Identificador da solicitação é obrigatório.';
  END IF;

  v_case_type := p_case_type::public.case_type;
  v_situation := CASE WHEN NULLIF(BTRIM(p_situation), '') IS NULL THEN NULL ELSE p_situation::public.situation END;
  v_visit_status := COALESCE(NULLIF(BTRIM(p_visit_status), '')::public.visit_status, 'agendado'::public.visit_status);
  v_origin := COALESCE(NULLIF(BTRIM(p_origin), ''), 'app');
  v_final_case_status := CASE
    WHEN NULLIF(BTRIM(p_result), '') IS NOT NULL THEN 'realizado'::public.visit_status
    ELSE v_visit_status
  END;

  -- Serializa reenvios concorrentes com a mesma chave.
  PERFORM pg_advisory_xact_lock(hashtext(v_org_id::text), hashtext(p_request_id::text || ':case'));

  SELECT * INTO v_existing FROM public.service_cases WHERE id = p_request_id;
  IF FOUND THEN
    IF v_existing.organization_id IS DISTINCT FROM v_org_id THEN
      RAISE EXCEPTION 'O identificador desta solicitação já pertence a outro município.';
    END IF;
    IF ROW(
      v_existing.case_type, v_existing.citizen_id, v_existing.reference_year_id,
      v_existing.appointment_date, v_existing.appointment_time, v_existing.situation,
      v_existing.visit_status, v_existing.observation, v_existing.result,
      v_existing.result_detail, v_existing.assigned_to, v_existing.reception_id, v_existing.origin
    ) IS DISTINCT FROM ROW(
      v_case_type, p_citizen_id, p_reference_year_id, p_appointment_date,
      p_appointment_time, v_situation, v_final_case_status,
      NULLIF(BTRIM(p_observation), ''), NULLIF(BTRIM(p_result), ''),
      NULLIF(BTRIM(p_result_detail), ''), p_assigned_to, p_reception_id, v_origin
    ) THEN
      RAISE EXCEPTION 'A chave desta solicitação já foi usada com dados diferentes.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.appointments a WHERE a.case_id = p_request_id)
       OR NOT EXISTS (SELECT 1 FROM public.visits v WHERE v.case_id = p_request_id) THEN
      RAISE EXCEPTION 'Foi encontrado um atendimento incompleto; solicite revisão administrativa antes de reenviar.';
    END IF;
    RETURN p_request_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.citizens c
    WHERE c.id = p_citizen_id AND c.organization_id = v_org_id
  ) THEN
    RAISE EXCEPTION 'Cidadão não encontrado na organização ativa.';
  END IF;

  INSERT INTO public.service_cases (
    id, organization_id, protocol, case_type, citizen_id, reference_year_id,
    appointment_date, appointment_time, situation, visit_status,
    observation, result, result_detail, assigned_to, reception_id, origin
  ) VALUES (
    p_request_id, v_org_id, '', v_case_type, p_citizen_id, p_reference_year_id,
    p_appointment_date, p_appointment_time, v_situation, v_visit_status,
    NULLIF(BTRIM(p_observation), ''), NULLIF(BTRIM(p_result), ''),
    NULLIF(BTRIM(p_result_detail), ''), p_assigned_to, p_reception_id, v_origin
  );

  INSERT INTO public.appointments (
    organization_id, case_id, scheduled_date, scheduled_time, assigned_to, status
  ) VALUES (
    v_org_id, p_request_id, p_appointment_date, p_appointment_time, p_assigned_to,
    CASE WHEN v_visit_status = 'realizado'::public.visit_status
      THEN 'realizado'::public.appointment_status
      ELSE 'agendado'::public.appointment_status
    END
  ) RETURNING id INTO v_appointment_id;

  INSERT INTO public.visits (
    organization_id, case_id, appointment_id, interviewer_id,
    scheduled_date, scheduled_time, status
  ) VALUES (
    v_org_id, p_request_id, v_appointment_id, p_assigned_to,
    p_appointment_date, p_appointment_time, v_visit_status
  ) RETURNING id INTO v_visit_id;

  IF NULLIF(BTRIM(p_result), '') IS NOT NULL THEN
    INSERT INTO public.visit_results (visit_id, result, notes)
    VALUES (v_visit_id, BTRIM(p_result), NULLIF(BTRIM(p_result_detail), ''));
  END IF;

  RETURN p_request_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_create_service_case_bundle(
  uuid, text, uuid, uuid, date, text, text, text, text, text, text, uuid, uuid, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_create_service_case_bundle(
  uuid, text, uuid, uuid, date, text, text, text, text, text, text, uuid, uuid, text
) TO authenticated;

-- Bundle de agendamento: agendamento, visita e atualização do caso são atômicos.
CREATE OR REPLACE FUNCTION public.fn_create_appointment_bundle(
  p_request_id uuid,
  p_case_id uuid,
  p_scheduled_date date,
  p_scheduled_time text DEFAULT NULL,
  p_assigned_to uuid DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_org_id uuid;
  v_existing public.appointments%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.fn_can_write() THEN
    RAISE EXCEPTION 'Acesso de escrita não autorizado ou organização suspensa.';
  END IF;
  v_org_id := public.fn_current_org();
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organização do usuário não identificada.';
  END IF;
  IF p_request_id IS NULL OR p_case_id IS NULL OR p_scheduled_date IS NULL THEN
    RAISE EXCEPTION 'Agendamento, atendimento e data são obrigatórios.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_org_id::text), hashtext(p_request_id::text || ':appointment'));
  SELECT * INTO v_existing FROM public.appointments WHERE id = p_request_id;
  IF FOUND THEN
    IF v_existing.organization_id IS DISTINCT FROM v_org_id THEN
      RAISE EXCEPTION 'O identificador deste agendamento já pertence a outro município.';
    END IF;
    IF ROW(v_existing.case_id, v_existing.scheduled_date, v_existing.scheduled_time, v_existing.assigned_to, v_existing.notes)
       IS DISTINCT FROM ROW(p_case_id, p_scheduled_date, p_scheduled_time, p_assigned_to, NULLIF(BTRIM(p_notes), '')) THEN
      RAISE EXCEPTION 'A chave deste agendamento já foi usada com dados diferentes.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.visits v WHERE v.appointment_id = p_request_id AND v.case_id = p_case_id) THEN
      RAISE EXCEPTION 'Foi encontrado um agendamento sem visita vinculada; solicite revisão administrativa antes de reenviar.';
    END IF;
    RETURN p_request_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.service_cases c
    WHERE c.id = p_case_id AND c.organization_id = v_org_id AND c.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Atendimento não encontrado na organização ativa.';
  END IF;

  INSERT INTO public.appointments (
    id, organization_id, case_id, scheduled_date, scheduled_time, assigned_to, status, notes
  ) VALUES (
    p_request_id, v_org_id, p_case_id, p_scheduled_date, p_scheduled_time,
    p_assigned_to, 'agendado'::public.appointment_status, NULLIF(BTRIM(p_notes), '')
  );

  INSERT INTO public.visits (
    organization_id, case_id, appointment_id, interviewer_id,
    scheduled_date, scheduled_time, status
  ) VALUES (
    v_org_id, p_case_id, p_request_id, p_assigned_to,
    p_scheduled_date, p_scheduled_time, 'agendado'::public.visit_status
  );

  UPDATE public.service_cases
  SET appointment_date = p_scheduled_date,
      appointment_time = p_scheduled_time,
      assigned_to = p_assigned_to,
      visit_status = 'agendado'::public.visit_status
  WHERE id = p_case_id AND organization_id = v_org_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi possível atualizar o atendimento associado ao agendamento.';
  END IF;

  RETURN p_request_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_create_appointment_bundle(uuid, uuid, date, text, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_create_appointment_bundle(uuid, uuid, date, text, uuid, text)
  TO authenticated;

COMMIT;
