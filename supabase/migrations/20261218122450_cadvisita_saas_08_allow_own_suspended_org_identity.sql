DROP POLICY IF EXISTS organizations_select ON public.organizations;

CREATE POLICY organizations_select
ON public.organizations
FOR SELECT TO authenticated
USING (
  public.fn_is_super_admin()
  OR id = public.fn_current_org()
  OR id = (
    SELECT p.organization_id
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.active = true
  )
);

