-- Profiles: evaluate the authenticated identity once per statement.
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self
ON public.profiles
FOR UPDATE TO authenticated
USING (
  id = (SELECT auth.uid())
  OR (
    (SELECT public.fn_is_admin())
    AND organization_id = (SELECT public.fn_current_org())
  )
)
WITH CHECK (
  id = (SELECT auth.uid())
  OR (
    (SELECT public.fn_is_admin())
    AND organization_id = (SELECT public.fn_current_org())
  )
);

-- Notifications: preserve tenant/user visibility and use statement-level init plans.
DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select
ON public.notifications
FOR SELECT TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    user_id IS NULL
    OR user_id = (SELECT auth.uid())
    OR (SELECT public.fn_can_manage())
  )
);

DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update
ON public.notifications
FOR UPDATE TO authenticated
USING (
  organization_id = (SELECT public.fn_current_org())
  AND (
    user_id = (SELECT auth.uid())
    OR (SELECT public.fn_can_manage())
  )
)
WITH CHECK (
  organization_id = (SELECT public.fn_current_org())
);

-- Replace each FOR ALL management policy with separate write policies.
-- SELECT remains governed only by the existing tenant-scoped SELECT policy.
DO $$
DECLARE
  v_table text;
  v_manage_expression text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'import_batches',
    'lookup_options',
    'reference_years',
    'team_members'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_table || '_manage', v_table);

    v_manage_expression := '(public.fn_can_manage() AND organization_id = public.fn_current_org())';

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK %s',
      v_table || '_manage_insert',
      v_table,
      v_manage_expression
    );

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING %s WITH CHECK %s',
      v_table || '_manage_update',
      v_table,
      v_manage_expression,
      v_manage_expression
    );

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING %s',
      v_table || '_manage_delete',
      v_table,
      v_manage_expression
    );
  END LOOP;
END
$$;

-- user_roles: municipal administrators may write municipal roles only
-- for users in their own tenant. Reading remains in user_roles_select.
DROP POLICY IF EXISTS user_roles_admin ON public.user_roles;

CREATE POLICY user_roles_admin_insert
ON public.user_roles
FOR INSERT TO authenticated
WITH CHECK (
  role <> 'super_admin'::public.app_role
  AND (SELECT public.fn_is_admin())
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_roles.user_id
      AND p.organization_id = (SELECT public.fn_current_org())
  )
);

CREATE POLICY user_roles_admin_update
ON public.user_roles
FOR UPDATE TO authenticated
USING (
  role <> 'super_admin'::public.app_role
  AND (SELECT public.fn_is_admin())
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_roles.user_id
      AND p.organization_id = (SELECT public.fn_current_org())
  )
)
WITH CHECK (
  role <> 'super_admin'::public.app_role
  AND (SELECT public.fn_is_admin())
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_roles.user_id
      AND p.organization_id = (SELECT public.fn_current_org())
  )
);

CREATE POLICY user_roles_admin_delete
ON public.user_roles
FOR DELETE TO authenticated
USING (
  role <> 'super_admin'::public.app_role
  AND (SELECT public.fn_is_admin())
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = user_roles.user_id
      AND p.organization_id = (SELECT public.fn_current_org())
  )
);

