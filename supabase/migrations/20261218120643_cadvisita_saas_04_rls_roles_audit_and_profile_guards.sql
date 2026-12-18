CREATE OR REPLACE FUNCTION public.fn_guard_user_roles()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_organization_id uuid;
  v_trusted_context boolean := current_user IN ('postgres', 'service_role');
  v_target_user_id uuid;
BEGIN
  v_target_user_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;

  SELECT p.organization_id
    INTO v_organization_id
  FROM public.profiles p
  WHERE p.id = v_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi encontrado o perfil do usuário para atribuição do papel.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'super_admin'::public.app_role AND NOT v_trusted_context THEN
      RAISE EXCEPTION 'O papel Super Administrador só pode ser removido pelo provisionamento controlado.';
    END IF;

    IF NOT v_trusted_context
       AND (NOT public.fn_is_admin()
            OR v_organization_id IS DISTINCT FROM public.fn_current_org()) THEN
      RAISE EXCEPTION 'Somente o administrador da própria organização pode remover papéis municipais.';
    END IF;

    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.user_id IS DISTINCT FROM NEW.user_id
     AND NOT v_trusted_context THEN
    RAISE EXCEPTION 'A troca do usuário vinculado a um papel exige provisionamento controlado.';
  END IF;

  IF NOT v_trusted_context
     AND (
       OLD.role = 'super_admin'::public.app_role
       OR NEW.role = 'super_admin'::public.app_role
     ) THEN
    RAISE EXCEPTION 'O papel Super Administrador só pode ser atribuído por provisionamento controlado.';
  END IF;

  IF NEW.role = 'super_admin'::public.app_role THEN
    IF v_organization_id IS NOT NULL THEN
      RAISE EXCEPTION 'O Super Administrador deve possuir organization_id NULL.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = NEW.user_id
        AND ur.role <> 'super_admin'::public.app_role
        AND (TG_OP = 'INSERT' OR ur.id <> OLD.id)
    ) THEN
      RAISE EXCEPTION 'O Super Administrador não pode acumular papéis municipais.';
    END IF;
  ELSE
    IF v_organization_id IS NULL THEN
      RAISE EXCEPTION 'Um papel municipal exige perfil vinculado a uma organização.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = NEW.user_id
        AND ur.role = 'super_admin'::public.app_role
        AND (TG_OP = 'INSERT' OR ur.id <> OLD.id)
    ) THEN
      RAISE EXCEPTION 'Uma conta Super Administrador não pode receber papéis municipais.';
    END IF;

    IF NOT v_trusted_context
       AND (
         NOT public.fn_is_admin()
         OR v_organization_id IS DISTINCT FROM public.fn_current_org()
       ) THEN
      RAISE EXCEPTION 'Somente o administrador da própria organização pode alterar papéis municipais.';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' AND EXISTS (
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'O usuário já possui um papel. Atualize o papel existente em vez de criar outro.';
  END IF;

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
  v_trusted_context boolean := current_user IN ('postgres', 'service_role');
BEGIN
  IF NOT v_trusted_context AND auth.uid() IS NOT NULL THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'A organização do perfil só pode ser definida pelo provisionamento autorizado.';
    END IF;

    IF (
      NEW.active IS DISTINCT FROM OLD.active
      OR NEW.email IS DISTINCT FROM OLD.email
    ) AND (
      NOT public.fn_is_admin()
      OR NEW.id = auth.uid()
      OR OLD.organization_id IS DISTINCT FROM public.fn_current_org()
      OR NEW.organization_id IS DISTINCT FROM public.fn_current_org()
    ) THEN
      RAISE EXCEPTION 'Somente o administrador da própria organização pode alterar acesso de outro usuário.';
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

DROP POLICY IF EXISTS organizations_select ON public.organizations;
DROP POLICY IF EXISTS organizations_admin ON public.organizations;
DROP POLICY IF EXISTS organizations_master_insert ON public.organizations;
DROP POLICY IF EXISTS organizations_master_update ON public.organizations;

CREATE POLICY organizations_select
ON public.organizations
FOR SELECT TO authenticated
USING (
  public.fn_is_super_admin()
  OR id = public.fn_current_org()
);

CREATE POLICY organizations_master_insert
ON public.organizations
FOR INSERT TO authenticated
WITH CHECK (public.fn_is_super_admin());

CREATE POLICY organizations_master_update
ON public.organizations
FOR UPDATE TO authenticated
USING (public.fn_is_super_admin())
WITH CHECK (public.fn_is_super_admin());

GRANT SELECT, INSERT, UPDATE ON public.organizations TO authenticated;

DROP POLICY IF EXISTS user_roles_admin ON public.user_roles;
CREATE POLICY user_roles_admin
ON public.user_roles
FOR ALL TO authenticated
USING (
  role <> 'super_admin'::public.app_role
  AND public.fn_is_admin()
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_roles.user_id
      AND p.organization_id = public.fn_current_org()
  )
)
WITH CHECK (
  role <> 'super_admin'::public.app_role
  AND public.fn_is_admin()
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_roles.user_id
      AND p.organization_id = public.fn_current_org()
  )
);

DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select
ON public.audit_logs
FOR SELECT TO authenticated
USING (
  (
    public.fn_can_audit()
    AND organization_id = public.fn_current_org()
  )
  OR (
    public.fn_is_super_admin()
    AND table_name = 'organizations'
  )
);

CREATE OR REPLACE FUNCTION public.fn_gerar_notificacoes_pendencias()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer := 0;
BEGIN
  IF NOT public.fn_can_manage() THEN
    RETURN 0;
  END IF;

  INSERT INTO public.notifications(organization_id, user_id, title, message, type, link)
  SELECT
    c.organization_id,
    NULL,
    CASE
      WHEN c.situation = 'urgente' THEN 'Caso urgente pendente'
      WHEN c.appointment_date < current_date THEN 'Visita em atraso'
      ELSE 'Visita pendente'
    END,
    c.protocol || ' — ' || COALESCE(ci.full_name, 'Cidadão')
      || ' · agendado para ' || COALESCE(to_char(c.appointment_date, 'DD/MM/YYYY'), 'data não informada'),
    CASE
      WHEN c.situation = 'urgente' THEN 'urgente'
      WHEN c.appointment_date < current_date THEN 'atraso'
      ELSE 'pendente'
    END,
    '/casos/' || c.id
  FROM public.service_cases c
  JOIN public.citizens ci ON ci.id = c.citizen_id
  WHERE c.organization_id = public.fn_current_org()
    AND c.deleted_at IS NULL
    AND (
      c.visit_status IN ('agendado', 'pendente', 'reagendado', 'nao_realizado')
      OR c.situation = 'urgente'
    )
    AND c.appointment_date IS NOT NULL
    AND c.appointment_date <= current_date
    AND NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.organization_id = c.organization_id
        AND n.link = '/casos/' || c.id
        AND n.created_at::date = current_date
    )
  ORDER BY (c.situation = 'urgente') DESC, c.appointment_date
  LIMIT 150;

  GET DIAGNOSTICS v_total = ROW_COUNT;

  DELETE FROM public.notifications n
  USING public.service_cases c
  WHERE n.organization_id = public.fn_current_org()
    AND n.organization_id = c.organization_id
    AND n.link = '/casos/' || c.id
    AND n.type IN ('pendente', 'atraso', 'urgente')
    AND n.read_at IS NULL
    AND (c.deleted_at IS NOT NULL OR c.visit_status = 'realizado');

  RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_guard_user_roles() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_validate_tenant_relationships() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_is_super_admin() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

