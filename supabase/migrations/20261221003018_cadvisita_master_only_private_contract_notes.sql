-- Keep the existing RPC response shape for compatibility, but never disclose
-- confidential Master contract notes to municipal administrators.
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
  'Retorna somente dados de contrato permitidos ao administrador municipal; contract_notes é exclusivo do Master Global.';
