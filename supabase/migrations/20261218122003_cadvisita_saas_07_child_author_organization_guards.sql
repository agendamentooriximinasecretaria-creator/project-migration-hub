CREATE OR REPLACE FUNCTION public.fn_validate_tenant_relationships()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_organization_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'service_cases' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.citizens c WHERE c.id = NEW.citizen_id;
    IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O cidadão do caso não pertence à mesma organização.';
    END IF;

    IF NEW.reference_year_id IS NOT NULL THEN
      SELECT y.organization_id INTO v_organization_id
      FROM public.reference_years y WHERE y.id = NEW.reference_year_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O exercício de referência não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.assigned_to IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.assigned_to;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O entrevistador atribuído não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.reception_id IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.reception_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O profissional de recepção não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O autor do caso não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.updated_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.updated_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O responsável pela atualização não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.deleted_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.deleted_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O responsável pela exclusão não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'appointments' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.service_cases c WHERE c.id = NEW.case_id;
    IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O caso do agendamento não pertence à mesma organização.';
    END IF;

    IF NEW.assigned_to IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.assigned_to;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O profissional do agendamento não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O autor do agendamento não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'visits' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.service_cases c WHERE c.id = NEW.case_id;
    IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O caso da visita não pertence à mesma organização.';
    END IF;

    IF NEW.appointment_id IS NOT NULL THEN
      SELECT a.organization_id INTO v_organization_id
      FROM public.appointments a WHERE a.id = NEW.appointment_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O agendamento da visita não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.interviewer_id IS NOT NULL THEN
      SELECT tm.organization_id INTO v_organization_id
      FROM public.team_members tm WHERE tm.id = NEW.interviewer_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O entrevistador da visita não pertence à mesma organização.';
      END IF;
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O autor da visita não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'citizen_addresses' THEN
    SELECT c.organization_id INTO v_organization_id
    FROM public.citizens c WHERE c.id = NEW.citizen_id;
    IF v_organization_id IS DISTINCT FROM public.fn_current_org() THEN
      RAISE EXCEPTION 'O cidadão do endereço não pertence à organização da sessão.';
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM public.fn_current_org() THEN
        RAISE EXCEPTION 'O autor do endereço não pertence à organização da sessão.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'visit_results' THEN
    SELECT v.organization_id INTO v_organization_id
    FROM public.visits v WHERE v.id = NEW.visit_id;
    IF v_organization_id IS DISTINCT FROM public.fn_current_org() THEN
      RAISE EXCEPTION 'A visita do resultado não pertence à organização da sessão.';
    END IF;

    IF NEW.created_by IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.created_by;
      IF v_organization_id IS DISTINCT FROM public.fn_current_org() THEN
        RAISE EXCEPTION 'O autor do resultado não pertence à organização da sessão.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'team_members' THEN
    IF NEW.profile_id IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.profile_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O perfil do profissional não pertence à mesma organização.';
      END IF;
    END IF;

  ELSIF TG_TABLE_NAME = 'notifications' THEN
    IF NEW.user_id IS NOT NULL THEN
      SELECT p.organization_id INTO v_organization_id
      FROM public.profiles p WHERE p.id = NEW.user_id;
      IF v_organization_id IS DISTINCT FROM NEW.organization_id THEN
        RAISE EXCEPTION 'O destinatário da notificação não pertence à mesma organização.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.citizen_addresses;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.citizen_addresses
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

DROP TRIGGER IF EXISTS trg_tenant_relations ON public.visit_results;
CREATE TRIGGER trg_tenant_relations
BEFORE INSERT OR UPDATE ON public.visit_results
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_tenant_relationships();

