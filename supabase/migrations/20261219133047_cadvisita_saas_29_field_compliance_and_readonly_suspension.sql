-- CADvisita SaaS 29: dados aditivos para operação de campo, conformidade CadÚnico e metas.
ALTER TABLE public.visit_results ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION, ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION, ADD COLUMN IF NOT EXISTS accuracy DOUBLE PRECISION, ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS signature_base64 TEXT, ADD COLUMN IF NOT EXISTS signed_by_name VARCHAR(255), ADD COLUMN IF NOT EXISTS signed_by_cpf VARCHAR(14);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS monthly_visit_goal INTEGER NOT NULL DEFAULT 60;
ALTER TABLE public.citizens ADD COLUMN IF NOT EXISTS social_benefits TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS prefeitura_cnpj VARCHAR(18), ADD COLUMN IF NOT EXISTS social_assistance_fund_name TEXT, ADD COLUMN IF NOT EXISTS cadunico_total_families INTEGER, ADD COLUMN IF NOT EXISTS cadunico_manager_name TEXT, ADD COLUMN IF NOT EXISTS social_assistance_secretary_name TEXT;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='visit_results_coordinates_range_check' AND conrelid='public.visit_results'::regclass) THEN
  ALTER TABLE public.visit_results ADD CONSTRAINT visit_results_coordinates_range_check CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)) NOT VALID;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='visit_results_accuracy_nonnegative_check' AND conrelid='public.visit_results'::regclass) THEN
  ALTER TABLE public.visit_results ADD CONSTRAINT visit_results_accuracy_nonnegative_check CHECK (accuracy IS NULL OR accuracy >= 0) NOT VALID;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='profiles_monthly_visit_goal_range_check' AND conrelid='public.profiles'::regclass) THEN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_monthly_visit_goal_range_check CHECK (monthly_visit_goal BETWEEN 0 AND 10000) NOT VALID;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='organizations_cadunico_total_families_nonnegative_check' AND conrelid='public.organizations'::regclass) THEN
  ALTER TABLE public.organizations ADD CONSTRAINT organizations_cadunico_total_families_nonnegative_check CHECK (cadunico_total_families IS NULL OR cadunico_total_families >= 0) NOT VALID;
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.citizen_dependents (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 citizen_id UUID NOT NULL REFERENCES public.citizens(id) ON DELETE CASCADE, full_name VARCHAR(255) NOT NULL, kinship VARCHAR(50) NOT NULL,
 cpf VARCHAR(14), nis VARCHAR(15), birth_date DATE, is_pcd BOOLEAN NOT NULL DEFAULT false, is_pregnant BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT citizen_dependents_name_nonempty CHECK (length(trim(full_name)) >= 2),
 CONSTRAINT citizen_dependents_kinship_nonempty CHECK (length(trim(kinship)) >= 2)
);
CREATE INDEX IF NOT EXISTS citizen_dependents_org_citizen_idx ON public.citizen_dependents (organization_id, citizen_id);
CREATE INDEX IF NOT EXISTS citizen_dependents_org_name_idx ON public.citizen_dependents (organization_id, lower(full_name));
ALTER TABLE public.citizen_dependents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizen_dependents FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.citizen_dependents FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.citizen_dependents FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.citizen_dependents TO authenticated;
GRANT ALL ON TABLE public.citizen_dependents TO service_role;
DROP POLICY IF EXISTS citizen_dependents_tenant_select ON public.citizen_dependents;
DROP POLICY IF EXISTS citizen_dependents_tenant_insert ON public.citizen_dependents;
DROP POLICY IF EXISTS citizen_dependents_tenant_update ON public.citizen_dependents;
DROP POLICY IF EXISTS citizen_dependents_tenant_delete ON public.citizen_dependents;
CREATE POLICY citizen_dependents_tenant_select ON public.citizen_dependents FOR SELECT TO authenticated USING (
 organization_id=public.fn_current_org() AND EXISTS (SELECT 1 FROM public.citizens c WHERE c.id=citizen_dependents.citizen_id AND c.organization_id=public.fn_current_org())
);
CREATE POLICY citizen_dependents_tenant_insert ON public.citizen_dependents FOR INSERT TO authenticated WITH CHECK (
 public.fn_can_write() AND organization_id=public.fn_current_org() AND EXISTS (SELECT 1 FROM public.citizens c WHERE c.id=citizen_dependents.citizen_id AND c.organization_id=public.fn_current_org())
);
CREATE POLICY citizen_dependents_tenant_update ON public.citizen_dependents FOR UPDATE TO authenticated USING (
 public.fn_can_write() AND organization_id=public.fn_current_org() AND EXISTS (SELECT 1 FROM public.citizens c WHERE c.id=citizen_dependents.citizen_id AND c.organization_id=public.fn_current_org())
) WITH CHECK (
 public.fn_can_write() AND organization_id=public.fn_current_org() AND EXISTS (SELECT 1 FROM public.citizens c WHERE c.id=citizen_dependents.citizen_id AND c.organization_id=public.fn_current_org())
);
CREATE POLICY citizen_dependents_tenant_delete ON public.citizen_dependents FOR DELETE TO authenticated USING (
 public.fn_can_manage() AND organization_id=public.fn_current_org() AND EXISTS (SELECT 1 FROM public.citizens c WHERE c.id=citizen_dependents.citizen_id AND c.organization_id=public.fn_current_org())
);
CREATE OR REPLACE FUNCTION public.fn_current_org() RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 SELECT p.organization_id FROM public.profiles p JOIN public.organizations o ON o.id=p.organization_id
 WHERE p.id=(SELECT auth.uid()) AND p.active=true AND o.status IN ('active','suspended')
 AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p.id AND ur.role='super_admin'::public.app_role);
$function$;
CREATE OR REPLACE FUNCTION public.fn_can_write() RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $function$
 SELECT public.fn_has_role(ARRAY['admin','coordenador','recepcao','entrevistador']::public.app_role[])
 AND EXISTS (SELECT 1 FROM public.profiles p JOIN public.organizations o ON o.id=p.organization_id WHERE p.id=(SELECT auth.uid()) AND p.active=true AND o.status='active');
$function$;
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
 USING (public.fn_can_write() AND (id=(SELECT auth.uid()) OR (public.fn_is_admin() AND organization_id=public.fn_current_org())))
 WITH CHECK (public.fn_can_write() AND (id=(SELECT auth.uid()) OR (public.fn_is_admin() AND organization_id=public.fn_current_org())));
DROP POLICY IF EXISTS organizations_admin_update_own ON public.organizations;
CREATE POLICY organizations_admin_update_own ON public.organizations FOR UPDATE TO authenticated
 USING (public.fn_can_write() AND public.fn_is_admin() AND id=public.fn_current_org())
 WITH CHECK (public.fn_can_write() AND public.fn_is_admin() AND id=public.fn_current_org());
REVOKE UPDATE (prefeitura_cnpj,social_assistance_fund_name,cadunico_total_families,cadunico_manager_name,social_assistance_secretary_name) ON public.organizations FROM authenticated;
GRANT UPDATE (prefeitura_cnpj,social_assistance_fund_name,cadunico_total_families,cadunico_manager_name,social_assistance_secretary_name) ON public.organizations TO authenticated;
CREATE OR REPLACE FUNCTION public.fn_log_organization_backup_export(p_organization_id UUID,p_file_name TEXT,p_record_count INTEGER)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $function$
DECLARE v_actor_name TEXT;
BEGIN
 IF p_organization_id IS NULL OR NOT ((p_organization_id=public.fn_current_org() AND public.fn_is_admin()) OR public.fn_is_super_admin()) THEN
  RAISE EXCEPTION 'Sem autorização para registrar a exportação deste município.';
 END IF;
 SELECT full_name INTO v_actor_name FROM public.profiles WHERE id=(SELECT auth.uid());
 INSERT INTO public.audit_logs(organization_id,table_name,record_id,action,new_data,actor_id,actor_name)
 VALUES(p_organization_id,'organizations',p_organization_id::TEXT,'export_organization_backup',
 jsonb_build_object('file_name',left(COALESCE(p_file_name,''),180),'record_count',GREATEST(COALESCE(p_record_count,0),0),'exported_at',now()),
 (SELECT auth.uid()),v_actor_name);
END;
$function$;
REVOKE ALL ON FUNCTION public.fn_log_organization_backup_export(UUID,TEXT,INTEGER) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_log_organization_backup_export(UUID,TEXT,INTEGER) TO authenticated;
