-- Catálogo global de planos do CADvisita.app.
-- Organizações existentes mantêm seus valores comerciais como snapshot; nenhum contrato é reprecificado.
CREATE TABLE IF NOT EXISTS public.organization_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_type text NOT NULL CHECK (organization_type IN ('public', 'private')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
  monthly_fee numeric(10,2) NOT NULL DEFAULT 0 CHECK (monthly_fee >= 0),
  billing_cycle text NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'annual', 'exempt')),
  due_day smallint NOT NULL DEFAULT 10 CHECK (due_day BETWEEN 1 AND 31),
  max_users integer NOT NULL DEFAULT 10 CHECK (max_users > 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS organization_plans_type_name_unique_idx
  ON public.organization_plans (organization_type, lower(btrim(name)));

CREATE INDEX IF NOT EXISTS organization_plans_active_type_idx
  ON public.organization_plans (organization_type, is_active);

ALTER TABLE public.organization_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_plans FORCE ROW LEVEL SECURITY;

-- The plan catalogue is accessed only by guarded server functions using the
-- server-only service role. No browser role can query or mutate this table.
REVOKE ALL ON TABLE public.organization_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.organization_plans TO service_role;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS plan_id uuid
  REFERENCES public.organization_plans(id)
  ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS organizations_plan_id_idx
  ON public.organizations (plan_id)
  WHERE plan_id IS NOT NULL;

-- Replace the Master-only RPC with a version that also links a contract to a
-- catalogue plan. Existing commercial snapshots remain individually editable.
DROP FUNCTION IF EXISTS public.fn_master_update_organization(
  uuid, text, text, text, text, text, text, numeric, text, smallint, integer, text
);

CREATE OR REPLACE FUNCTION public.fn_master_update_organization(
  p_id uuid,
  p_name text,
  p_acronym text,
  p_city text,
  p_state text,
  p_organization_type text,
  p_plan_id uuid,
  p_plan_name text,
  p_monthly_fee numeric,
  p_billing_cycle text,
  p_due_day smallint,
  p_max_users integer,
  p_contract_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF NOT public.fn_is_super_admin() THEN
    RAISE EXCEPTION 'Acesso negado: somente o Master Global pode alterar contratos e planos.';
  END IF;

  IF p_id IS NULL OR NULLIF(BTRIM(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'Organização e nome institucional são obrigatórios.';
  END IF;

  IF p_organization_type IS NULL OR p_organization_type NOT IN ('public', 'private') THEN
    RAISE EXCEPTION 'Tipo de organização inválido.';
  END IF;

  IF p_plan_name IS NULL OR NULLIF(BTRIM(p_plan_name), '') IS NULL OR LENGTH(BTRIM(p_plan_name)) > 60 THEN
    RAISE EXCEPTION 'Informe um nome de plano entre 2 e 60 caracteres.';
  END IF;

  IF p_monthly_fee IS NULL OR p_monthly_fee < 0 OR p_monthly_fee > 99999999.99 THEN
    RAISE EXCEPTION 'O valor contratado deve ser igual ou maior que zero.';
  END IF;

  IF p_billing_cycle IS NULL OR p_billing_cycle NOT IN ('monthly', 'annual', 'exempt') THEN
    RAISE EXCEPTION 'Ciclo de cobrança inválido.';
  END IF;

  IF p_due_day IS NULL OR p_due_day < 1 OR p_due_day > 31 THEN
    RAISE EXCEPTION 'O dia de vencimento deve estar entre 1 e 31.';
  END IF;

  IF p_max_users IS NULL OR p_max_users < 1 THEN
    RAISE EXCEPTION 'O limite de usuários deve ser maior que zero.';
  END IF;

  IF p_plan_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.organization_plans plan
    WHERE plan.id = p_plan_id
      AND plan.organization_type = p_organization_type
      AND (
        plan.is_active = true
        OR EXISTS (
          SELECT 1 FROM public.organizations current_org
          WHERE current_org.id = p_id AND current_org.plan_id = plan.id
        )
      )
  ) THEN
    RAISE EXCEPTION 'O plano selecionado não existe, está inativo ou pertence a outro tipo de organização.';
  END IF;

  UPDATE public.organizations
  SET name = BTRIM(p_name),
      acronym = NULLIF(BTRIM(COALESCE(p_acronym, '')), ''),
      city = NULLIF(BTRIM(COALESCE(p_city, '')), ''),
      state = NULLIF(UPPER(BTRIM(COALESCE(p_state, ''))), ''),
      organization_type = p_organization_type,
      plan_id = p_plan_id,
      plan_name = BTRIM(p_plan_name),
      monthly_fee = p_monthly_fee,
      billing_cycle = p_billing_cycle,
      due_day = p_due_day,
      max_users = p_max_users,
      contract_notes = NULLIF(BTRIM(COALESCE(p_contract_notes, '')), '')
  WHERE id = p_id
    AND is_template = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organização municipal não encontrada.';
  END IF;

  RETURN p_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.fn_master_update_organization(
  uuid, text, text, text, text, text, uuid, text, numeric, text, smallint, integer, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_master_update_organization(
  uuid, text, text, text, text, text, uuid, text, numeric, text, smallint, integer, text
) TO authenticated;

COMMENT ON TABLE public.organization_plans IS
  'Catálogo global de planos comerciais gerenciado exclusivamente pelo Master Global no servidor.';
COMMENT ON FUNCTION public.fn_master_update_organization(
  uuid, text, text, text, text, text, uuid, text, numeric, text, smallint, integer, text
) IS 'Atualiza identificação, tipo, associação de plano e snapshot comercial somente para o Master Global ativo com MFA AAL2.';
