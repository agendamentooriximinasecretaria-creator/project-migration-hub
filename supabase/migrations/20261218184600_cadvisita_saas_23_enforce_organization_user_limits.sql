-- Serialize every municipal seat allocation on the organization row so
-- simultaneous account creations cannot oversubscribe the contracted limit.
CREATE OR REPLACE FUNCTION public.fn_provision_cad_user(
  p_user_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_role public.app_role,
  p_organization_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_organization_id uuid;
  v_is_super_admin boolean;
  v_auth_email text;
  v_max_users integer;
  v_plan_name text;
  v_active_count bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.';
  END IF;

  IF p_user_id IS NULL
     OR NULLIF(BTRIM(p_full_name), '') IS NULL
     OR NULLIF(BTRIM(p_email), '') IS NULL THEN
    RAISE EXCEPTION 'Dados obrigatórios do usuário não informados.';
  END IF;

  IF p_role NOT IN (
    'admin'::public.app_role,
    'coordenador'::public.app_role,
    'recepcao'::public.app_role,
    'entrevistador'::public.app_role,
    'consulta'::public.app_role,
    'auditor'::public.app_role
  ) THEN
    RAISE EXCEPTION 'Papel municipal inválido.';
  END IF;

  SELECT lower(u.email) INTO v_auth_email
  FROM auth.users u
  WHERE u.id = p_user_id;

  IF v_auth_email IS NULL OR v_auth_email <> lower(BTRIM(p_email)) THEN
    RAISE EXCEPTION 'A identidade Auth não corresponde ao e-mail informado.';
  END IF;

  v_is_super_admin := public.fn_is_super_admin();

  IF v_is_super_admin THEN
    IF p_role <> 'admin'::public.app_role OR p_organization_id IS NULL THEN
      RAISE EXCEPTION 'O Super Admin só pode provisionar o primeiro administrador de uma organização.';
    END IF;

    SELECT o.id INTO v_organization_id
    FROM public.organizations o
    WHERE o.id = p_organization_id
      AND o.status = 'active';

    IF v_organization_id IS NULL THEN
      RAISE EXCEPTION 'Organização inexistente ou suspensa.';
    END IF;
  ELSE
    IF NOT public.fn_is_admin() THEN
      RAISE EXCEPTION 'Somente o administrador da própria organização pode provisionar usuários.';
    END IF;

    v_organization_id := public.fn_current_org();
    IF v_organization_id IS NULL
       OR (p_organization_id IS NOT NULL AND p_organization_id <> v_organization_id) THEN
      RAISE EXCEPTION 'Organização não autorizada para esta sessão.';
    END IF;

    -- The row lock is held until this transaction commits. A second concurrent
    -- provision waits, then sees the first newly activated profile in the count.
    SELECT o.max_users, o.plan_name
      INTO v_max_users, v_plan_name
    FROM public.organizations o
    WHERE o.id = v_organization_id
      AND o.status = 'active'
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Organização inexistente ou suspensa.';
    END IF;

    SELECT count(*) INTO v_active_count
    FROM public.profiles p
    WHERE p.organization_id = v_organization_id
      AND p.active = true;

    IF v_active_count >= v_max_users THEN
      RAISE EXCEPTION
        'Limite do plano atingido: este município contratou % usuários no plano "%", e já possui % ativos. Entre em contato com a administração da plataforma para expandir seu plano.',
        v_max_users, v_plan_name, v_active_count;
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_user_id
      AND p.organization_id IS NULL
      AND p.active = false
  ) THEN
    RAISE EXCEPTION 'O perfil não está no estado pendente esperado para provisionamento.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p_user_id) THEN
    RAISE EXCEPTION 'O usuário já possui papel atribuído.';
  END IF;

  UPDATE public.profiles
  SET full_name = BTRIM(p_full_name),
      email = lower(BTRIM(p_email)),
      phone = NULLIF(BTRIM(COALESCE(p_phone, '')), ''),
      organization_id = v_organization_id,
      active = false
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil não localizado durante o provisionamento.';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, p_role);

  UPDATE public.profiles
  SET active = true
  WHERE id = p_user_id
    AND organization_id = v_organization_id;

  RETURN p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_provision_cad_user(uuid, text, text, text, public.app_role, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_provision_cad_user(uuid, text, text, text, public.app_role, uuid)
  TO authenticated, service_role;

-- Apply the same cap when an administrator reactivates a previously inactive
-- profile (or when an active profile is moved into an organization).
CREATE OR REPLACE FUNCTION public.fn_enforce_organization_user_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_max_users integer;
  v_plan_name text;
  v_active_count bigint;
BEGIN
  IF NEW.active IS DISTINCT FROM true OR NEW.organization_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF OLD.active IS true
     AND OLD.organization_id IS NOT DISTINCT FROM NEW.organization_id THEN
    RETURN NEW;
  END IF;

  -- Master Global provisioning remains governed by its separate protected flow.
  IF public.fn_is_super_admin() THEN
    RETURN NEW;
  END IF;

  SELECT o.max_users, o.plan_name
    INTO v_max_users, v_plan_name
  FROM public.organizations o
  WHERE o.id = NEW.organization_id
    AND o.status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organização inexistente ou suspensa.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.profiles p
  WHERE p.organization_id = NEW.organization_id
    AND p.active = true
    AND p.id <> NEW.id;

  IF v_active_count >= v_max_users THEN
    RAISE EXCEPTION
      'Limite do plano atingido: este município contratou % usuários no plano "%", e já possui % ativos. Desative outro usuário ou solicite expansão ao suporte CADvisita.',
      v_max_users, v_plan_name, v_active_count;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_enforce_organization_user_limit()
  FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_enforce_organization_user_limit
  BEFORE UPDATE OF active, organization_id
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_enforce_organization_user_limit();

COMMENT ON FUNCTION public.fn_provision_cad_user(uuid, text, text, text, public.app_role, uuid) IS
  'Provisiona usuário municipal com isolamento de organização e reserva transacional de licença antes da ativação.';
COMMENT ON FUNCTION public.fn_enforce_organization_user_limit() IS
  'Impede que ativação ou reativação de perfil ultrapasse o limite contratado para a organização.';
