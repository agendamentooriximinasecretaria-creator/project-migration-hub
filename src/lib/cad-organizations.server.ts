import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadMasterPixSettingsInput, CadOrganizationAdminInput, CadOrganizationInput, CadOrganizationUpdateInput } from './cad-organization-schema';
import { cadUsersClient } from './cad-users-database';

async function exigirSuperAdmin(caller: SupabaseClient<Database>) {
  const { data: allowed, error } = await cadUsersClient(caller).rpc('fn_is_super_admin');
  if (error || allowed !== true) {
    throw new Error('Acesso negado: somente o Super Administrador pode gerenciar organizações.');
  }
}

export type CadMasterMetric = {
  organization_id: string;
  slug: string;
  organization_name: string;
  status: 'active' | 'suspended';
  users: number;
  active_users: number;
  citizens: number;
  service_cases: number;
  visits_done: number;
};

/**
 * Retorna somente métricas agregadas. A chamada à função SQL usa service_role
 * apenas no servidor, depois da validação da sessão autenticada como super_admin.
 */
export async function getAuthorizedCadMasterMetrics(caller: SupabaseClient<Database>) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const serviceClient = supabaseAdmin as unknown as SupabaseClient;
  const { data, error } = await serviceClient.rpc('fn_master_metrics');
  if (error) {
    throw new Error('Não foi possível carregar os indicadores globais do CADvisita.app.');
  }
  return (data ?? []) as unknown as CadMasterMetric[];
}

export async function listAuthorizedCadOrganizations(caller: SupabaseClient<Database>) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('id, slug, name, acronym, city, state, status, is_template, organization_type, plan_id, plan_name, monthly_fee, billing_cycle, due_day, max_users, contract_notes, created_at')
    .order('created_at', { ascending: false });
  if (error) {
    throw new Error('Não foi possível listar as organizações. Verifique se a etapa de schema SaaS foi aplicada.');
  }
  return data ?? [];
}

type AdminRuntime = {
  supabaseAdmin: typeof import('@/integrations/supabase/client.server').supabaseAdmin;
  cadAdmin: ReturnType<typeof cadUsersClient>;
};

function textoErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error ?? 'Erro desconhecido.');
}

function explicarFalhaCadastro(error: unknown): string {
  const message = textoErro(error);
  const lower = message.toLowerCase();

  if (lower.includes('supabase_service_role_key') || lower.includes('missing supabase environment variable')) {
    return 'Configuração incompleta: cadastre SUPABASE_SERVICE_ROLE_KEY nos Secrets privados do ambiente CADvisita. Não coloque essa chave no código nem no navegador.';
  }
  if (lower.includes('invalid api key') || lower.includes('invalid jwt') || lower.includes('service role')) {
    return 'A credencial administrativa do Supabase está ausente ou inválida. Confira SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nos Secrets privados do ambiente.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered') || lower.includes('email address is already')) {
    return 'Este e-mail já está cadastrado no Supabase Auth. Informe outro e-mail ou regularize o usuário existente antes de tentar novamente.';
  }
  if (lower.includes('duplicate key') || lower.includes('organizations_slug_key') || lower.includes('identificador')) {
    return 'Já existe uma organização com esse identificador. Altere o nome institucional para gerar outro identificador.';
  }
  if (lower.includes('fn_provision_cad_user') || lower.includes('perfil não está no estado pendente')) {
    return 'O Supabase recusou a associação do administrador à organização. Verifique se o perfil Auth foi criado corretamente e se a migration de provisionamento está aplicada.';
  }
  if (lower.includes('acesso negado') || lower.includes('somente o super administrador') || lower.includes('sessão autenticada obrigatória')) {
    return 'A sessão atual não foi reconhecida como Super Administrador. Saia do sistema, entre novamente com a conta Master e tente outra vez.';
  }
  return 'Não foi possível concluir o cadastro. Detalhe técnico: ' + message.slice(0, 260);
}

async function obterAdminRuntime(): Promise<AdminRuntime> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  try {
    // Test the private admin credential before creating any organization or Auth user.
    const { error } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1 });
    if (error) throw error;
  } catch (error) {
    throw new Error(explicarFalhaCadastro(error));
  }
  return { supabaseAdmin, cadAdmin: cadUsersClient(supabaseAdmin) };
}

export async function createAuthorizedCadOrganization(
  data: CadOrganizationInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const cadCaller = cadUsersClient(caller);
  const { supabaseAdmin, cadAdmin } = await obterAdminRuntime();

  const { data: duplicate, error: lookupError } = await cadAdmin
    .from('organizations').select('id').eq('slug', data.slug).maybeSingle();
  if (lookupError) throw new Error('Não foi possível verificar o identificador da organização. Confira as permissões e a conexão com o Supabase.');
  if (duplicate) throw new Error('Já existe uma organização com esse identificador. Informe outro nome institucional.');

  // Validate the model and both reference catalogs before writing anything.
  const { data: templateOrganization, error: templateError } = await cadAdmin
    .from('organizations')
    .select('id')
    .eq('is_template', true)
    .eq('status', 'active')
    .maybeSingle();
  if (templateError || !templateOrganization) {
    throw new Error('A organização-modelo ativa não foi encontrada. O cadastro foi interrompido antes de criar qualquer prefeitura.');
  }
  const templateOrganizationId = templateOrganization.id;

  if (data.plan_id) {
    const { data: selectedPlan, error: selectedPlanError } = await cadAdmin
      .from('organization_plans')
      .select('id, organization_type, is_active')
      .eq('id', data.plan_id)
      .maybeSingle();

    if (selectedPlanError || !selectedPlan) {
      throw new Error('O plano selecionado não foi encontrado no catálogo global.');
    }
    if (!selectedPlan.is_active || selectedPlan.organization_type !== data.organization_type) {
      throw new Error('Selecione um plano ativo compatível com o tipo de organização.');
    }
  }

  const { data: referenceYears, error: yearsError } = await supabaseAdmin
    .from('reference_years')
    .select('year, label, active')
    .eq('organization_id', templateOrganizationId);
  if (yearsError || !referenceYears?.length) {
    throw new Error('O catálogo de exercícios da organização-modelo está vazio ou indisponível. O cadastro não foi iniciado.');
  }

  const { data: lookupOptions, error: lookupsError } = await supabaseAdmin
    .from('lookup_options')
    .select('category, label, value, sort_order, active, color')
    .eq('organization_id', templateOrganizationId);
  if (lookupsError || !lookupOptions?.length) {
    throw new Error('O catálogo de opções da organização-modelo está vazio ou indisponível. O cadastro não foi iniciado.');
  }

  let organizationId: string | null = null;
  let authUserId: string | null = null;
  try {
    // Keep the organization INSERT under the authenticated Master JWT so audit.actor_id is preserved.
    const { data: organization, error: organizationError } = await cadCaller
      .from('organizations')
      .insert({
        name: data.name,
        slug: data.slug,
        acronym: data.acronym?.trim() || null,
        city: data.city?.trim() || null,
        state: data.state,
        status: 'active',
        organization_type: data.organization_type,
        plan_id: data.plan_id,
        plan_name: data.plan_name,
        monthly_fee: data.monthly_fee,
        billing_cycle: data.billing_cycle,
        due_day: data.due_day,
        max_users: data.max_users,
        contract_notes: data.contract_notes?.trim() || null,
      })
      .select('id, name, slug, status')
      .single();
    if (organizationError || !organization) throw organizationError ?? new Error('Organização não criada.');

    organizationId = organization.id;

    const { error: copyYearsError } = await supabaseAdmin.from('reference_years').insert(
      referenceYears.map((item) => ({ ...item, organization_id: organization.id })),
    );
    if (copyYearsError) throw copyYearsError;

    const lookupsToCopy = lookupOptions.map((item) => ({ ...item, organization_id: organization.id }));
    if (data.seed_default_neighborhoods !== false) {
      // Sugestões editáveis; não são uma lista oficial de bairros do município.
      const bairrosSugeridos = ['Centro', 'Zona Rural', 'Cidade Nova', 'Aeroporto', 'São José', 'Santa Terezinha', 'Nova Esperança'];
      const existentes = new Set(lookupOptions.filter((item) => item.category === 'neighborhood').map((item) => item.value.trim().toLocaleLowerCase('pt-BR')));
      const ordem = Math.max(0, ...lookupOptions.filter((item) => item.category === 'neighborhood').map((item) => Number(item.sort_order) || 0)) + 1;
      const novos = bairrosSugeridos.map((label) => ({ label, value: label.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_') }))
        .filter((item) => !existentes.has(item.value.toLocaleLowerCase('pt-BR')))
        .map((item, index) => ({ organization_id: organization.id, category: 'neighborhood', label: item.label, value: item.value, sort_order: ordem + index, active: true, color: null }));
      lookupsToCopy.push(...novos);
    }
    const { error: copyLookupsError } = await supabaseAdmin.from('lookup_options').insert(lookupsToCopy);
    if (copyLookupsError) throw copyLookupsError;

    const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({
      email: data.admin_email,
      password: data.admin_password,
      email_confirm: true,
      user_metadata: { full_name: data.admin_full_name },
    });
    if (creationError || !created.user) throw creationError ?? new Error('Administrador não criado.');
    authUserId = created.user.id;

    const { error: provisionError } = await cadCaller.rpc('fn_provision_cad_user', {
      p_user_id: created.user.id,
      p_full_name: data.admin_full_name,
      p_email: created.user.email ?? data.admin_email,
      p_phone: '',
      p_role: 'admin',
      p_organization_id: organization.id,
    });
    if (provisionError) throw provisionError;

    return {
      ok: true,
      organization: { id: organization.id, name: organization.name, slug: organization.slug, status: organization.status },
      admin: { id: created.user.id, email: created.user.email ?? data.admin_email, role: 'admin' as const },
    };
  } catch (error) {
    let rollbackComplete = true;
    if (authUserId) {
      try {
        const { error: authRollbackError } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
        if (authRollbackError) rollbackComplete = false;
      } catch {
        rollbackComplete = false;
      }
    }
    if (organizationId) {
      try {
        const { error: organizationRollbackError } = await cadAdmin
          .from('organizations').delete().eq('id', organizationId);
        if (organizationRollbackError) rollbackComplete = false;
      } catch {
        rollbackComplete = false;
      }
    }

    const detail = explicarFalhaCadastro(error);
    console.error('[CADvisita] Falha ao criar organização e administrador.', {
      reason: textoErro(error).slice(0, 260),
      rollbackComplete,
      organizationId,
      authUserCreated: Boolean(authUserId),
    });
    if (!rollbackComplete) {
      throw new Error(detail + ' A reversão automática não pôde ser confirmada. Não repita o cadastro antes de conferir a organização e o usuário no Supabase.');
    }
    throw new Error(detail);
  }
}

/** Adiciona um administrador a uma organização municipal existente. Modelos não recebem usuários. */
export async function createAuthorizedCadOrganizationAdmin(
  input: CadOrganizationAdminInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const cadCaller = cadUsersClient(caller);
  const { supabaseAdmin, cadAdmin } = await obterAdminRuntime();

  const { data: organization, error: organizationError } = await cadAdmin
    .from('organizations')
    .select('id, name, status, is_template')
    .eq('id', input.organization_id)
    .maybeSingle();

  if (organizationError || !organization) throw new Error('A organização selecionada não foi encontrada.');
  if (organization.is_template) {
    throw new Error('Esta organização é apenas um modelo de referência. Cadastre uma prefeitura real em Nova organização para criar seu administrador.');
  }
  if (organization.status !== 'active') {
    throw new Error('A organização está suspensa. Reative-a antes de cadastrar administradores.');
  }

  const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({
    email: input.admin_email,
    password: input.admin_password,
    email_confirm: true,
    user_metadata: { full_name: input.admin_full_name },
  });
  if (creationError || !created.user) {
    throw new Error(explicarFalhaCadastro(creationError ?? new Error('Administrador não criado.')));
  }

  try {
    const { error: provisionError } = await cadCaller.rpc('fn_provision_cad_user', {
      p_user_id: created.user.id,
      p_full_name: input.admin_full_name,
      p_email: created.user.email ?? input.admin_email,
      p_phone: '',
      p_role: 'admin',
      p_organization_id: organization.id,
    });
    if (provisionError) throw provisionError;
  } catch (error) {
    let rollbackComplete = true;
    try {
      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      if (deleteError) rollbackComplete = false;
    } catch {
      rollbackComplete = false;
    }

    console.error('[CADvisita] Falha ao provisionar administrador em organização existente.', {
      reason: textoErro(error).slice(0, 260),
      organizationId: organization.id,
      rollbackComplete,
    });
    const detail = explicarFalhaCadastro(error);
    if (!rollbackComplete) {
      throw new Error(detail + ' Não foi possível confirmar a remoção do usuário parcial. Confira o Supabase antes de tentar novamente.');
    }
    throw new Error(detail);
  }

  return {
    ok: true,
    organization: { id: organization.id, name: organization.name },
    admin: { id: created.user.id, email: created.user.email ?? input.admin_email, role: 'admin' as const },
  };
}

export async function updateAuthorizedCadOrganizationStatus(
  id: string,
  status: 'active' | 'suspended',
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const { data: updatedId, error: updateError } = await cadUsersClient(caller)
    .rpc('fn_master_update_organization_status', { p_id: id, p_status: status });
  if (updateError || updatedId !== id) {
    throw new Error(updateError?.message || 'Não foi possível atualizar a situação da organização.');
  }

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('id, slug, name, acronym, city, state, status, created_at')
    .eq('id', id)
    .single();
  if (error || !data) throw new Error('A situação foi atualizada, mas não foi possível recarregar a organização.');
  return data;
}

export async function updateAuthorizedCadOrganization(
  input: CadOrganizationUpdateInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);

  const cadCaller = cadUsersClient(caller);
  // A assinatura real da RPC no banco (pg_get_function_arguments) aceita null nos
  // argumentos text para limpar campos; o gerador do Supabase os marca como não
  // nulos, então a conversão preserva o valor efetivamente enviado ao PostgREST.
  const argumentosAtualizacao = {
    p_id: input.id,
    p_name: input.name,
    p_acronym: input.acronym?.trim() || null,
    p_city: input.city?.trim() || null,
    p_state: input.state?.trim().toUpperCase() || null,
    p_organization_type: input.organization_type,
    p_plan_id: input.plan_id,
    p_plan_name: input.plan_name,
    p_monthly_fee: input.monthly_fee,
    p_billing_cycle: input.billing_cycle,
    p_due_day: input.due_day,
    p_max_users: input.max_users,
    p_contract_notes: input.contract_notes?.trim() || null,
  } as Database['public']['Functions']['fn_master_update_organization']['Args'];
  const { data: updatedId, error: updateError } = await cadCaller.rpc('fn_master_update_organization', argumentosAtualizacao);

  if (updateError || updatedId !== input.id) {
    throw new Error(updateError?.message || 'Não foi possível atualizar os dados e condições comerciais da organização.');
  }

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('id, slug, name, acronym, city, state, status, is_template, organization_type, plan_id, plan_name, monthly_fee, billing_cycle, due_day, max_users, contract_notes, created_at')
    .eq('id', input.id)
    .single();

  if (error || !data) {
    throw new Error('Os dados foram atualizados, mas não foi possível recarregar a organização.');
  }
  return data;
}

export type CadMasterPixSettings={id:'platform';recipient_name:string|null;recipient_document:string|null;pix_key:string|null;bank_name:string|null;bank_branch:string|null;bank_account:string|null;billing_contact:string|null;updated_at:string;updated_by:string|null};
const EMPTY_MASTER_PIX_SETTINGS:Omit<CadMasterPixSettings,'updated_at'|'updated_by'>={id:'platform',recipient_name:null,recipient_document:null,pix_key:null,bank_name:null,bank_branch:null,bank_account:null,billing_contact:null};
export async function getAuthorizedCadMasterPixSettings(caller:SupabaseClient<Database>){await exigirSuperAdmin(caller);const {supabaseAdmin}=await import('@/integrations/supabase/client.server');const {data,error}=await supabaseAdmin.from('master_billing_settings').select('*').eq('id','platform').maybeSingle();if(error)throw new Error('Não foi possível carregar os dados de cobrança Pix do Master.');return(data??{...EMPTY_MASTER_PIX_SETTINGS,updated_at:'',updated_by:null}) as CadMasterPixSettings;}
export async function updateAuthorizedCadMasterPixSettings(input:CadMasterPixSettingsInput,caller:SupabaseClient<Database>){await exigirSuperAdmin(caller);const {data:authData,error:authError}=await caller.auth.getUser();if(authError||!authData.user)throw new Error('Sessão Master não confirmada. Entre novamente.');const {supabaseAdmin}=await import('@/integrations/supabase/client.server');const dataToSave={id:'platform' as const,recipient_name:input.recipient_name?.trim()||null,recipient_document:input.recipient_document?.trim()||null,pix_key:input.pix_key?.trim()||null,bank_name:input.bank_name?.trim()||null,bank_branch:input.bank_branch?.trim()||null,bank_account:input.bank_account?.trim()||null,billing_contact:input.billing_contact?.trim()||null,updated_by:authData.user.id,updated_at:new Date().toISOString()};const {data,error}=await supabaseAdmin.from('master_billing_settings').upsert(dataToSave,{onConflict:'id'}).select('*').single();if(error||!data)throw new Error('Não foi possível salvar os dados de cobrança Pix.');return data as CadMasterPixSettings;}
