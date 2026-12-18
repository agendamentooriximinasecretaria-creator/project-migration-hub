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
  );
$$;

REVOKE ALL ON FUNCTION public.fn_is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_is_super_admin() TO authenticated, service_role;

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
    AND o.status = 'active';
$$;

CREATE OR REPLACE FUNCTION public.fn_handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    organization_id,
    full_name,
    email,
    phone,
    active
  )
  VALUES (
    NEW.id,
    NULL,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
      SPLIT_PART(COALESCE(NEW.email, ''), '@', 1)
    ),
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data ->> 'phone',
    false
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = CASE
          WHEN public.profiles.full_name IS NULL OR BTRIM(public.profiles.full_name) = ''
          THEN EXCLUDED.full_name
          ELSE public.profiles.full_name
        END;

  -- New Auth users receive neither a tenant nor a role here.
  -- A trusted server-side provisioning flow assigns both explicitly.
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_protect_profile_access()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_is_super_admin boolean;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'A organização do perfil só pode ser definida pelo provisionamento autorizado.';
    END IF;

    IF NOT public.fn_is_admin()
       AND (
         NEW.active IS DISTINCT FROM OLD.active
         OR NEW.email IS DISTINCT FROM OLD.email
       ) THEN
      RAISE EXCEPTION 'Somente a administração autorizada pode alterar o status ou o e-mail do perfil.';
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = NEW.id
      AND ur.role = 'super_admin'::public.app_role
  ) INTO v_is_super_admin;

  IF v_is_super_admin AND NEW.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'O Super Administrador não pode estar vinculado a uma organização municipal.';
  END IF;

  IF NEW.active = true
     AND NEW.organization_id IS NULL
     AND NOT v_is_super_admin THEN
    RAISE EXCEPTION 'Um perfil sem organização só pode ser ativado quando possuir o papel Super Administrador.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_guard_user_roles()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_organization_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF auth.uid() IS NOT NULL THEN
      RAISE EXCEPTION 'A remoção de papéis deve ocorrer pelo provisionamento autorizado.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.role = 'super_admin'::public.app_role
     AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'O papel Super Administrador não pode ser alterado por uma sessão municipal.';
  END IF;

  IF NEW.role = 'super_admin'::public.app_role
     AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'O papel Super Administrador só pode ser concedido por provisionamento controlado.';
  END IF;

  SELECT p.organization_id
    INTO v_organization_id
  FROM public.profiles p
  WHERE p.id = NEW.user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi encontrado o perfil do usuário para atribuição do papel.';
  END IF;

  IF NEW.role = 'super_admin'::public.app_role THEN
    IF v_organization_id IS NOT NULL THEN
      RAISE EXCEPTION 'O Super Administrador deve possuir organization_id NULL.';
    END IF;
  ELSE
    IF v_organization_id IS NULL THEN
      RAISE EXCEPTION 'Um papel municipal exige um perfil vinculado a uma organização.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_roles ON public.user_roles;
CREATE TRIGGER trg_guard_user_roles
BEFORE INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.fn_guard_user_roles();

REVOKE ALL ON FUNCTION public.fn_guard_user_roles() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_validate_tenant_relationships()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_organization_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'service_cases' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.citizens c WHERE c.id = NEW.citizen_id;
    IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O cidadão do caso não pertence à mesma organização.';
    END IF;

    IF NEW.reference_year_id IS NOT NULL THEN
      SELECT y.organization_id INTO v_organization_id
      FROM public.reference_years y WHERE y.id = NEW.reference_year_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O exercício de referência não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.assigned_to IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.assigned_to;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O entrevistador atribuído não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.reception_id IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.reception_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O profissional de recepção não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O autor do caso não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.updated_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.updated_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O responsável pela atualização não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.deleted_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.deleted_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O responsável pela exclusão não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'appointments' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.service_cases c WHERE c.id = NEW.case_id;
    IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O caso do agendamento não pertence à mesma organização.';
    END IF;

    IF NEW.assigned_to IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.assigned_to;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O profissional do agendamento não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O autor do agendamento não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'visits' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.service_cases c WHERE c.id = NEW.case_id;
    IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O caso da visita não pertence à mesma organização.';
    END IF;

    IF NEW.appointment_id IS NOT NULL THEN
      SELECT a.organization_id INTO v_organization_id
      FROM public.appointments a WHERE a.id = NEW.appointment_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O agendamento da visita não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.interviewer_id IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.interviewer_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O entrevistador da visita não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O autor da visita não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'team_members' THEN
    IF NEW.profile_id IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.profile_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O perfil do profissional não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'notifications' THEN
    IF NEW.user_id IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.user_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O destinatário da notificação não pertence à mesma organização.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.service_cases;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.service_cases
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.appointments;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.visits;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.visits
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.team_members;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.team_members
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.notifications;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

REVOKE ALL ON FUNCTION public.fn_validate_tenant_relationships() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_link_verified_import()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_import public.migration_identities;
BEGIN
  IF NEW.email_confirmed_at IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT *
    INTO v_import
  FROM public.migration_identities
  WHERE lower(email) = lower(NEW.email)
    AND (auth_user_id IS NULL OR auth_user_id = NEW.id)
  FOR UPDATE;

  IF NOT FOUND
     OR v_import.role = 'super_admin'::public.app_role
     OR v_import.organization_id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.profiles
  SET full_name = v_import.full_name,
      organization_id = v_import.organization_id,
      phone = v_import.phone,
      active = v_import.active
  WHERE id = NEW.id;

  DELETE FROM public.user_roles WHERE user_id = NEW.id;
  INSERT INTO public.user_roles(user_id, role)
  VALUES (NEW.id, v_import.role);

  UPDATE public.migration_identities
  SET auth_user_id = NEW.id
  WHERE original_user_id = v_import.original_user_id;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_record text;
  v_old jsonb := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
  v_new jsonb := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
  v_actor_name text;
  v_parent_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'organizations' THEN
    v_org := COALESCE((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);
  ELSIF TG_TABLE_NAME = 'user_roles' THEN
    v_org := (
      SELECT organization_id FROM public.profiles
      WHERE id = COALESCE((v_new ->> 'user_id')::uuid, (v_old ->> 'user_id')::uuid)
    );
  ELSIF TG_TABLE_NAME = 'citizen_addresses' THEN
    v_parent_id := COALESCE((v_new ->> 'citizen_id')::uuid, (v_old ->> 'citizen_id')::uuid);
    SELECT organization_id INTO v_org FROM public.citizens WHERE id = v_parent_id;
  ELSIF TG_TABLE_NAME = 'visit_results' THEN
    v_parent_id := COALESCE((v_new ->> 'visit_id')::uuid, (v_old ->> 'visit_id')::uuid);
    SELECT organization_id INTO v_org FROM public.visits WHERE id = v_parent_id;
  ELSIF TG_TABLE_NAME = 'case_events' THEN
    v_parent_id := COALESCE((v_new ->> 'case_id')::uuid, (v_old ->> 'case_id')::uuid);
    SELECT organization_id INTO v_org FROM public.service_cases WHERE id = v_parent_id;
  ELSE
    v_org := COALESCE((v_new ->> 'organization_id')::uuid, (v_old ->> 'organization_id')::uuid);
  END IF;

  v_record := COALESCE(v_new ->> 'id', v_old ->> 'id');
  SELECT full_name INTO v_actor_name
  FROM public.profiles
  WHERE id = auth.uid();

  INSERT INTO public.audit_logs (
    organization_id, table_name, record_id, action,
    old_data, new_data, actor_id, actor_name
  )
  VALUES (
    v_org, TG_TABLE_NAME, v_record, lower(TG_OP),
    v_old, v_new, auth.uid(), COALESCE(v_actor_name, 'Sistema')
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_aplicar_resultado_visita()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_case_id uuid;
  v_organization_id uuid;
BEGIN
  SELECT case_id, organization_id
    INTO v_case_id, v_organization_id
  FROM public.visits
  WHERE id = NEW.visit_id;

  IF v_case_id IS NOT NULL AND v_organization_id IS NOT NULL THEN
    UPDATE public.service_cases
    SET result = NEW.result,
        result_detail = COALESCE(NEW.notes, result_detail),
        visit_status = 'realizado'
    WHERE id = v_case_id
      AND organization_id = v_organization_id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

