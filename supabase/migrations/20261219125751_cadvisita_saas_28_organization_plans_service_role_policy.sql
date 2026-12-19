-- Make the intended server-only RLS policy explicit for the catalogue.
-- anon and authenticated receive no privileges or policies; only service_role is allowed.
CREATE POLICY organization_plans_service_role_only
  ON public.organization_plans
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
