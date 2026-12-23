BEGIN;

-- Identifica somente o vínculo ativo do usuário autenticado na organização atual.
-- O ORDER BY torna a seleção determinística caso haja dados legados duplicados.
CREATE OR REPLACE FUNCTION public.fn_my_team_member_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT tm.id
  FROM public.team_members tm
  WHERE tm.profile_id = (SELECT auth.uid())
    AND tm.organization_id = (SELECT public.fn_current_org())
    AND tm.active = true
  ORDER BY tm.id
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.fn_my_team_member_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_my_team_member_id() TO authenticated;

-- Helpers booleanos executam as verificações de vínculo fora da RLS das tabelas
-- consultadas. Isso evita recursão citizens <-> service_cases quando a API faz
-- joins de atendimentos com cidadãos e também evita revelar linhas de terceiros.
CREATE OR REPLACE FUNCTION public.fn_citizen_has_my_assigned_case(p_citizen_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT
    auth.uid() IS NOT NULL
    AND p_citizen_id IS NOT NULL
    AND public.fn_has_role(ARRAY['entrevistador']::public.app_role[])
    AND EXISTS (
      SELECT 1
      FROM public.service_cases sc
      WHERE sc.citizen_id = p_citizen_id
        AND sc.organization_id = (SELECT public.fn_current_org())
        AND sc.assigned_to = (SELECT public.fn_my_team_member_id())
        AND sc.deleted_at IS NULL
    );
$function$;

REVOKE ALL ON FUNCTION public.fn_citizen_has_my_assigned_case(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_citizen_has_my_assigned_case(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_citizen_has_my_assigned_visit(p_citizen_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT
    auth.uid() IS NOT NULL
    AND p_citizen_id IS NOT NULL
    AND public.fn_has_role(ARRAY['entrevistador']::public.app_role[])
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      JOIN public.service_cases sc
        ON sc.id = v.case_id
       AND sc.organization_id = v.organization_id
      WHERE sc.citizen_id = p_citizen_id
        AND sc.organization_id = (SELECT public.fn_current_org())
        AND v.interviewer_id = (SELECT public.fn_my_team_member_id())
        AND sc.deleted_at IS NULL
    );
$function$;

REVOKE ALL ON FUNCTION public.fn_citizen_has_my_assigned_visit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_citizen_has_my_assigned_visit(uuid) TO authenticated;

-- Cidadãos: gestão/recepção/auditoria veem a organização; entrevistador
-- vê somente cidadão ligado a caso ou visita atribuída ao seu vínculo ativo.
DROP POLICY IF EXISTS citizens_select ON public.citizens;
CREATE POLICY citizens_select
ON public.citizens
FOR SELECT TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    deleted_at IS NULL
    OR (SELECT public.fn_can_manage())
  )
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    OR (SELECT public.fn_can_audit())
    OR (
      (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND (
        public.fn_citizen_has_my_assigned_case(citizens.id)
        OR public.fn_citizen_has_my_assigned_visit(citizens.id)
      )
    )
  )
);

DROP POLICY IF EXISTS citizens_insert ON public.citizens;
CREATE POLICY citizens_insert
ON public.citizens
FOR INSERT TO authenticated
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (SELECT public.fn_can_write())
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
  )
);

DROP POLICY IF EXISTS citizens_update ON public.citizens;
CREATE POLICY citizens_update
ON public.citizens
FOR UPDATE TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (deleted_at IS NULL OR (SELECT public.fn_can_manage()))
  AND (SELECT public.fn_can_write())
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    OR (
      (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND (
        public.fn_citizen_has_my_assigned_case(citizens.id)
        OR public.fn_citizen_has_my_assigned_visit(citizens.id)
      )
    )
  )
)
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (SELECT public.fn_can_write())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      deleted_at IS NULL
      AND deleted_by IS NULL
      AND deleted_reason IS NULL
      AND (
        (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
        OR (
          (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
          AND (
            public.fn_citizen_has_my_assigned_case(citizens.id)
            OR public.fn_citizen_has_my_assigned_visit(citizens.id)
          )
        )
      )
    )
  )
);

-- Endereços herdam a visibilidade do cidadão por meio da policy de citizens.
-- Escrita do entrevistador em endereço exige caso atribuído (não apenas visita).
DROP POLICY IF EXISTS citizen_addresses_select ON public.citizen_addresses;
CREATE POLICY citizen_addresses_select
ON public.citizen_addresses
FOR SELECT TO authenticated
USING (
  (deleted_at IS NULL OR (SELECT public.fn_can_manage()))
  AND EXISTS (
    SELECT 1
    FROM public.citizens c
    WHERE c.id = citizen_addresses.citizen_id
      AND c.organization_id = (SELECT public.fn_current_org())
  )
);

DROP POLICY IF EXISTS citizen_addresses_insert ON public.citizen_addresses;
CREATE POLICY citizen_addresses_insert
ON public.citizen_addresses
FOR INSERT TO authenticated
WITH CHECK (
  deleted_at IS NULL
  AND deleted_by IS NULL
  AND deleted_reason IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.citizens c
    WHERE c.id = citizen_addresses.citizen_id
      AND c.organization_id = (SELECT public.fn_current_org())
  )
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND public.fn_citizen_has_my_assigned_case(citizen_addresses.citizen_id)
    )
  )
);

DROP POLICY IF EXISTS citizen_addresses_update ON public.citizen_addresses;
CREATE POLICY citizen_addresses_update
ON public.citizen_addresses
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.citizens c
    WHERE c.id = citizen_addresses.citizen_id
      AND c.organization_id = (SELECT public.fn_current_org())
  )
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND public.fn_citizen_has_my_assigned_case(citizen_addresses.citizen_id)
    )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.citizens c
    WHERE c.id = citizen_addresses.citizen_id
      AND c.organization_id = (SELECT public.fn_current_org())
  )
  AND (
    (SELECT public.fn_can_manage())
    OR (
      deleted_at IS NULL
      AND deleted_by IS NULL
      AND deleted_reason IS NULL
      AND (
        (
          (SELECT public.fn_can_write())
          AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
        )
        OR (
          (SELECT public.fn_can_write())
          AND (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
          AND public.fn_citizen_has_my_assigned_case(citizen_addresses.citizen_id)
        )
      )
    )
  )
);

-- Atendimentos: o entrevistador lê apenas casos cujo assigned_to corresponde
-- ao team_member_id dele. Criação avulsa fica com gestão e recepção.
DROP POLICY IF EXISTS service_cases_select ON public.service_cases;
CREATE POLICY service_cases_select
ON public.service_cases
FOR SELECT TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    OR (SELECT public.fn_can_audit())
    OR (
      (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND assigned_to = (SELECT public.fn_my_team_member_id())
    )
  )
);

DROP POLICY IF EXISTS service_cases_insert ON public.service_cases;
CREATE POLICY service_cases_insert
ON public.service_cases
FOR INSERT TO authenticated
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (SELECT public.fn_can_write())
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
  )
);

-- Agendamentos e visitas: leitura ampla para gestão/recepção/auditoria;
-- entrevistador recebe somente as linhas atribuídas ao seu vínculo ativo.
DROP POLICY IF EXISTS appointments_select ON public.appointments;
CREATE POLICY appointments_select
ON public.appointments
FOR SELECT TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    OR (SELECT public.fn_can_audit())
    OR (
      (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND assigned_to = (SELECT public.fn_my_team_member_id())
    )
  )
);

DROP POLICY IF EXISTS visits_select ON public.visits;
CREATE POLICY visits_select
ON public.visits
FOR SELECT TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    OR (SELECT public.fn_can_audit())
    OR (
      (SELECT public.fn_has_role(ARRAY['entrevistador']::public.app_role[]))
      AND interviewer_id = (SELECT public.fn_my_team_member_id())
    )
  )
);

-- A RPC usa SECURITY DEFINER e, portanto, precisa repetir a autorização
-- de criação dentro da função: RLS da tabela não é suficiente para protegê-la.
CREATE OR REPLACE FUNCTION public.fn_create_service_case_bundle(
  p_request_id uuid,
  p_case_type text,
  p_citizen_id uuid,
  p_reference_year_id uuid DEFAULT NULL::uuid,
  p_appointment_date date DEFAULT NULL::date,
  p_appointment_time text DEFAULT NULL::text,
  p_situation text DEFAULT NULL::text,
  p_visit_status text DEFAULT 'agendado'::text,
  p_observation text DEFAULT NULL::text,
  p_result text DEFAULT NULL::text,
  p_result_detail text DEFAULT NULL::text,
  p_assigned_to uuid DEFAULT NULL::uuid,
  p_reception_id uuid DEFAULT NULL::uuid,
  p_origin text DEFAULT 'app'::text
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
  IF auth.uid() IS NULL OR NOT (
    public.fn_can_manage()
    OR (
      public.fn_can_write()
      AND public.fn_has_role(ARRAY['recepcao']::public.app_role[])
    )
  ) THEN
    RAISE EXCEPTION 'Somente a gestão ou a recepção pode criar atendimentos.';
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
    p_appointment_date, p_appointment_time, v_situation, v_final_case_status,
    NULLIF(BTRIM(p_observation), ''), NULLIF(BTRIM(p_result), ''),
    NULLIF(BTRIM(p_result_detail), ''), p_assigned_to, p_reception_id, v_origin
  );

  INSERT INTO public.appointments (
    organization_id, case_id, scheduled_date, scheduled_time, assigned_to, status
  ) VALUES (
    v_org_id, p_request_id, p_appointment_date, p_appointment_time, p_assigned_to,
    CASE WHEN v_final_case_status = 'realizado'::public.visit_status
      THEN 'realizado'::public.appointment_status
      ELSE 'agendado'::public.appointment_status
    END
  ) RETURNING id INTO v_appointment_id;

  INSERT INTO public.visits (
    organization_id, case_id, appointment_id, interviewer_id,
    scheduled_date, scheduled_time, status
  ) VALUES (
    v_org_id, p_request_id, v_appointment_id, p_assigned_to,
    p_appointment_date, p_appointment_time, v_final_case_status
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

COMMIT;
