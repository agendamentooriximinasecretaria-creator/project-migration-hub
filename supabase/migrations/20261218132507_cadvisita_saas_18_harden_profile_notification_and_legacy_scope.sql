-- Protect mutable identity/authorization columns and keep legacy identifiers tenant-scoped.
CREATE OR REPLACE FUNCTION public.fn_protect_profile_access()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
  v_is_super_admin boolean;
  v_trusted_context boolean := current_user IN ('postgres', 'service_role');
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'O identificador do perfil é imutável.';
  END IF;

  IF NOT v_trusted_context AND auth.uid() IS NOT NULL THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'A organização do perfil só pode ser definida pelo provisionamento autorizado.';
    END IF;

    IF (
      NEW.active IS DISTINCT FROM OLD.active
      OR NEW.email IS DISTINCT FROM OLD.email
    ) AND (
      NOT public.fn_is_admin()
      OR NEW.id = auth.uid()
      OR OLD.organization_id IS DISTINCT FROM public.fn_current_org()
      OR NEW.organization_id IS DISTINCT FROM public.fn_current_org()
    ) THEN
      RAISE EXCEPTION 'Somente o administrador da própria organização pode alterar acesso de outro usuário.';
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = NEW.id
      AND ur.role = 'super_admin'::public.app_role
  ) INTO v_is_super_admin;

  IF v_is_super_admin AND NEW.organization_id IS NOT NULL THEN
    RAISE EXCEPTION 'O Super Administrador não pode estar vinculado a uma organização municipal.';
  END IF;

  IF NEW.active = true
     AND NEW.organization_id IS NULL
     AND NOT v_is_super_admin THEN
    RAISE EXCEPTION 'Um perfil sem organização só pode ser ativado quando possuir o papel Super Administrador.';
  END IF;

  RETURN NEW;
END;
$function$;

-- Profiles can only edit the fields used by the authenticated municipal UI.
REVOKE UPDATE ON TABLE public.profiles FROM authenticated;
REVOKE UPDATE (id, organization_id, full_name, email, phone, active, created_at, updated_at)
  ON TABLE public.profiles FROM authenticated;
GRANT UPDATE (full_name, phone, active, updated_at)
  ON TABLE public.profiles TO authenticated;

-- Role assignment can change the role, never the role row identity or owner.
REVOKE UPDATE ON TABLE public.user_roles FROM authenticated;
REVOKE UPDATE (id, user_id, role, created_at)
  ON TABLE public.user_roles FROM authenticated;
GRANT UPDATE (role) ON TABLE public.user_roles TO authenticated;

-- Ordinary users only mark their own notifications as read.
DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    organization_id = (SELECT public.fn_current_org())
    AND (
      user_id = (SELECT auth.uid())
      OR (SELECT public.fn_can_manage())
    )
  )
  WITH CHECK (
    organization_id = (SELECT public.fn_current_org())
    AND (
      user_id = (SELECT auth.uid())
      OR (SELECT public.fn_can_manage())
    )
  );

REVOKE UPDATE ON TABLE public.notifications FROM authenticated;
REVOKE UPDATE (
  id, organization_id, user_id, title, message, type, link, read_at, created_at
) ON TABLE public.notifications FROM authenticated;
GRANT UPDATE (read_at) ON TABLE public.notifications TO authenticated;

-- Imported legacy IDs are only unique inside their municipality.
DROP INDEX IF EXISTS public.ux_cases_legado;
CREATE UNIQUE INDEX ux_cases_legado
  ON public.service_cases (organization_id, case_type, legacy_id)
  WHERE legacy_id IS NOT NULL;

