BEGIN;
ALTER TABLE public.citizens ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_reason text;
ALTER TABLE public.citizen_addresses ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_reason text;
CREATE INDEX IF NOT EXISTS ix_citizens_deleted ON public.citizens(organization_id,deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_citizen_addresses_deleted ON public.citizen_addresses(citizen_id,deleted_at) WHERE deleted_at IS NOT NULL;

DROP POLICY IF EXISTS citizens_select ON public.citizens;
CREATE POLICY citizens_select ON public.citizens FOR SELECT TO authenticated
USING (organization_id=public.fn_current_org() AND (deleted_at IS NULL OR public.fn_can_manage()));
DROP POLICY IF EXISTS citizen_addresses_select ON public.citizen_addresses;
CREATE POLICY citizen_addresses_select ON public.citizen_addresses FOR SELECT TO authenticated
USING ((deleted_at IS NULL OR public.fn_can_manage()) AND EXISTS(
 SELECT 1 FROM public.citizens c WHERE c.id=citizen_id AND c.organization_id=public.fn_current_org()
 AND (c.deleted_at IS NULL OR public.fn_can_manage())
));

CREATE OR REPLACE FUNCTION public.fn_guard_citizen_soft_delete_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $function$
BEGIN
 IF current_user NOT IN ('postgres','service_role') AND (
  NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by OR NEW.deleted_reason IS DISTINCT FROM OLD.deleted_reason
 ) THEN RAISE EXCEPTION 'A exclusão lógica só pode ocorrer pelas funções autorizadas da lixeira.'; END IF;
 RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_guard_citizen_soft_delete ON public.citizens;
CREATE TRIGGER trg_guard_citizen_soft_delete BEFORE UPDATE ON public.citizens FOR EACH ROW EXECUTE FUNCTION public.fn_guard_citizen_soft_delete_fields();
DROP TRIGGER IF EXISTS trg_guard_citizen_address_soft_delete ON public.citizen_addresses;
CREATE TRIGGER trg_guard_citizen_address_soft_delete BEFORE UPDATE ON public.citizen_addresses FOR EACH ROW EXECUTE FUNCTION public.fn_guard_citizen_soft_delete_fields();

CREATE OR REPLACE FUNCTION public.fn_soft_delete_citizen(p_citizen_id uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_org uuid; v_deleted_at timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT public.fn_can_manage() THEN RAISE EXCEPTION 'Somente administradores e coordenadores podem enviar cidadãos para a lixeira.'; END IF;
 IF p_citizen_id IS NULL OR NULLIF(btrim(p_reason),'') IS NULL OR length(btrim(p_reason))>1000 THEN RAISE EXCEPTION 'Informe o cidadão e um motivo de exclusão com até 1000 caracteres.'; END IF;
 v_org:=public.fn_current_org();
 IF v_org IS NULL THEN RAISE EXCEPTION 'Organização do usuário não identificada.'; END IF;
 SELECT c.deleted_at INTO v_deleted_at FROM public.citizens c WHERE c.id=p_citizen_id AND c.organization_id=v_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cidadão não encontrado nesta organização.'; END IF;
 IF v_deleted_at IS NOT NULL THEN RETURN; END IF;
 v_deleted_at:=clock_timestamp();
 UPDATE public.citizen_addresses SET deleted_at=v_deleted_at,deleted_by=auth.uid(),deleted_reason=btrim(p_reason)
 WHERE citizen_id=p_citizen_id AND deleted_at IS NULL;
 UPDATE public.citizens SET deleted_at=v_deleted_at,deleted_by=auth.uid(),deleted_reason=btrim(p_reason),updated_at=now()
 WHERE id=p_citizen_id AND organization_id=v_org;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_restore_citizen(p_citizen_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_org uuid; v_deleted_at timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT public.fn_can_manage() THEN RAISE EXCEPTION 'Somente administradores e coordenadores podem restaurar cidadãos.'; END IF;
 IF p_citizen_id IS NULL THEN RAISE EXCEPTION 'Cidadão não informado.'; END IF;
 v_org:=public.fn_current_org();
 IF v_org IS NULL THEN RAISE EXCEPTION 'Organização do usuário não identificada.'; END IF;
 SELECT c.deleted_at INTO v_deleted_at FROM public.citizens c WHERE c.id=p_citizen_id AND c.organization_id=v_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cidadão não encontrado nesta organização.'; END IF;
 IF v_deleted_at IS NULL THEN RETURN; END IF;
 UPDATE public.citizen_addresses SET deleted_at=NULL,deleted_by=NULL,deleted_reason=NULL
 WHERE citizen_id=p_citizen_id AND deleted_at=v_deleted_at;
 UPDATE public.citizens SET deleted_at=NULL,deleted_by=NULL,deleted_reason=NULL,updated_at=now()
 WHERE id=p_citizen_id AND organization_id=v_org;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_prevent_case_for_deleted_citizen()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.citizens c WHERE c.id=NEW.citizen_id AND c.organization_id=NEW.organization_id AND c.deleted_at IS NULL) THEN
  RAISE EXCEPTION 'Não é possível criar ou vincular atendimento a um cidadão excluído ou de outra organização.';
 END IF;
 RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_case_active_citizen ON public.service_cases;
CREATE TRIGGER trg_case_active_citizen BEFORE INSERT OR UPDATE OF citizen_id,organization_id ON public.service_cases
FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_case_for_deleted_citizen();

REVOKE ALL ON FUNCTION public.fn_guard_citizen_soft_delete_fields() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_prevent_case_for_deleted_citizen() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fn_soft_delete_citizen(uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.fn_restore_citizen(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_soft_delete_citizen(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_restore_citizen(uuid) TO authenticated;

CREATE TABLE IF NOT EXISTS public.master_organization_requests(
 actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 idempotency_key text NOT NULL,
 request_hash text NOT NULL,
 auth_user_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'pending_auth' CHECK(state IN('pending_auth','completed','cancelled')),
 organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,idempotency_key),
 UNIQUE(auth_user_id)
);
ALTER TABLE public.master_organization_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.master_organization_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.master_organization_requests TO service_role;

CREATE OR REPLACE FUNCTION public.fn_create_organization_bundle(p_org_payload jsonb,p_admin_payload jsonb,p_idempotency_key text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE
 v_actor uuid; v_request public.master_organization_requests%ROWTYPE; v_org uuid; v_template uuid; v_auth_user uuid;
 v_name text; v_slug text; v_type text; v_plan uuid; v_plan_name text; v_fee numeric(10,2); v_cycle text;
 v_due smallint; v_max integer; v_cnpj text; v_city text; v_state text; v_acronym text; v_notes text;
 v_admin_name text; v_admin_email text; v_admin_phone text; v_hash text; v_seed boolean;
 v_neighborhood text; v_neighborhoods text[]:=ARRAY['Centro','Zona Rural','Cidade Nova','Aeroporto','São José','Santa Terezinha','Nova Esperança'];
 v_order integer;
BEGIN
 IF auth.uid() IS NULL OR NOT public.fn_is_super_admin() THEN RAISE EXCEPTION 'Somente o Super Administrador autenticado com MFA pode criar organizações.'; END IF;
 v_actor:=auth.uid();
 IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[0-9a-fA-F-]{36}$' OR jsonb_typeof(p_org_payload)<>'object' OR jsonb_typeof(p_admin_payload)<>'object' THEN
  RAISE EXCEPTION 'Dados institucionais, administrador ou chave de idempotência inválidos.';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_actor::text),pg_catalog.hashtext(p_idempotency_key));
 SELECT * INTO v_request FROM public.master_organization_requests r WHERE r.actor_id=v_actor AND r.idempotency_key=p_idempotency_key FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação de criação não reservada no servidor.'; END IF;
 v_hash:=NULLIF(p_admin_payload->>'request_hash','');
 IF v_hash IS NULL OR v_request.request_hash IS DISTINCT FROM v_hash THEN RAISE EXCEPTION 'Chave de idempotência vinculada a outros dados.'; END IF;
 IF v_request.state='completed' THEN
  IF v_request.organization_id IS NULL THEN RAISE EXCEPTION 'Solicitação concluída sem organização vinculada.'; END IF;
  RETURN v_request.organization_id;
 END IF;
 IF v_request.state<>'pending_auth' THEN RAISE EXCEPTION 'Solicitação cancelada; gere uma nova chave.'; END IF;
 v_auth_user:=NULLIF(p_admin_payload->>'user_id','')::uuid;
 IF v_auth_user IS NULL OR v_auth_user IS DISTINCT FROM v_request.auth_user_id THEN RAISE EXCEPTION 'Identidade Auth não corresponde à reserva.'; END IF;
 v_admin_name:=NULLIF(btrim(p_admin_payload->>'full_name'),'');
 v_admin_email:=lower(NULLIF(btrim(p_admin_payload->>'email'),''));
 v_admin_phone:=NULLIF(btrim(coalesce(p_admin_payload->>'phone','')),'');
 IF v_admin_name IS NULL OR length(v_admin_name)<3 OR v_admin_email IS NULL THEN RAISE EXCEPTION 'Nome e e-mail do primeiro administrador são obrigatórios.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=v_auth_user AND lower(u.email)=v_admin_email) THEN RAISE EXCEPTION 'Usuário Auth inexistente ou e-mail divergente.'; END IF;

 v_name:=NULLIF(btrim(p_org_payload->>'name'),'');
 v_slug:=lower(NULLIF(btrim(p_org_payload->>'slug'),''));
 v_type:=coalesce(NULLIF(p_org_payload->>'organization_type',''),'public');
 v_plan:=NULLIF(p_org_payload->>'plan_id','')::uuid;
 v_plan_name:=NULLIF(btrim(p_org_payload->>'plan_name'),'');
 v_fee:=NULLIF(p_org_payload->>'monthly_fee','')::numeric;
 v_cycle:=coalesce(NULLIF(p_org_payload->>'billing_cycle',''),'monthly');
 v_due:=NULLIF(p_org_payload->>'due_day','')::smallint;
 v_max:=NULLIF(p_org_payload->>'max_users','')::integer;
 v_cnpj:=NULLIF(regexp_replace(coalesce(p_org_payload->>'prefeitura_cnpj',''),'[^0-9]','','g'),'');
 v_city:=NULLIF(btrim(coalesce(p_org_payload->>'city','')),'');
 v_state:=upper(NULLIF(btrim(p_org_payload->>'state'),''));
 v_acronym:=NULLIF(btrim(coalesce(p_org_payload->>'acronym','')),'');
 v_notes:=NULLIF(btrim(coalesce(p_org_payload->>'contract_notes','')),'');
 v_seed:=coalesce((p_org_payload->>'seed_default_neighborhoods')::boolean,true);

 IF v_name IS NULL OR length(v_name)<3 OR v_slug IS NULL OR v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'Nome ou identificador inválido.'; END IF;
 IF v_type NOT IN('public','private') THEN RAISE EXCEPTION 'Tipo de organização inválido.'; END IF;
 IF v_plan_name IS NULL OR length(v_plan_name)<2 OR length(v_plan_name)>60 THEN RAISE EXCEPTION 'Nome do plano inválido.'; END IF;
 IF v_fee IS NULL OR v_fee<0 OR v_fee>99999999.99 THEN RAISE EXCEPTION 'Valor contratado inválido.'; END IF;
 IF v_cycle NOT IN('monthly','annual','exempt') THEN RAISE EXCEPTION 'Ciclo de cobrança inválido.'; END IF;
 IF v_due IS NULL OR v_due NOT BETWEEN 1 AND 31 THEN RAISE EXCEPTION 'Dia de vencimento inválido.'; END IF;
 IF v_max IS NULL OR v_max<1 THEN RAISE EXCEPTION 'Limite de usuários inválido.'; END IF;
 IF v_cnpj IS NOT NULL AND length(v_cnpj)<>14 THEN RAISE EXCEPTION 'CNPJ deve conter 14 dígitos.'; END IF;
 IF v_plan IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.organization_plans p WHERE p.id=v_plan AND p.is_active=true AND p.organization_type=v_type) THEN RAISE EXCEPTION 'Plano inexistente, inativo ou incompatível.'; END IF;

 SELECT o.id INTO v_template FROM public.organizations o WHERE o.is_template=true AND o.status='active'
 ORDER BY o.created_at DESC LIMIT 1 FOR SHARE;
 IF v_template IS NULL OR NOT EXISTS(SELECT 1 FROM public.reference_years y WHERE y.organization_id=v_template)
 OR NOT EXISTS(SELECT 1 FROM public.lookup_options l WHERE l.organization_id=v_template) THEN
  RAISE EXCEPTION 'Organização-modelo ativa e catálogos de referência são obrigatórios.';
 END IF;

 INSERT INTO public.organizations(name,slug,acronym,city,state,status,is_template,organization_type,plan_id,plan_name,monthly_fee,billing_cycle,due_day,max_users,contract_notes,prefeitura_cnpj)
 VALUES(v_name,v_slug,v_acronym,v_city,v_state,'active',false,v_type,v_plan,v_plan_name,v_fee,v_cycle,v_due,v_max,v_notes,v_cnpj) RETURNING id INTO v_org;
 INSERT INTO public.reference_years(organization_id,year,label,active) SELECT v_org,y.year,y.label,y.active FROM public.reference_years y WHERE y.organization_id=v_template;
 INSERT INTO public.lookup_options(organization_id,category,label,value,sort_order,active,color) SELECT v_org,l.category,l.label,l.value,l.sort_order,l.active,l.color FROM public.lookup_options l WHERE l.organization_id=v_template;

 IF v_seed THEN
  SELECT coalesce(max(l.sort_order),0)+1 INTO v_order FROM public.lookup_options l WHERE l.organization_id=v_org AND l.category='neighborhood';
  FOREACH v_neighborhood IN ARRAY v_neighborhoods LOOP
   IF NOT EXISTS(SELECT 1 FROM public.lookup_options l WHERE l.organization_id=v_org AND l.category='neighborhood' AND lower(btrim(l.label))=lower(v_neighborhood)) THEN
    INSERT INTO public.lookup_options(organization_id,category,label,value,sort_order,active,color)
    VALUES(v_org,'neighborhood',v_neighborhood,upper(regexp_replace(extensions.unaccent(v_neighborhood),'[^A-Za-z0-9]+','_','g')),v_order,true,NULL);
    v_order:=v_order+1;
   END IF;
  END LOOP;
 END IF;

 INSERT INTO public.profiles(id,organization_id,full_name,email,phone,active) VALUES(v_auth_user,NULL,v_admin_name,v_admin_email,v_admin_phone,false) ON CONFLICT(id) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=v_auth_user AND p.organization_id IS NULL AND p.active=false AND lower(p.email)=v_admin_email)
 OR EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=v_auth_user) THEN
  RAISE EXCEPTION 'Perfil Auth não está no estado pendente esperado.';
 END IF;
 UPDATE public.profiles SET full_name=v_admin_name,email=v_admin_email,phone=v_admin_phone,organization_id=v_org,active=false
 WHERE id=v_auth_user AND organization_id IS NULL AND active=false;
 IF NOT FOUND THEN RAISE EXCEPTION 'Falha ao vincular primeiro administrador.'; END IF;
 INSERT INTO public.user_roles(user_id,role) VALUES(v_auth_user,'admin'::public.app_role);
 UPDATE public.profiles SET active=true WHERE id=v_auth_user AND organization_id=v_org;
 IF NOT FOUND THEN RAISE EXCEPTION 'Falha ao ativar primeiro administrador.'; END IF;
 UPDATE public.master_organization_requests SET state='completed',organization_id=v_org,updated_at=now()
 WHERE actor_id=v_actor AND idempotency_key=p_idempotency_key AND state='pending_auth';
 IF NOT FOUND THEN RAISE EXCEPTION 'Falha ao concluir reserva idempotente.'; END IF;
 RETURN v_org;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_cancel_master_organization_request(p_idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_actor uuid; v_request public.master_organization_requests%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT public.fn_is_super_admin() THEN RAISE EXCEPTION 'Somente o Super Administrador pode encerrar reserva.'; END IF;
 IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[0-9a-fA-F-]{36}$' THEN RAISE EXCEPTION 'Chave idempotente inválida.'; END IF;
 v_actor:=auth.uid();
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_actor::text),pg_catalog.hashtext(p_idempotency_key));
 SELECT * INTO v_request FROM public.master_organization_requests r WHERE r.actor_id=v_actor AND r.idempotency_key=p_idempotency_key FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF v_request.state='completed' THEN RETURN jsonb_build_object('status','completed','organization_id',v_request.organization_id,'auth_user_id',v_request.auth_user_id); END IF;
 IF v_request.state='pending_auth' THEN
  UPDATE public.master_organization_requests SET state='cancelled',updated_at=now() WHERE actor_id=v_actor AND idempotency_key=p_idempotency_key;
 END IF;
 RETURN jsonb_build_object('status','cancelled','auth_user_id',v_request.auth_user_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_create_organization_bundle(jsonb,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_create_organization_bundle(jsonb,jsonb,text) TO authenticated;
REVOKE ALL ON FUNCTION public.fn_cancel_master_organization_request(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fn_cancel_master_organization_request(text) TO authenticated;
COMMIT;
