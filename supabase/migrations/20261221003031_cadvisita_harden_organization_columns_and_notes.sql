BEGIN;

-- Remove privilégios de tabela que anulavam a intenção das permissões por coluna.
REVOKE UPDATE ON TABLE public.organizations FROM authenticated;
REVOKE UPDATE (
  id,
  city,
  state,
  created_at,
  slug,
  status,
  is_template,
  organization_type,
  plan_id,
  plan_name,
  monthly_fee,
  billing_cycle,
  due_day,
  max_users,
  contract_notes
) ON TABLE public.organizations FROM authenticated;

-- O administrador municipal pode alterar somente os dados institucionais abaixo.
GRANT UPDATE (
  name,
  acronym,
  logo_url,
  prefeitura_cnpj,
  social_assistance_fund_name,
  cadunico_total_families,
  cadunico_manager_name,
  social_assistance_secretary_name
) ON TABLE public.organizations TO authenticated;

-- Restringe leitura direta: contract_notes e dados comerciais continuam exclusivos
-- das rotas/RPCs administrativas autorizadas. Mantém os campos usados pelo tenant.
REVOKE SELECT ON TABLE public.organizations FROM authenticated;
GRANT SELECT (
  id,
  name,
  acronym,
  city,
  state,
  created_at,
  slug,
  status,
  is_template,
  organization_type,
  logo_url,
  prefeitura_cnpj,
  social_assistance_fund_name,
  cadunico_total_families,
  cadunico_manager_name,
  social_assistance_secretary_name
) ON TABLE public.organizations TO authenticated;

-- Mantém a forma de resposta da RPC por compatibilidade, sem revelar notas privadas.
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
  SELECT
    o.plan_name,
    o.max_users,
    o.monthly_fee,
    o.billing_cycle,
    o.due_day,
    NULL::text AS contract_notes
  FROM public.organizations o
  WHERE o.id = v_organization_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_admin_current_org_commercial() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_admin_current_org_commercial() TO authenticated;

COMMENT ON FUNCTION public.fn_admin_current_org_commercial() IS
  'Retorna os dados comerciais permitidos ao administrador municipal; contract_notes é exclusivo do Master Global.';

COMMIT;
