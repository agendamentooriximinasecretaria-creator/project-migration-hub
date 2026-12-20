import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type {
  CadOrganizationPlanCreateInput,
  CadOrganizationPlanUpdateInput,
} from './cad-organization-schema';
import type { BillingCycle, OrganizationPlan, OrganizationType } from '@/cad/lib/types';
import { cadUsersClient } from './cad-users-database';

type PlanoRow = Database['public']['Tables']['organization_plans']['Row'];

/**
 * O banco guarda organization_type e billing_cycle como text com CHECK constraint
 * (public|private e monthly|annual|exempt). O gerador do Supabase devolve essas
 * colunas como string, então o estreitamento para o tipo do domínio acontece na
 * fronteira entre o banco e a aplicação.
 */
const TIPOS_ORGANIZACAO: readonly string[] = ['public', 'private'];
const CICLOS_FATURAMENTO: readonly string[] = ['monthly', 'annual', 'exempt'];

function estreitarTipoOrganizacao(valor: string): OrganizationType {
  return TIPOS_ORGANIZACAO.includes(valor) ? (valor as OrganizationType) : 'public';
}

function estreitarCicloFaturamento(valor: string): BillingCycle {
  return CICLOS_FATURAMENTO.includes(valor) ? (valor as BillingCycle) : 'monthly';
}

function paraPlanoDoDominio(linha: PlanoRow): OrganizationPlan {
  return {
    id: linha.id,
    organization_type: estreitarTipoOrganizacao(linha.organization_type),
    name: linha.name,
    monthly_fee: linha.monthly_fee,
    billing_cycle: estreitarCicloFaturamento(linha.billing_cycle),
    due_day: linha.due_day,
    max_users: linha.max_users,
    description: linha.description,
    is_active: linha.is_active,
    created_at: linha.created_at,
    updated_at: linha.updated_at,
  };
}

async function exigirSuperAdmin(caller: SupabaseClient<Database>) {
  const { data: allowed, error } = await cadUsersClient(caller).rpc('fn_is_super_admin');
  if (error || allowed !== true) {
    throw new Error('Acesso negado: somente o Super Administrador pode gerenciar o catálogo global de planos.');
  }
}

function mensagemErro(error: { code?: string; message: string }, fallback: string) {
  if (error.code === '23505') {
    return 'Já existe um plano com esse nome para o tipo de organização selecionado.';
  }
  if (error.code === '23514') {
    return 'As condições do plano estão fora dos limites permitidos.';
  }
  return error.message || fallback;
}

/** O catálogo é acessado somente no servidor após validar a sessão Master. */
export async function listAuthorizedCadOrganizationPlans(caller: SupabaseClient<Database>) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin
    .from('organization_plans')
    .select('id, organization_type, name, monthly_fee, billing_cycle, due_day, max_users, description, is_active, created_at, updated_at')
    .order('organization_type', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error('Não foi possível carregar o catálogo global de planos.');
  }
  return (data ?? []).map(paraPlanoDoDominio);
}

export async function createAuthorizedCadOrganizationPlan(
  input: CadOrganizationPlanCreateInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin
    .from('organization_plans')
    .insert({
      organization_type: input.organization_type,
      name: input.name.trim(),
      monthly_fee: input.monthly_fee,
      billing_cycle: input.billing_cycle,
      due_day: input.due_day,
      max_users: input.max_users,
      description: input.description?.trim() || null,
      is_active: input.is_active,
    })
    .select('id, organization_type, name, monthly_fee, billing_cycle, due_day, max_users, description, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(error ? mensagemErro(error, 'Não foi possível cadastrar o plano.') : 'Não foi possível cadastrar o plano.');
  }
  return paraPlanoDoDominio(data);
}

export async function updateAuthorizedCadOrganizationPlan(
  input: CadOrganizationPlanUpdateInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');

  const { data: current, error: currentError } = await supabaseAdmin
    .from('organization_plans')
    .select('id, organization_type')
    .eq('id', input.id)
    .maybeSingle();

  if (currentError || !current) {
    throw new Error('O plano selecionado não foi encontrado.');
  }

  if (current.organization_type !== input.organization_type) {
    const { count, error: usageError } = await supabaseAdmin
      .from('organizations')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', input.id);
    if (usageError) {
      throw new Error('Não foi possível verificar os contratos associados ao plano.');
    }
    if ((count ?? 0) > 0) {
      throw new Error('Não é possível trocar o tipo de um plano já associado a organizações. Crie outro plano e migre os clientes individualmente.');
    }
  }

  const { data, error } = await supabaseAdmin
    .from('organization_plans')
    .update({
      organization_type: input.organization_type,
      name: input.name.trim(),
      monthly_fee: input.monthly_fee,
      billing_cycle: input.billing_cycle,
      due_day: input.due_day,
      max_users: input.max_users,
      description: input.description?.trim() || null,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.id)
    .select('id, organization_type, name, monthly_fee, billing_cycle, due_day, max_users, description, is_active, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(error ? mensagemErro(error, 'Não foi possível atualizar o plano.') : 'Não foi possível atualizar o plano.');
  }
  return paraPlanoDoDominio(data);
}


const DEFAULT_CAD_ORGANIZATION_PLANS: readonly CadOrganizationPlanCreateInput[] = [
  {
    organization_type: 'public',
    name: 'Básico Municipal (Pequeno Porte)',
    monthly_fee: 1490,
    billing_cycle: 'monthly',
    due_day: 10,
    max_users: 10,
    description: 'Ideal para municípios de pequeno porte com 1 unidade de CRAS e equipe de campo reduzida.',
    is_active: true,
  },
  {
    organization_type: 'public',
    name: 'Intermediário Municipal (Médio Porte)',
    monthly_fee: 2490,
    billing_cycle: 'monthly',
    due_day: 10,
    max_users: 25,
    description: 'Para cidades médias com múltiplos CRAS, coordenação e até 25 operadores simultâneos.',
    is_active: true,
  },
  {
    organization_type: 'public',
    name: 'Avançado Municipal (Grande Porte)',
    monthly_fee: 3990,
    billing_cycle: 'monthly',
    due_day: 10,
    max_users: 60,
    description: 'Para cidades de grande porte com ampla rede socioassistencial e equipes volantes.',
    is_active: true,
  },
  {
    organization_type: 'public',
    name: 'Institucional / Cortesia / Piloto',
    monthly_fee: 0,
    billing_cycle: 'exempt',
    due_day: 1,
    max_users: 15,
    description: 'Contrato gratuito de parceria técnica, cidades-piloto ou homologação. Acesso permanente sem faturamento.',
    is_active: true,
  },
  {
    organization_type: 'private',
    name: 'Padrão Corporativo',
    monthly_fee: 1990,
    billing_cycle: 'monthly',
    due_day: 10,
    max_users: 15,
    description: 'Para consultorias e empresas privadas de apoio socioassistencial.',
    is_active: true,
  },
];

/** Insere apenas modelos ausentes; nunca altera planos já cadastrados. */
export async function seedDefaultCadOrganizationPlans(caller: SupabaseClient<Database>) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('organization_plans')
    .select('organization_type, name')
    .in('organization_type', ['public', 'private']);

  if (lookupError) {
    throw new Error('Não foi possível consultar o catálogo atual antes de inserir os modelos padrão.');
  }

  const existingKeys = new Set(
    (existing ?? []).map((plan) => `${plan.organization_type}:${plan.name.trim().toLocaleLowerCase('pt-BR')}`),
  );
  const created: { organization_type: 'public' | 'private'; name: string }[] = [];
  let skippedCount = 0;

  for (const plan of DEFAULT_CAD_ORGANIZATION_PLANS) {
    const key = `${plan.organization_type}:${plan.name.trim().toLocaleLowerCase('pt-BR')}`;
    if (existingKeys.has(key)) {
      skippedCount += 1;
      continue;
    }

    const { data, error } = await supabaseAdmin
      .from('organization_plans')
      .insert({ ...plan, description: plan.description ?? null })
      .select('organization_type, name')
      .single();

    if (error) {
      if (error.code === '23505') {
        skippedCount += 1;
        continue;
      }
      throw new Error(error.message || `Não foi possível inserir o modelo "${plan.name}".`);
    }
    if (!data) {
      throw new Error(`O banco não confirmou a inclusão do modelo "${plan.name}".`);
    }

    created.push({ organization_type: estreitarTipoOrganizacao(data.organization_type), name: data.name });
    existingKeys.add(key);
  }

  return {
    createdCount: created.length,
    skippedCount,
    totalCount: DEFAULT_CAD_ORGANIZATION_PLANS.length,
    created,
  };
}
