-- CADvisita SaaS 33: o branding público é consultado apenas antes da autenticação.
-- A sessão autenticada não precisa chamar a função; reduz a superfície de RPC exposta.
REVOKE EXECUTE ON FUNCTION public.fn_get_public_organization_branding(TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.fn_get_public_organization_branding(TEXT) TO anon;
