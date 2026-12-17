import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadUserInput } from './cad-user-schema';
import { cadUsersClient } from './cad-users-database';
export async function createAuthorizedCadUser(data: CadUserInput, caller: SupabaseClient<Database>) {
  const cadCaller = cadUsersClient(caller);
  const { data: isAdmin, error } = await cadCaller.rpc('fn_is_admin');
  if (error || !isAdmin) throw new Error('Somente Administrador pode criar usuários.');
  const { data: organization } = await cadCaller.rpc('fn_current_org');
  if (!organization) throw new Error('Organização inválida.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const cadAdmin = cadUsersClient(supabaseAdmin);
  const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true, user_metadata: { full_name: data.full_name } });
  if (creationError || !created.user) throw new Error('Não foi possível criar o usuário. Confira o e-mail.');
  const id = created.user.id;
  try {
   const { error: profileError } = await cadAdmin.from('profiles').update({ full_name: data.full_name, organization_id: organization, active: true, phone: data.phone ?? null }).eq('id', id);
   if (profileError) throw profileError;
   const { error: removalError } = await cadAdmin.from('user_roles').delete().eq('user_id', id);
   if (removalError) throw removalError;
   const { error: roleError } = await cadAdmin.from('user_roles').insert({ user_id: id, role: data.role });
   if (roleError) throw roleError;
  } catch { await supabaseAdmin.auth.admin.deleteUser(id); throw new Error('Não foi possível liberar o acesso. Tente novamente.'); }
  return { ok: true, id };
}
