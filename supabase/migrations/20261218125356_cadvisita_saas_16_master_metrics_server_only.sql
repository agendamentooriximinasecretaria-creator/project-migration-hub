CREATE OR REPLACE FUNCTION public.fn_master_metrics()
RETURNS TABLE (
  organization_id uuid,
  slug text,
  organization_name text,
  status text,
  users bigint,
  active_users bigint,
  citizens bigint,
  service_cases bigint,
  visits_done bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT
    o.id,
    o.slug,
    o.name,
    o.status,
    (SELECT count(*) FROM public.profiles p WHERE p.organization_id = o.id),
    (SELECT count(*) FROM public.profiles p WHERE p.organization_id = o.id AND p.active = true),
    (SELECT count(*) FROM public.citizens c WHERE c.organization_id = o.id AND c.active = true),
    (SELECT count(*) FROM public.service_cases sc WHERE sc.organization_id = o.id AND sc.deleted_at IS NULL),
    (SELECT count(*) FROM public.service_cases sc WHERE sc.organization_id = o.id AND sc.deleted_at IS NULL AND sc.visit_status = 'realizado')
  FROM public.organizations o
  ORDER BY o.name;
$function$;

REVOKE ALL ON FUNCTION public.fn_master_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_master_metrics() TO service_role;

