-- CADvisita.app: MFA obrigatório para operações globais e provisionamento com ator auditável.
CREATE OR REPLACE FUNCTION public.fn_is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    AND EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.profiles p ON p.id = ur.user_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.role = 'super_admin'::public.app_role
        AND p.active = true
        AND p.organization_id IS NULL
    );
$$;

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

COMMENT ON FUNCTION public.fn_is_super_admin() IS
  'Autoriza operações globais somente para Super Admin ativo com sessão MFA AAL2.';
COMMENT ON FUNCTION public.fn_provision_cad_user(uuid, text, text, text, public.app_role, uuid) IS
  'Provisiona um usuário Auth pendente com escopo e papel validados; executa sob a identidade autenticada para preservar auth.uid() na auditoria.';
