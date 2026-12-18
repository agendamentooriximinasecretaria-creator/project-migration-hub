CREATE OR REPLACE FUNCTION public.fn_current_org()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.organization_id
  FROM public.profiles p
  JOIN public.organizations o ON o.id = p.organization_id
  WHERE p.id = (SELECT auth.uid())
    AND p.active = true
    AND o.status = 'active'
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = p.id
        AND ur.role = 'super_admin'::public.app_role
    );
$$;

REVOKE ALL ON FUNCTION public.fn_current_org() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_current_org() TO authenticated, service_role;

