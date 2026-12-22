BEGIN;

-- A creation of field visits is restricted to management or reception.
-- Interviewers can only work with already assigned visits.
CREATE OR REPLACE FUNCTION public.fn_create_appointment_bundle(
  p_request_id uuid,
  p_case_id uuid,
  p_scheduled_date date,
  p_scheduled_time text DEFAULT NULL::text,
  p_assigned_to uuid DEFAULT NULL::uuid,
  p_notes text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_org_id uuid;
  v_existing public.appointments%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.fn_can_manage()
    OR (
      public.fn_can_write()
      AND public.fn_has_role(ARRAY['recepcao']::public.app_role[])
    )
  ) THEN
    RAISE EXCEPTION 'Somente a gestão ou a recepção pode criar agendamentos.';
  END IF;

  v_org_id := public.fn_current_org();
  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Organização do usuário não identificada.';
  END IF;

  IF p_request_id IS NULL OR p_case_id IS NULL OR p_scheduled_date IS NULL THEN
    RAISE EXCEPTION 'Agendamento, atendimento e data são obrigatórios.';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtext(v_org_id::text),
    hashtext(p_request_id::text || ':appointment')
  );

  SELECT * INTO v_existing
  FROM public.appointments
  WHERE id = p_request_id;

  IF FOUND THEN
    IF v_existing.organization_id IS DISTINCT FROM v_org_id THEN
      RAISE EXCEPTION 'O identificador deste agendamento já pertence a outro município.';
    END IF;

    IF ROW(
      v_existing.case_id,
      v_existing.scheduled_date,
      v_existing.scheduled_time,
      v_existing.assigned_to,
      v_existing.notes
    ) IS DISTINCT FROM ROW(
      p_case_id,
      p_scheduled_date,
      p_scheduled_time,
      p_assigned_to,
      NULLIF(BTRIM(p_notes), '')
    ) THEN
      RAISE EXCEPTION 'A chave deste agendamento já foi usada com dados diferentes.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.visits v
      WHERE v.appointment_id = p_request_id
        AND v.case_id = p_case_id
    ) THEN
      RAISE EXCEPTION 'Foi encontrado um agendamento sem visita vinculada; solicite revisão administrativa antes de reenviar.';
    END IF;

    RETURN p_request_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.service_cases c
    WHERE c.id = p_case_id
      AND c.organization_id = v_org_id
      AND c.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Atendimento não encontrado na organização ativa.';
  END IF;

  IF p_assigned_to IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.team_members tm
    WHERE tm.id = p_assigned_to
      AND tm.organization_id = v_org_id
      AND tm.active = true
  ) THEN
    RAISE EXCEPTION 'O entrevistador selecionado não está ativo nesta organização.';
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
  WHERE id = p_case_id
    AND organization_id = v_org_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi possível atualizar o atendimento associado ao agendamento.';
  END IF;

  RETURN p_request_id;
END;
$function$;

-- Appointment inserts: management and reception only.
DROP POLICY IF EXISTS appointments_insert ON public.appointments;
CREATE POLICY appointments_insert
ON public.appointments
FOR INSERT TO authenticated
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
  )
);

-- Appointments may be updated by management/reception, or by the mapped
-- interviewer while the appointment remains assigned to that same account.
DROP POLICY IF EXISTS appointments_update ON public.appointments;
CREATE POLICY appointments_update
ON public.appointments
FOR UPDATE TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND EXISTS (
        SELECT 1
        FROM public.team_members tm
        WHERE tm.id = appointments.assigned_to
          AND tm.organization_id = appointments.organization_id
          AND tm.profile_id = (SELECT auth.uid())
          AND tm.active = true
      )
    )
  )
)
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND EXISTS (
        SELECT 1
        FROM public.team_members tm
        WHERE tm.id = appointments.assigned_to
          AND tm.organization_id = appointments.organization_id
          AND tm.profile_id = (SELECT auth.uid())
          AND tm.active = true
      )
    )
  )
);

-- A case's assignment cannot be changed by an interviewer: the new row
-- must still belong to the same mapped interviewer.
DROP POLICY IF EXISTS service_cases_update ON public.service_cases;
CREATE POLICY service_cases_update
ON public.service_cases
FOR UPDATE TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND EXISTS (
        SELECT 1
        FROM public.team_members tm
        WHERE tm.id = service_cases.assigned_to
          AND tm.organization_id = service_cases.organization_id
          AND tm.profile_id = (SELECT auth.uid())
          AND tm.active = true
      )
    )
  )
)
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND EXISTS (
        SELECT 1
        FROM public.team_members tm
        WHERE tm.id = service_cases.assigned_to
          AND tm.organization_id = service_cases.organization_id
          AND tm.profile_id = (SELECT auth.uid())
          AND tm.active = true
      )
    )
  )
);

-- Visit inserts only through management/reception, matching appointments.
DROP POLICY IF EXISTS visits_insert ON public.visits;
CREATE POLICY visits_insert
ON public.visits
FOR INSERT TO authenticated
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
  )
);

-- Visit status/result changes are allowed only for management/reception or
-- the interviewer whose team_members.profile_id matches auth.uid().
DROP POLICY IF EXISTS visits_update ON public.visits;
CREATE POLICY visits_update
ON public.visits
FOR UPDATE TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND EXISTS (
        SELECT 1
        FROM public.team_members tm
        WHERE tm.id = visits.interviewer_id
          AND tm.organization_id = visits.organization_id
          AND tm.profile_id = (SELECT auth.uid())
          AND tm.active = true
      )
    )
  )
)
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
  AND (
    (SELECT public.fn_can_manage())
    OR (
      (SELECT public.fn_can_write())
      AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    )
    OR (
      (SELECT public.fn_can_write())
      AND EXISTS (
        SELECT 1
        FROM public.team_members tm
        WHERE tm.id = visits.interviewer_id
          AND tm.organization_id = visits.organization_id
          AND tm.profile_id = (SELECT auth.uid())
          AND tm.active = true
      )
    )
  )
);

-- Visit results may only be added/changed by management/reception or the
-- interviewer linked to the corresponding visit.
DROP POLICY IF EXISTS visit_results_insert ON public.visit_results;
CREATE POLICY visit_results_insert
ON public.visit_results
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.fn_can_manage())
  OR (
    (SELECT public.fn_can_write())
    AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      WHERE v.id = visit_results.visit_id
        AND v.organization_id = (SELECT public.fn_current_org())
    )
  )
  OR (
    (SELECT public.fn_can_write())
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      JOIN public.team_members tm
        ON tm.id = v.interviewer_id
       AND tm.organization_id = v.organization_id
       AND tm.profile_id = (SELECT auth.uid())
       AND tm.active = true
      WHERE v.id = visit_results.visit_id
        AND v.organization_id = (SELECT public.fn_current_org())
    )
  )
);

DROP POLICY IF EXISTS visit_results_update ON public.visit_results;
CREATE POLICY visit_results_update
ON public.visit_results
FOR UPDATE TO authenticated
USING (
  (SELECT public.fn_can_manage())
  OR (
    (SELECT public.fn_can_write())
    AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      WHERE v.id = visit_results.visit_id
        AND v.organization_id = (SELECT public.fn_current_org())
    )
  )
  OR (
    (SELECT public.fn_can_write())
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      JOIN public.team_members tm
        ON tm.id = v.interviewer_id
       AND tm.organization_id = v.organization_id
       AND tm.profile_id = (SELECT auth.uid())
       AND tm.active = true
      WHERE v.id = visit_results.visit_id
        AND v.organization_id = (SELECT public.fn_current_org())
    )
  )
)
WITH CHECK (
  (SELECT public.fn_can_manage())
  OR (
    (SELECT public.fn_can_write())
    AND (SELECT public.fn_has_role(ARRAY['recepcao']::public.app_role[]))
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      WHERE v.id = visit_results.visit_id
        AND v.organization_id = (SELECT public.fn_current_org())
    )
  )
  OR (
    (SELECT public.fn_can_write())
    AND EXISTS (
      SELECT 1
      FROM public.visits v
      JOIN public.team_members tm
        ON tm.id = v.interviewer_id
       AND tm.organization_id = v.organization_id
       AND tm.profile_id = (SELECT auth.uid())
       AND tm.active = true
      WHERE v.id = visit_results.visit_id
        AND v.organization_id = (SELECT public.fn_current_org())
    )
  )
);

COMMIT;