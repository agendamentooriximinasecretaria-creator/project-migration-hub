BEGIN;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS logo_url text;

-- A permissão é restrita à coluna do brasão; as permissões de nome/slug permanecem intactas.
GRANT UPDATE (logo_url) ON TABLE public.organizations TO authenticated;

DROP POLICY IF EXISTS organizations_admin_logo_update ON public.organizations;
CREATE POLICY organizations_admin_logo_update
ON public.organizations
FOR UPDATE TO authenticated
USING (
  public.fn_is_admin()
  AND id = public.fn_current_org()
)
WITH CHECK (
  public.fn_is_admin()
  AND id = public.fn_current_org()
);

-- O Super Admin continua coberto pela política global já existente de organizações.
COMMIT;
