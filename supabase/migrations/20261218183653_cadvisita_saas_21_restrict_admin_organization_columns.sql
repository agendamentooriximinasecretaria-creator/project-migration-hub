-- Municipal administrators must not change the municipality/UF established
-- in the municipal registry. Only name and acronym are editable in the app.
REVOKE UPDATE (city, state) ON TABLE public.organizations FROM authenticated;
