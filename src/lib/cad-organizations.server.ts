import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadOrganizationInput, CadOrganizationUpdateInput } from './cad-organization-schema';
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
  const { data, error } = await cadUsersClient(caller)
    .from('organizations')
    .select('id, slug, name, acronym, city, state, status, created_at')
    .order('created_at', { ascending: false });
  if (error) {
    throw new Error('Não foi possível listar as organizações. Verifique se a etapa de schema SaaS foi aplicada.');
  }
  return data ?? [];
}

export async function createAuthorizedCadOrganization(
  data: CadOrganizationInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  // The caller is validated above. Organization writes intentionally use the
  // server-only service-role client because authenticated has no INSERT/UPDATE
  // grants on organizations; the service key never reaches the browser.
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const cadAdmin = cadUsersClient(supabaseAdmin);

  const { data: duplicate, error: lookupError } = await cadAdmin
    .from('organizations').select('id').eq('slug', data.slug).maybeSingle();
  if (lookupError) throw new Error('A base ainda não está preparada para organizações SaaS (slug/status).');
  if (duplicate) throw new Error('Já existe uma organização com esse identificador.');

  let organizationId: string | null = null;
  let authUserId: string | null = null;
  try {
    const { data: organization, error: organizationError } = await cadAdmin
      .from('organizations')
      .insert({
        name: data.name, slug: data.slug, acronym: data.acronym?.trim() || null,
        city: data.city?.trim() || null, state: data.state, status: 'active',
      })
      .select('*').single();
    if (organizationError || !organization) throw organizationError ?? new Error('Organização não criada.');
    const newOrganizationId = organization.id;
    organizationId = newOrganizationId;

    // New tenants receive copies of the non-personal reference catalog only.
    // The source organization remains untouched; generated IDs belong to the new tenant.
    const { data: templateOrganization, error: templateError } = await cadAdmin
      .from('organizations')
      .select('id')
      .eq('is_template', true)
      .eq('status', 'active')
      .maybeSingle();
    if (templateError || !templateOrganization) {
      throw templateError ?? new Error('Organização-modelo ativa não foi configurada.');
    }
    const templateOrganizationId = templateOrganization.id;
    const { data: referenceYears, error: yearsError } = await supabaseAdmin
      .from('reference_years')
      .select('year, label, active')
      .eq('organization_id', templateOrganizationId);
    if (yearsError || !referenceYears?.length) throw yearsError ?? new Error('Catálogo de exercícios padrão não encontrado.');
    const { error: copyYearsError } = await supabaseAdmin.from('reference_years').insert(
      referenceYears.map((item) => ({ ...item, organization_id: newOrganizationId })),
    );
    if (copyYearsError) throw copyYearsError;

    const { data: lookupOptions, error: lookupsError } = await supabaseAdmin
      .from('lookup_options')
      .select('category, label, value, sort_order, active, color')
      .eq('organization_id', templateOrganizationId);
    if (lookupsError || !lookupOptions?.length) throw lookupsError ?? new Error('Catálogo de opções padrão não encontrado.');
    const { error: copyLookupsError } = await supabaseAdmin.from('lookup_options').insert(
      lookupOptions.map((item) => ({ ...item, organization_id: newOrganizationId })),
    );
    if (copyLookupsError) throw copyLookupsError;

    const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({
      email: data.admin_email,
      password: data.admin_password,
      email_confirm: true,
      user_metadata: { full_name: data.admin_full_name },
    });
    if (creationError || !created.user) throw creationError ?? new Error('Administrador não criado.');
    authUserId = created.user.id;

    const { error: profileError } = await cadAdmin.from('profiles').upsert({
      id: authUserId, full_name: data.admin_full_name,
      email: created.user.email ?? data.admin_email, organization_id: organizationId,
      active: false, phone: null,
    }, { onConflict: 'id' }).select('id').single();
    if (profileError) throw profileError;

    const { error: removeDefaultRoleError } = await cadAdmin.from('user_roles').delete().eq('user_id', authUserId);
    if (removeDefaultRoleError) throw removeDefaultRoleError;
    const { error: roleError } = await cadAdmin.from('user_roles').insert({ user_id: authUserId, role: 'admin' });
    if (roleError) throw roleError;
    const { error: activateProfileError } = await cadAdmin
      .from('profiles')
      .update({ active: true })
      .eq('id', authUserId);
    if (activateProfileError) throw activateProfileError;

    return {
      ok: true,
      organization: { id: organization.id, name: organization.name, slug: organization.slug, status: organization.status },
      admin: { id: authUserId, email: created.user.email ?? data.admin_email, role: 'admin' as const },
    };
  } catch {
    // Auth user deletion cascades to profiles and user_roles; deleting the tenant
    // cascades to its copied reference years and lookup catalog.
    let rollbackComplete = true;
    if (authUserId) {
      const { error: authRollbackError } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
      if (authRollbackError) rollbackComplete = false;
    }
    if (organizationId) {
      const { error: organizationRollbackError } = await cadAdmin
        .from('organizations')
        .delete()
        .eq('id', organizationId);
      if (organizationRollbackError) rollbackComplete = false;
    }
    if (!rollbackComplete) {
      throw new Error('A criação falhou e a reversão automática ficou incompleta. Não repita o cadastro antes de conferir usuários, perfis e organização no painel administrativo do Supabase.');
    }
    throw new Error('Não foi possível concluir o cadastro. Os recursos parciais criados nesta tentativa foram revertidos.');
  }
}

export async function updateAuthorizedCadOrganizationStatus(
  id: string,
  status: 'active' | 'suspended',
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  // Keep the elevated write server-side and only after exigirSuperAdmin succeeds.
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await cadUsersClient(supabaseAdmin)
    .from('organizations')
    .update({ status })
    .eq('id', id)
    .select('id, slug, name, acronym, city, state, status, created_at')
    .single();
  if (error || !data) {
    throw new Error('Não foi possível atualizar a situação da organização. Verifique o identificador e as permissões.');
  }
  return data;
}

export async function updateAuthorizedCadOrganization(
  input: CadOrganizationUpdateInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  // Keep the elevated write server-side and only after exigirSuperAdmin succeeds.
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await cadUsersClient(supabaseAdmin)
    .from('organizations')
    .update({
      name: input.name,
      acronym: input.acronym?.trim() || null,
      city: input.city?.trim() || null,
      state: input.state?.trim().toUpperCase() || null,
    })
    .eq('id', input.id)
    .select('id, slug, name, acronym, city, state, status, created_at')
    .single();

  if (error || !data) {
    throw new Error('Não foi possível atualizar os dados da organização. Verifique as permissões.');
  }
  return data;
}
