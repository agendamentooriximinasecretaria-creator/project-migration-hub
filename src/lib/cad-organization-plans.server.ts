import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type {
  CadOrganizationPlanCreateInput,
  CadOrganizationPlanUpdateInput,
} from './cad-organization-schema';
import { cadUsersClient } from './cad-users-database';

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
  return data ?? [];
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
  return data;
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
  return data;
}
