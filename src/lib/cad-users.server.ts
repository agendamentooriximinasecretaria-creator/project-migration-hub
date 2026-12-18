import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadUserInput } from './cad-user-schema';
import { cadUsersClient } from './cad-users-database';

export async function createAuthorizedCadUser(data: CadUserInput, caller: SupabaseClient<Database>) {
  const cadCaller = cadUsersClient(caller);
  const { data: isAdmin, error: roleCheckError } = await cadCaller.rpc('fn_is_admin');
  if (roleCheckError || !isAdmin) throw new Error('Somente o administrador da organização pode criar usuários.');

  const { data: organizationId, error: organizationError } = await cadCaller.rpc('fn_current_org');
  if (organizationError || !organizationId) throw new Error('Não foi possível identificar a organização da sessão.');

  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({
    email: data.email, password: data.password, email_confirm: true,
    user_metadata: { full_name: data.full_name },
  });
  if (creationError || !created.user) throw new Error('Não foi possível criar o usuário. Confira o e-mail informado.');

  const id = created.user.id;
  try {
    const { error: provisionError } = await cadCaller.rpc('fn_provision_cad_user', {
      p_user_id: id,
      p_full_name: data.full_name,
      p_email: created.user.email ?? data.email,
      p_phone: data.phone ?? null,
      p_role: data.role,
      p_organization_id: organizationId,
    });
    if (provisionError) throw provisionError;
  } catch {
    await supabaseAdmin.auth.admin.deleteUser(id);
    throw new Error('Não foi possível liberar o acesso na organização. Nenhum usuário parcial foi mantido.');
  }
  return { ok: true, id };
}
