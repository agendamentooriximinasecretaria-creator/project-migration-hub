REVOKE INSERT, UPDATE ON TABLE public.organizations FROM authenticated;

GRANT INSERT (name, slug, acronym, city, state, status)
  ON TABLE public.organizations TO authenticated;

GRANT UPDATE (name, acronym, city, state, status)
  ON TABLE public.organizations TO authenticated;

