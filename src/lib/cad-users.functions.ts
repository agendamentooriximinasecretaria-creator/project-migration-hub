import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const createCadUser = createServerFn({ method: 'POST' })
 .middleware([requireSupabaseAuth])
 .inputValidator(z.object({ full_name: z.string().min(1), email: z.email(), password: z.string().min(6), role: z.enum(['admin','coordenador','recepcao','entrevistador','consulta','auditor']), phone: z.string().optional() }))
 .handler(async ({ data, context }) => {
  const { data: isAdmin, error } = await context.supabase.rpc('fn_is_admin');
  if (error || !isAdmin) throw new Error('Somente Administrador pode criar usuários.');
  const { data: organization } = await context.supabase.rpc('fn_current_org');
  if (!organization) throw new Error('Organização inválida.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: created, error: creationError } = await supabaseAdmin.auth.admin.createUser({ email: data.email, password: data.password, email_confirm: true, user_metadata: { full_name: data.full_name } });
  if (creationError || !created.user) throw new Error('Não foi possível criar o usuário. Confira o e-mail.');
  const id = created.user.id;
  try {
   const { error: profileError } = await supabaseAdmin.from('profiles').update({ full_name: data.full_name, organization_id: organization, active: true, phone: data.phone ?? null }).eq('id', id);
   if (profileError) throw profileError;
   const { error: removalError } = await supabaseAdmin.from('user_roles').delete().eq('user_id', id);
   if (removalError) throw removalError;
   const { error: roleError } = await supabaseAdmin.from('user_roles').insert({ user_id: id, role: data.role });
   if (roleError) throw roleError;
  } catch { await supabaseAdmin.auth.admin.deleteUser(id); throw new Error('Não foi possível liberar o acesso. Tente novamente.'); }
  return { ok: true, id };
 });
