CREATE OR REPLACE FUNCTION public.fn_validate_import_batch_author()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_author_org uuid;
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    SELECT p.organization_id
      INTO v_author_org
    FROM public.profiles p
    WHERE p.id = NEW.created_by;

    IF v_author_org IS DISTINCT FROM NEW.organization_id THEN
      RAISE EXCEPTION 'O autor do lote de importação não pertence à mesma organização.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_import_batch_author_tenant ON public.import_batches;
CREATE TRIGGER trg_import_batch_author_tenant
BEFORE INSERT OR UPDATE ON public.import_batches
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_import_batch_author();

REVOKE ALL ON FUNCTION public.fn_validate_import_batch_author() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_validate_case_event_author()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_case_org uuid;
  v_actor_org uuid;
BEGIN
  SELECT c.organization_id
    INTO v_case_org
  FROM public.service_cases c
  WHERE c.id = NEW.case_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'O caso relacionado ao evento não foi encontrado.';
  END IF;

  IF NEW.actor_id IS NOT NULL THEN
    SELECT p.organization_id
      INTO v_actor_org
    FROM public.profiles p
    WHERE p.id = NEW.actor_id;

    IF v_actor_org IS DISTINCT FROM v_case_org THEN
      RAISE EXCEPTION 'O autor do evento não pertence à mesma organização do caso.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_case_event_author_tenant ON public.case_events;
CREATE TRIGGER trg_case_event_author_tenant
BEFORE INSERT OR UPDATE ON public.case_events
FOR EACH ROW EXECUTE FUNCTION public.fn_validate_case_event_author();

REVOKE ALL ON FUNCTION public.fn_validate_case_event_author() FROM PUBLIC, anon, authenticated;

