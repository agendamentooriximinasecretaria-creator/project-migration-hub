import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadUserInput } from './cad-user-schema';
import { cadUsersClient } from './cad-users-database';

function mensagemErro(erro: unknown): string {
  if (erro instanceof Error) return erro.message;
  if (typeof erro === 'object' && erro !== null && 'message' in erro) return String(erro.message);
  return 'Erro desconhecido.';
}

export async function createAuthorizedCadUser(data: CadUserInput, caller: SupabaseClient<Database>) {
  const cadCaller = cadUsersClient(caller);
  const { data: isAdmin, error: roleCheckError } = await cadCaller.rpc('fn_is_admin');
  if (roleCheckError || !isAdmin) throw new Error('Somente o administrador da organização pode criar usuários.');

  const { data: organizationId, error: organizationError } = await cadCaller.rpc('fn_current_org');
  if (organizationError || !organizationId) throw new Error('Não foi possível identificar a organização da sessão.');

  // Early check prevents unnecessary Auth users. The database also enforces the
  // cap transactionally during provisioning to close concurrent-request races.
  const [{ count, error: countError }, { data: organization, error: planError }] = await Promise.all([
    cadCaller.from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('active', true),
    cadCaller.from('organizations')
      .select('max_users, plan_name')
      .eq('id', organizationId)
      .single(),
  ]);

  if (countError) throw new Error('Não foi possível conferir o consumo de licenças desta prefeitura.');
  if (planError || !organization) throw new Error('Não foi possível carregar o limite contratado para esta prefeitura.');

  const usuariosAtivos = count ?? 0;
  if (usuariosAtivos >= organization.max_users) {
    throw new Error(
      `Limite do plano atingido: este município contratou ${organization.max_users} usuários no plano "${organization.plan_name}" e já possui ${usuariosAtivos} ativos. Entre em contato com a administração da plataforma para expandir seu plano.`,
    );
  }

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
      p_phone: data.phone ?? '',
      p_role: data.role,
      p_organization_id: organizationId,
    });
    if (provisionError) throw provisionError;
  } catch (erroProvisionamento) {
    const { error: exclusaoError } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (exclusaoError) {
      throw new Error('O banco recusou o provisionamento e não foi possível confirmar a remoção da conta Auth parcial. Confira a conta antes de tentar novamente.');
    }

    const detalhe = mensagemErro(erroProvisionamento);
    if (detalhe.toLowerCase().includes('limite do plano atingido')) {
      throw new Error(detalhe);
    }
    throw new Error('Não foi possível liberar o acesso na organização. Nenhum usuário parcial foi mantido.');
  }
  return { ok: true, id };
}
