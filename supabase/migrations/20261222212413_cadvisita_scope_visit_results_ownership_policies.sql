BEGIN;

DROP POLICY IF EXISTS visit_results_insert ON public.visit_results;
CREATE POLICY visit_results_insert
ON public.visit_results
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.visits v
    WHERE v.id = visit_results.visit_id
      AND v.organization_id = (SELECT public.fn_current_org())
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
            WHERE tm.id = v.interviewer_id
              AND tm.organization_id = v.organization_id
              AND tm.profile_id = (SELECT auth.uid())
              AND tm.active = true
          )
        )
      )
  )
);

DROP POLICY IF EXISTS visit_results_update ON public.visit_results;
CREATE POLICY visit_results_update
ON public.visit_results
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.visits v
    WHERE v.id = visit_results.visit_id
      AND v.organization_id = (SELECT public.fn_current_org())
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
            WHERE tm.id = v.interviewer_id
              AND tm.organization_id = v.organization_id
              AND tm.profile_id = (SELECT auth.uid())
              AND tm.active = true
          )
        )
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.visits v
    WHERE v.id = visit_results.visit_id
      AND v.organization_id = (SELECT public.fn_current_org())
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
            WHERE tm.id = v.interviewer_id
              AND tm.organization_id = v.organization_id
              AND tm.profile_id = (SELECT auth.uid())
              AND tm.active = true
          )
        )
      )
  )
);

COMMIT;