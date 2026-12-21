CREATE OR REPLACE FUNCTION public.fn_is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = (SELECT auth.uid())
      AND ur.role = 'super_admin'::public.app_role
      AND p.active = true
      AND p.organization_id IS NULL
      AND (
        NOT EXISTS (
          SELECT 1
          FROM auth.mfa_factors factor
          WHERE factor.user_id = (SELECT auth.uid())
            AND factor.factor_type::text = 'totp'
            AND factor.status::text = 'verified'
        )
        OR COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      )
  );
$$;

COMMENT ON FUNCTION public.fn_is_super_admin() IS
  'Autoriza Super Admin ativo. TOTP é opcional; quando houver fator TOTP verificado, a sessão deve estar em AAL2.';
