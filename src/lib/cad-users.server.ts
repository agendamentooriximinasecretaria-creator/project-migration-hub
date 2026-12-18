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
  const cadAdmin = cadUsersClient(supabaseAdmin);
  const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({
    email: data.email, password: data.password, email_confirm: true,
    user_metadata: { full_name: data.full_name },
  });
  if (creationError || !created.user) throw new Error('Não foi possível criar o usuário. Confira o e-mail informado.');

  const id = created.user.id;
  try {
    const { error: profileError } = await cadAdmin.from('profiles').upsert({
      id, full_name: data.full_name, email: created.user.email ?? data.email,
      organization_id: organizationId, active: false, phone: data.phone ?? null,
    }, { onConflict: 'id' }).select('id').single();
    if (profileError) throw profileError;

    const { error: removalError } = await cadAdmin.from('user_roles').delete().eq('user_id', id);
    if (removalError) throw removalError;
    const { error: roleError } = await cadAdmin.from('user_roles').insert({ user_id: id, role: data.role });
    if (roleError) throw roleError;
    const { error: activateError } = await cadAdmin
      .from('profiles')
      .update({ active: true })
      .eq('id', id);
    if (activateError) throw activateError;
  } catch {
    await supabaseAdmin.auth.admin.deleteUser(id);
    throw new Error('Não foi possível liberar o acesso na organização. Nenhum usuário parcial foi mantido.');
  }
  return { ok: true, id };
}
