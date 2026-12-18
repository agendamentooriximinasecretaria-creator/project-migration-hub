-- Classificação comercial aditiva: clientes públicos e privados.
-- A coluna nova recebe 'public' nas organizações já existentes.
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS organization_type text NOT NULL DEFAULT 'public';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.organizations'::regclass
      AND conname = 'organizations_organization_type_check'
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_organization_type_check
      CHECK (organization_type IN ('public', 'private'));
  END IF;
END
$$;

UPDATE public.organizations
SET organization_type = 'public'
WHERE organization_type IS NULL OR BTRIM(organization_type) = '';

-- Classification metadata is safe to read for the current tenant; commercial
-- fields remain protected by column-level grants and existing tenant RLS.
GRANT SELECT (organization_type) ON TABLE public.organizations TO authenticated;
GRANT INSERT (organization_type) ON TABLE public.organizations TO authenticated;

-- Replace the prior guarded Master RPC signature with the extended signature.
DROP FUNCTION IF EXISTS public.fn_master_update_organization(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
);

CREATE OR REPLACE FUNCTION public.fn_master_update_organization(
  p_id UUID,
  p_name TEXT,
  p_acronym TEXT,
  p_city TEXT,
  p_state TEXT,
  p_organization_type TEXT,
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

  IF p_organization_type NOT IN ('public', 'private') THEN
    RAISE EXCEPTION 'Tipo de organização inválido.';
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
      organization_type = p_organization_type,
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
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_master_update_organization(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
) TO authenticated;

COMMENT ON FUNCTION public.fn_master_update_organization(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, SMALLINT, INTEGER, TEXT
) IS 'Atualiza identificação, classificação e condições comerciais somente para o Master Global ativo com MFA AAL2.';
