BEGIN;

CREATE OR REPLACE FUNCTION public.fn_update_appointment_bundle(
  p_appointment_id uuid,
  p_scheduled_date date DEFAULT NULL::date,
  p_scheduled_time text DEFAULT NULL::text,
  p_assigned_to uuid DEFAULT NULL::uuid,
  p_clear_assigned_to boolean DEFAULT false,
  p_status public.appointment_status DEFAULT NULL::public.appointment_status,
  p_notes text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_org_id uuid;
  v_case_id uuid;
  v_current_assigned_to uuid;
  v_team_member_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.fn_can_write() THEN
    RAISE EXCEPTION 'Acesso de escrita não autorizado ou organização suspensa.';
  END IF;

  v_org_id := public.fn_current_org();
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organização do usuário não identificada.';
  END IF;

  SELECT a.case_id, a.assigned_to
    INTO v_case_id, v_current_assigned_to
  FROM public.appointments a
  WHERE a.id = p_appointment_id
    AND a.organization_id = v_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agendamento não encontrado nesta organização.';
  END IF;

  IF public.fn_can_manage()
     OR public.fn_has_role(ARRAY['recepcao']::public.app_role[]) THEN
    -- Gestão e recepção podem editar os campos operacionais do agendamento.
    NULL;
  ELSIF public.fn_has_role(ARRAY['entrevistador']::public.app_role[]) THEN
    SELECT tm.id
      INTO v_team_member_id
    FROM public.team_members tm
    WHERE tm.organization_id = v_org_id
      AND tm.profile_id = auth.uid()
      AND tm.active = true
    ORDER BY tm.id
    LIMIT 1;

    IF v_team_member_id IS NULL
       OR v_team_member_id IS DISTINCT FROM v_current_assigned_to THEN
      RAISE EXCEPTION 'Este agendamento não está atribuído ao seu usuário.';
    END IF;

    IF p_clear_assigned_to OR p_assigned_to IS NOT NULL THEN
      RAISE EXCEPTION 'Entrevistadores não podem redistribuir visitas. Solicite à gestão.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Seu perfil não pode alterar agendamentos.';
  END IF;

  IF p_clear_assigned_to AND p_assigned_to IS NOT NULL THEN
    RAISE EXCEPTION 'Informe um novo responsável ou solicite a remoção do responsável, não ambos.';
  END IF;

  IF p_assigned_to IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.team_members tm
       WHERE tm.id = p_assigned_to
         AND tm.organization_id = v_org_id
         AND tm.active = true
     ) THEN
    RAISE EXCEPTION 'O entrevistador selecionado não está ativo nesta organização.';
  END IF;

  UPDATE public.appointments
  SET scheduled_date = COALESCE(p_scheduled_date, scheduled_date),
      scheduled_time = COALESCE(p_scheduled_time, scheduled_time),
      assigned_to = CASE
        WHEN p_clear_assigned_to THEN NULL
        WHEN p_assigned_to IS NOT NULL THEN p_assigned_to
        ELSE assigned_to
      END,
      status = COALESCE(p_status, status),
      notes = CASE
        WHEN p_notes IS NOT NULL THEN NULLIF(BTRIM(p_notes), '')
        ELSE notes
      END,
      updated_at = now()
  WHERE id = p_appointment_id
    AND organization_id = v_org_id;

  UPDATE public.service_cases
  SET appointment_date = COALESCE(p_scheduled_date, appointment_date),
      appointment_time = COALESCE(p_scheduled_time, appointment_time),
      assigned_to = CASE
        WHEN p_clear_assigned_to THEN NULL
        WHEN p_assigned_to IS NOT NULL THEN p_assigned_to
        ELSE assigned_to
      END,
      visit_status = CASE
        WHEN p_status IN (
          'realizado'::public.appointment_status,
          'cancelado'::public.appointment_status,
          'reagendado'::public.appointment_status
        ) THEN p_status::text::public.visit_status
        ELSE visit_status
      END,
      updated_at = now()
  WHERE id = v_case_id
    AND organization_id = v_org_id;

  UPDATE public.visits
  SET scheduled_date = COALESCE(p_scheduled_date, scheduled_date),
      scheduled_time = COALESCE(p_scheduled_time, scheduled_time),
      interviewer_id = CASE
        WHEN p_clear_assigned_to THEN NULL
        WHEN p_assigned_to IS NOT NULL THEN p_assigned_to
        ELSE interviewer_id
      END,
      status = COALESCE(p_status::text::public.visit_status, status),
      notes = CASE
        WHEN p_notes IS NOT NULL THEN NULLIF(BTRIM(p_notes), '')
        ELSE notes
      END,
      updated_at = now()
  WHERE appointment_id = p_appointment_id
    AND organization_id = v_org_id;

  RETURN jsonb_build_object(
    'appointment_id', p_appointment_id,
    'case_id', v_case_id,
    'status', COALESCE(p_status::text, 'mantido')
  );
END;
$function$;

-- SECURITY DEFINER não deve ficar executável por PUBLIC/anon por padrão.
REVOKE ALL ON FUNCTION public.fn_update_appointment_bundle(
  uuid, date, text, uuid, boolean, public.appointment_status, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_update_appointment_bundle(
  uuid, date, text, uuid, boolean, public.appointment_status, text
) TO authenticated;

COMMIT;
