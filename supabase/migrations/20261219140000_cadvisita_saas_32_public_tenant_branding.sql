-- CADvisita SaaS 32: branding público mínimo para subdomínios por organização.
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS logo_url TEXT;
GRANT UPDATE (logo_url) ON public.organizations TO authenticated;
CREATE OR REPLACE FUNCTION public.fn_get_public_organization_branding(p_slug TEXT)
RETURNS TABLE (slug TEXT, organization_name TEXT, acronym TEXT, city TEXT, state TEXT, logo_url TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $function$
 SELECT o.slug, o.name, o.acronym, o.city, o.state, o.logo_url
 FROM public.organizations o
 WHERE lower(o.slug)=lower(trim(COALESCE(p_slug,'')))
   AND o.status='active'
   AND COALESCE(o.is_template,false)=false
 LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.fn_get_public_organization_branding(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_get_public_organization_branding(TEXT) TO anon, authenticated;
