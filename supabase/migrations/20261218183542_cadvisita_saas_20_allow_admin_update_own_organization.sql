-- Municipal administrators may edit only the organization resolved from their own active profile.
-- Coordinators and users from other organizations are intentionally excluded.
DROP POLICY IF EXISTS organizations_admin_update_own ON public.organizations;

CREATE POLICY organizations_admin_update_own
  ON public.organizations
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.fn_has_role(ARRAY['admin']::public.app_role[]))
    AND id = (SELECT public.fn_current_org())
  )
  WITH CHECK (
    (SELECT public.fn_has_role(ARRAY['admin']::public.app_role[]))
    AND id = (SELECT public.fn_current_org())
  );

-- Preserve the global lifecycle boundary: authenticated clients cannot update organization status.
-- is_template and slug already have no UPDATE privilege for authenticated.
REVOKE UPDATE (status) ON TABLE public.organizations FROM authenticated;
