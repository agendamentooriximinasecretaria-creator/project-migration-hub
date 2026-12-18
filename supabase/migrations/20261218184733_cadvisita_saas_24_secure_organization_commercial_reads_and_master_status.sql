-- Restrict direct organization reads to non-commercial fields. Sensitive contract
-- values are served to Master server actions or the current municipal admin RPC.
REVOKE SELECT ON TABLE public.organizations FROM authenticated;
REVOKE SELECT (
  plan_name, monthly_fee, billing_cycle, due_day, max_users, contract_notes
) ON TABLE public.organizations FROM authenticated;

GRANT SELECT (
  id, name, acronym, city, state, created_at, slug, status, is_template
) ON TABLE public.organizations TO authenticated;

-- Municipal administrators may read only their own organization's commercial
-- data. This RPC returns one row scoped by fn_current_org and never accepts an id.
CREATE OR REPLACE FUNCTION public.fn_admin_current_org_commercial()
RETURNS TABLE (
  plan_name text,
  max_users integer,
  monthly_fee numeric,
  billing_cycle text,
  due_day smallint,
  contract_notes text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_organization_id uuid;
BEGIN
  IF NOT public.fn_is_admin() THEN
    RAISE EXCEPTION 'Acesso negado: somente o administrador municipal pode consultar o plano da organização.';
  END IF;

  v_organization_id := public.fn_current_org();
  IF v_organization_id IS NULL THEN
    RAISE EXCEPTION 'Não foi possível identificar a organização da sessão.';
  END IF;

  RETURN QUERY
  SELECT o.plan_name, o.max_users, o.monthly_fee, o.billing_cycle, o.due_day, o.contract_notes
  FROM public.organizations o
  WHERE o.id = v_organization_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_admin_current_org_commercial() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_current_org_commercial() TO authenticated;

-- Status is a lifecycle control and remains exclusive to Master Global.
-- Route the existing Master action through a guarded RPC rather than granting
-- municipal administrators direct UPDATE privilege on the status column.
CREATE OR REPLACE FUNCTION public.fn_master_update_organization_status(
  p_id uuid,
  p_status text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF NOT public.fn_is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: somente o Master Global pode alterar a situação da organização.';
  END IF;

  IF p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'Situação da organização inválida.';
  END IF;

  UPDATE public.organizations
  SET status = p_status
  WHERE id = p_id
    AND is_template = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organização municipal não encontrada.';
  END IF;

  RETURN p_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_master_update_organization_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_master_update_organization_status(uuid, text) TO authenticated;
COMMENT ON FUNCTION public.fn_admin_current_org_commercial() IS
  'Retorna dados comerciais somente ao admin da organização resolvida pela sessão; não aceita organização informada pelo cliente.';
COMMENT ON FUNCTION public.fn_master_update_organization_status(uuid, text) IS
  'Permite alteração de status exclusivamente ao Master Global ativo com MFA AAL2.';
