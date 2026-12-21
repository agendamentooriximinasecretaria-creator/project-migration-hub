-- Fase 3: licenciamento modular, onboarding assistido e auditoria comercial.
BEGIN;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS module_igd_pbf boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS module_field_gps boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS module_cecad_import boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS modules_configured_at timestamptz, ADD COLUMN IF NOT EXISTS onboarding_notes text, ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz, ADD COLUMN IF NOT EXISTS onboarding_completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
UPDATE public.organizations SET module_cecad_import=true,modules_configured_at=COALESCE(modules_configured_at,now()) WHERE is_template=false;
GRANT SELECT (module_igd_pbf,module_field_gps,module_cecad_import) ON public.organizations TO authenticated;
REVOKE INSERT (module_igd_pbf,module_field_gps,module_cecad_import,modules_configured_at,onboarding_notes,onboarding_completed_at,onboarding_completed_by) ON public.organizations FROM authenticated;
REVOKE UPDATE (module_igd_pbf,module_field_gps,module_cecad_import,modules_configured_at,onboarding_notes,onboarding_completed_at,onboarding_completed_by) ON public.organizations FROM authenticated;
CREATE OR REPLACE FUNCTION public.fn_normalize_exempt_organization_fee() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$ BEGIN IF NEW.billing_cycle='exempt' THEN NEW.monthly_fee:=0; END IF; RETURN NEW; END; $function$;
DROP TRIGGER IF EXISTS trg_normalize_exempt_organization_fee ON public.organizations;
CREATE TRIGGER trg_normalize_exempt_organization_fee BEFORE INSERT OR UPDATE OF billing_cycle,monthly_fee ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.fn_normalize_exempt_organization_fee();
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.organizations'::regclass AND conname='organizations_exempt_fee_zero_chk') THEN ALTER TABLE public.organizations ADD CONSTRAINT organizations_exempt_fee_zero_chk CHECK(billing_cycle<>'exempt' OR monthly_fee=0) NOT VALID; END IF; END $$;
ALTER TABLE public.organizations VALIDATE CONSTRAINT organizations_exempt_fee_zero_chk;
CREATE TABLE IF NOT EXISTS public.organization_license_audits(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,changed_at timestamptz NOT NULL DEFAULT now(),changed_fields text[] NOT NULL,old_values jsonb,new_values jsonb);
CREATE INDEX IF NOT EXISTS ix_organization_license_audits_org_time ON public.organization_license_audits(organization_id,changed_at DESC);
ALTER TABLE public.organization_license_audits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.organization_license_audits FROM PUBLIC,anon,authenticated; GRANT SELECT ON TABLE public.organization_license_audits TO authenticated;
DROP POLICY IF EXISTS organization_license_audits_master_select ON public.organization_license_audits;
CREATE POLICY organization_license_audits_master_select ON public.organization_license_audits FOR SELECT TO authenticated USING(public.fn_is_super_admin());
CREATE OR REPLACE FUNCTION public.fn_audit_organization_license_changes() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public'
AS $function$
DECLARE v_fields text[]:=ARRAY[]::text[];v_old jsonb;v_new jsonb;
BEGIN
 IF TG_OP='INSERT' THEN v_fields:=ARRAY['initial_contract','plan_id','plan_name','monthly_fee','billing_cycle','max_users'];v_new:=jsonb_build_object('plan_id',NEW.plan_id,'plan_name',NEW.plan_name,'monthly_fee',NEW.monthly_fee,'billing_cycle',NEW.billing_cycle,'max_users',NEW.max_users,'module_igd_pbf',NEW.module_igd_pbf,'module_field_gps',NEW.module_field_gps,'module_cecad_import',NEW.module_cecad_import);
 ELSE
 IF OLD.plan_id IS DISTINCT FROM NEW.plan_id THEN v_fields:=array_append(v_fields,'plan_id');END IF;
 IF OLD.plan_name IS DISTINCT FROM NEW.plan_name THEN v_fields:=array_append(v_fields,'plan_name');END IF;
 IF OLD.monthly_fee IS DISTINCT FROM NEW.monthly_fee THEN v_fields:=array_append(v_fields,'monthly_fee');END IF;
 IF OLD.billing_cycle IS DISTINCT FROM NEW.billing_cycle THEN v_fields:=array_append(v_fields,'billing_cycle');END IF;
 IF OLD.max_users IS DISTINCT FROM NEW.max_users THEN v_fields:=array_append(v_fields,'max_users');END IF;
 IF OLD.module_igd_pbf IS DISTINCT FROM NEW.module_igd_pbf THEN v_fields:=array_append(v_fields,'module_igd_pbf');END IF;
 IF OLD.module_field_gps IS DISTINCT FROM NEW.module_field_gps THEN v_fields:=array_append(v_fields,'module_field_gps');END IF;
 IF OLD.module_cecad_import IS DISTINCT FROM NEW.module_cecad_import THEN v_fields:=array_append(v_fields,'module_cecad_import');END IF;
 IF cardinality(v_fields)=0 THEN RETURN NEW;END IF;
 v_old:=jsonb_build_object('plan_id',OLD.plan_id,'plan_name',OLD.plan_name,'monthly_fee',OLD.monthly_fee,'billing_cycle',OLD.billing_cycle,'max_users',OLD.max_users,'module_igd_pbf',OLD.module_igd_pbf,'module_field_gps',OLD.module_field_gps,'module_cecad_import',OLD.module_cecad_import);
 v_new:=jsonb_build_object('plan_id',NEW.plan_id,'plan_name',NEW.plan_name,'monthly_fee',NEW.monthly_fee,'billing_cycle',NEW.billing_cycle,'max_users',NEW.max_users,'module_igd_pbf',NEW.module_igd_pbf,'module_field_gps',NEW.module_field_gps,'module_cecad_import',NEW.module_cecad_import);
 END IF;
 INSERT INTO public.organization_license_audits(organization_id,actor_id,changed_fields,old_values,new_values)VALUES(NEW.id,auth.uid(),v_fields,v_old,v_new);RETURN NEW;
END;$function$;
DROP TRIGGER IF EXISTS trg_audit_organization_license_changes ON public.organizations;
CREATE TRIGGER trg_audit_organization_license_changes AFTER INSERT OR UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.fn_audit_organization_license_changes();
CREATE OR REPLACE FUNCTION public.fn_master_update_organization_modules(p_id uuid,p_module_igd_pbf boolean,p_module_field_gps boolean,p_module_cecad_import boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $function$
BEGIN IF auth.uid() IS NULL OR NOT public.fn_is_super_admin() THEN RAISE EXCEPTION 'Acesso negado: somente o Super Administrador pode configurar módulos.';END IF;
UPDATE public.organizations SET module_igd_pbf=COALESCE(p_module_igd_pbf,false),module_field_gps=COALESCE(p_module_field_gps,false),module_cecad_import=COALESCE(p_module_cecad_import,false),modules_configured_at=now() WHERE id=p_id AND is_template=false;
IF NOT FOUND THEN RAISE EXCEPTION 'Organização municipal não encontrada.';END IF;RETURN p_id;END;$function$;
CREATE OR REPLACE FUNCTION public.fn_master_update_organization_onboarding(p_id uuid,p_notes text,p_complete boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $function$
DECLARE v_org public.organizations%ROWTYPE;
BEGIN
IF auth.uid() IS NULL OR NOT public.fn_is_super_admin() THEN RAISE EXCEPTION 'Acesso negado: somente o Super Administrador pode concluir implantações.';END IF;
IF p_id IS NULL OR length(coalesce(p_notes,''))>4000 THEN RAISE EXCEPTION 'Organização ou observações inválidas.';END IF;
SELECT * INTO v_org FROM public.organizations WHERE id=p_id AND is_template=false FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Organização municipal não encontrada.';END IF;
IF p_complete THEN
IF NULLIF(btrim(v_org.prefeitura_cnpj),'') IS NULL THEN RAISE EXCEPTION 'Etapa 1 pendente: registre o CNPJ da organização.';END IF;
IF NOT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles ur ON ur.user_id=p.id WHERE p.organization_id=p_id AND p.active=true AND ur.role='admin'::public.app_role) THEN RAISE EXCEPTION 'Etapa 2 pendente: ative o primeiro administrador municipal.';END IF;
IF NOT EXISTS(SELECT 1 FROM public.lookup_options l WHERE l.organization_id=p_id AND l.category='neighborhood' AND l.active=true) OR NOT EXISTS(SELECT 1 FROM public.reference_years y WHERE y.organization_id=p_id AND y.active=true) THEN RAISE EXCEPTION 'Etapa 3 pendente: provisione bairros e anos de referência a partir do modelo.';END IF;
IF v_org.modules_configured_at IS NULL THEN RAISE EXCEPTION 'Etapa 4 pendente: configure os módulos contratados.';END IF;
END IF;
UPDATE public.organizations SET onboarding_notes=NULLIF(btrim(coalesce(p_notes,'')),''),onboarding_completed_at=CASE WHEN p_complete THEN COALESCE(onboarding_completed_at,now()) ELSE onboarding_completed_at END,onboarding_completed_by=CASE WHEN p_complete THEN COALESCE(onboarding_completed_by,auth.uid()) ELSE onboarding_completed_by END WHERE id=p_id;
RETURN p_id;END;$function$;
CREATE OR REPLACE FUNCTION public.fn_guard_cecad_import_module() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $function$
BEGIN IF NEW.organization_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=NEW.organization_id AND o.module_cecad_import=true AND o.status='active') THEN RAISE EXCEPTION 'O módulo de importação CECAD não está habilitado para esta organização. Contate a gestão municipal.';END IF;RETURN NEW;END;$function$;
DROP TRIGGER IF EXISTS trg_guard_cecad_import_batch_module ON public.import_batches;
CREATE TRIGGER trg_guard_cecad_import_batch_module BEFORE INSERT ON public.import_batches FOR EACH ROW EXECUTE FUNCTION public.fn_guard_cecad_import_module();
CREATE OR REPLACE FUNCTION public.fn_guard_cecad_import_case_module() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $function$
BEGIN IF NEW.origin='importacao' AND NOT EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=NEW.organization_id AND o.module_cecad_import=true AND o.status='active') THEN RAISE EXCEPTION 'O módulo de importação CECAD não está habilitado para esta organização. Contate a gestão municipal.';END IF;RETURN NEW;END;$function$;
DROP TRIGGER IF EXISTS trg_guard_cecad_import_case_module ON public.service_cases;
CREATE TRIGGER trg_guard_cecad_import_case_module BEFORE INSERT OR UPDATE OF origin,organization_id ON public.service_cases FOR EACH ROW EXECUTE FUNCTION public.fn_guard_cecad_import_case_module();
REVOKE ALL ON FUNCTION public.fn_normalize_exempt_organization_fee() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_audit_organization_license_changes() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_guard_cecad_import_module() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_guard_cecad_import_case_module() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_master_update_organization_modules(uuid,boolean,boolean,boolean) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.fn_master_update_organization_onboarding(uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_master_update_organization_modules(uuid,boolean,boolean,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_master_update_organization_onboarding(uuid,text,boolean) TO authenticated;
COMMIT;