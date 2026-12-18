ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  -- Preserve any explicitly selected template. When none exists, designate
  -- the original seed organization once, without changing its identity.
  IF NOT EXISTS (
    SELECT 1 FROM public.organizations WHERE is_template = true
  ) THEN
    UPDATE public.organizations
    SET is_template = true
    WHERE id = '00000000-0000-4000-8000-000000000001';
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_organizations_single_template
  ON public.organizations (is_template)
  WHERE is_template = true;

