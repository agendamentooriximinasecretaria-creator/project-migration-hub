-- Comercialização e capacidade por organização. A migration é aditiva:
-- nenhuma coluna/tabela existente é removida, renomeada ou recriada.
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS plan_name TEXT NOT NULL DEFAULT 'Padrão',
  ADD COLUMN IF NOT EXISTS monthly_fee NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS due_day SMALLINT DEFAULT 10,
  ADD COLUMN IF NOT EXISTS max_users INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS contract_notes TEXT;

-- Organizações já existentes recebem um plano inicial explícito e teto de 20
-- usuários; novas organizações usam os defaults comerciais definidos acima.
UPDATE public.organizations
SET plan_name = 'Padrão Municipal',
    monthly_fee = 0.00,
    billing_cycle = 'monthly',
    due_day = 10,
    max_users = 20
WHERE plan_name = 'Padrão'
  AND monthly_fee = 0.00
  AND billing_cycle = 'monthly'
  AND due_day = 10
  AND max_users = 10
  AND contract_notes IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organizations'::regclass
      AND conname = 'organizations_billing_cycle_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_billing_cycle_check
      CHECK (billing_cycle IN ('monthly', 'annual', 'exempt'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organizations'::regclass
      AND conname = 'organizations_due_day_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_due_day_check
      CHECK (due_day BETWEEN 1 AND 31);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organizations'::regclass
      AND conname = 'organizations_max_users_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_max_users_check
      CHECK (max_users > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organizations'::regclass
      AND conname = 'organizations_monthly_fee_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_monthly_fee_check
      CHECK (monthly_fee >= 0);
  END IF;
END
$$;

-- INSERT remains protected by organizations_master_insert RLS, which requires
-- fn_is_super_admin(). Do not grant UPDATE of commercial columns to clients.
GRANT INSERT (plan_name, monthly_fee, billing_cycle, due_day, max_users, contract_notes)
  ON TABLE public.organizations TO authenticated;

-- Only the authenticated Master Global can renegotiate commercial and
-- institutional fields. SECURITY DEFINER is guarded by the existing MFA-aware
-- fn_is_super_admin() check. Status, slug and is_template are not parameters.
CREATE OR REPLACE FUNCTION public.fn_master_update_organization(
  p_id UUID,
  p_name TEXT,
  p_acronym TEXT,
  p_city TEXT,
  p_state TEXT,
  p_plan_name TEXT,
  p_monthly_fee NUMERIC,
  p_billing_cycle TEXT,
  p_due_day SMALLINT,
  p_max_users INTEGER,
  p_contract_notes TEXT
)
RETURNS UUID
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

  IF NULLIF(BTRIM(p_plan_name), '') IS NULL OR LENGTH(BTRIM(p_plan_name)) > 60 THEN
    RAISE EXCEPTION 'Informe um nome de plano entre 2 e 60 caracteres.';
  END IF;

  IF p_monthly_fee IS NULL OR p_monthly_fee < 0 OR p_monthly_fee > 99999999.99 THEN
    RAISE EXCEPTION 'O valor contratado deve ser igual ou maior que zero.';
  END IF;

  IF p_billing_cycle NOT IN ('monthly', 'annual', 'exempt') THEN
    RAISE EXCEPTION 'Ciclo de cobrança inválido.';
  END IF;

  IF p_due_day IS NULL OR p_due_day < 1 OR p_due_day > 31 THEN
    RAISE EXCEPTION 'O dia de vencimento deve estar entre 1 e 31.';
  END IF;

  IF p_max_users IS NULL OR p_max_users < 1 THEN
    RAISE EXCEPTION 'O limite de usuários deve ser maior que zero.';
  END IF;

  UPDATE public.organizations
  SET name = BTRIM(p_name),
      acronym = NULLIF(BTRIM(COALESCE(p_acronym, '')), ''),
      city = NULLIF(BTRIM(COALESCE(p_city, '')), ''),
      state = NULLIF(UPPER(BTRIM(COALESCE(p_state, ''))), ''),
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
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.fn_master_update_organization(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
) TO authenticated;

COMMENT ON FUNCTION public.fn_master_update_organization(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
) IS 'Atualiza identificação e condições comerciais somente para o Master Global ativo com MFA AAL2. Não altera status, slug ou is_template.';
