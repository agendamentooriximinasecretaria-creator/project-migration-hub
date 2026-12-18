import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadOrganizationInput } from './cad-organization-schema';
import { cadUsersClient } from './cad-users-database';

async function exigirSuperAdmin(caller: SupabaseClient<Database>) {
  const { data: allowed, error } = await cadUsersClient(caller).rpc('fn_is_super_admin');
  if (error || allowed !== true) {
    throw new Error('Acesso negado: somente o Super Administrador pode gerenciar organizações.');
  }
}

export async function listAuthorizedCadOrganizations(caller: SupabaseClient<Database>) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await cadUsersClient(supabaseAdmin)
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
    organizationId = organization.id;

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
      active: true, phone: null,
    }, { onConflict: 'id' }).select('id').single();
    if (profileError) throw profileError;

    const { error: removeDefaultRoleError } = await cadAdmin.from('user_roles').delete().eq('user_id', authUserId);
    if (removeDefaultRoleError) throw removeDefaultRoleError;
    const { error: roleError } = await cadAdmin.from('user_roles').insert({ user_id: authUserId, role: 'admin' });
    if (roleError) throw roleError;

    return {
      ok: true,
      organization: { id: organization.id, name: organization.name, slug: organization.slug, status: organization.status },
      admin: { id: authUserId, email: created.user.email ?? data.admin_email, role: 'admin' as const },
    };
  } catch {
    if (authUserId) await supabaseAdmin.auth.admin.deleteUser(authUserId);
    if (organizationId) await cadAdmin.from('organizations').delete().eq('id', organizationId);
    throw new Error('Não foi possível concluir o cadastro. A criação parcial foi revertida quando possível; confira o schema e os registros de auditoria.');
  }
}
