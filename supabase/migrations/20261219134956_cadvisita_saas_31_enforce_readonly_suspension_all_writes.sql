-- CADvisita SaaS 31: impedir toda escrita tenant quando a organização estiver suspensa.
CREATE OR REPLACE FUNCTION public.fn_can_manage()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $function$
 SELECT public.fn_has_role(ARRAY['admin','coordenador']::public.app_role[])
    AND public.fn_can_write();
$function$;
DROP POLICY IF EXISTS user_roles_admin_delete ON public.user_roles;
CREATE POLICY user_roles_admin_delete ON public.user_roles FOR DELETE TO authenticated
USING (public.fn_can_write() AND role <> 'super_admin'::public.app_role AND public.fn_is_admin()
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=user_roles.user_id AND p.organization_id=public.fn_current_org()));
DROP POLICY IF EXISTS user_roles_admin_insert ON public.user_roles;
CREATE POLICY user_roles_admin_insert ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (public.fn_can_write() AND role <> 'super_admin'::public.app_role AND public.fn_is_admin()
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=user_roles.user_id AND p.organization_id=public.fn_current_org()));
DROP POLICY IF EXISTS user_roles_admin_update ON public.user_roles;
CREATE POLICY user_roles_admin_update ON public.user_roles FOR UPDATE TO authenticated
USING (public.fn_can_write() AND role <> 'super_admin'::public.app_role AND public.fn_is_admin()
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=user_roles.user_id AND p.organization_id=public.fn_current_org()))
WITH CHECK (public.fn_can_write() AND role <> 'super_admin'::public.app_role AND public.fn_is_admin()
 AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=user_roles.user_id AND p.organization_id=public.fn_current_org()));
DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update ON public.notifications FOR UPDATE TO authenticated
USING (public.fn_can_write() AND organization_id=public.fn_current_org() AND (user_id=(SELECT auth.uid()) OR public.fn_can_manage()))
WITH CHECK (public.fn_can_write() AND organization_id=public.fn_current_org() AND (user_id=(SELECT auth.uid()) OR public.fn_can_manage()));
DROP POLICY IF EXISTS citizen_dependents_tenant_delete ON public.citizen_dependents;
CREATE POLICY citizen_dependents_tenant_delete ON public.citizen_dependents FOR DELETE TO authenticated
USING (public.fn_can_write() AND public.fn_can_manage() AND organization_id=public.fn_current_org()
 AND EXISTS (SELECT 1 FROM public.citizens c WHERE c.id=citizen_dependents.citizen_id AND c.organization_id=public.fn_current_org()));
