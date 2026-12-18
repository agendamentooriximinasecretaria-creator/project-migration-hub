DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select
ON public.audit_logs
FOR SELECT TO authenticated
USING (
  (
    (SELECT public.fn_can_audit())
    AND organization_id = (SELECT public.fn_current_org())
  )
  OR (
    (SELECT public.fn_is_super_admin())
    AND (
      organization_id IS NULL
      OR table_name = 'organizations'
    )
  )
);

