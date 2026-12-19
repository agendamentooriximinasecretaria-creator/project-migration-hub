-- Permite que o INSERT autenticado do Master grave apenas a referência do plano.
-- A política organizations_master_insert continua exigindo fn_is_super_admin().
GRANT INSERT (plan_id) ON TABLE public.organizations TO authenticated;
