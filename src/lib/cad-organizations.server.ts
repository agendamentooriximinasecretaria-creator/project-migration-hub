import { createHmac, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CadMasterPixSettingsInput, CadOrganizationAdminInput, CadOrganizationAdminUpdateInput, CadOrganizationInput, CadOrganizationUpdateInput } from './cad-organization-schema';
import { cadUsersClient } from './cad-users-database';
import { calcularChecklistImplantacao } from '@/cad/lib/organization-onboarding';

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

export async function listAuthorizedCadOrganizations(caller:SupabaseClient<Database>){
 await exigirSuperAdmin(caller);
 const{supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const db=supabaseAdmin as unknown as SupabaseClient<any>;
 const{data,error}=await db.from('organizations')
  .select('id,slug,name,acronym,city,state,status,is_template,organization_type,plan_id,plan_name,monthly_fee,billing_cycle,due_day,max_users,contract_notes,prefeitura_cnpj,logo_url,module_igd_pbf,module_field_gps,module_cecad_import,modules_configured_at,onboarding_notes,onboarding_completed_at,created_at')
  .order('created_at',{ascending:false});
 if(error)throw new Error('Não foi possível listar as organizações. Verifique se a etapa de schema SaaS foi aplicada.');
 type MasterOrganizationRecord = Pick<
  Database['public']['Tables']['organizations']['Row'],
  | 'id' | 'slug' | 'name' | 'acronym' | 'city' | 'state' | 'status' | 'is_template'
  | 'organization_type' | 'plan_id' | 'plan_name' | 'monthly_fee' | 'billing_cycle'
  | 'due_day' | 'max_users' | 'contract_notes' | 'prefeitura_cnpj' | 'logo_url'
  | 'module_igd_pbf' | 'module_field_gps' | 'module_cecad_import'
  | 'modules_configured_at' | 'onboarding_notes' | 'onboarding_completed_at' | 'created_at'
 >;
 const orgs=(data??[]) as MasterOrganizationRecord[];
 const ids=orgs.map(o=>String(o.id)); if(!ids.length)return [];
 const[roles,neighborhoods,years]=await Promise.all([
  db.from('user_roles').select('user_id').eq('role','admin'),
  db.from('lookup_options').select('organization_id').in('organization_id',ids).eq('category','neighborhood').eq('active',true),
  db.from('reference_years').select('organization_id').in('organization_id',ids).eq('active',true),
 ]);
 if(roles.error||neighborhoods.error||years.error)throw new Error('Não foi possível calcular o checklist de implantação.');
 const adminIds=(roles.data??[]).map((r:{user_id:string})=>r.user_id);
 const profiles=adminIds.length?await db.from('profiles').select('id,organization_id').in('id',adminIds).eq('active',true):{data:[],error:null};
 if(profiles.error)throw new Error('Não foi possível consultar os administradores municipais ativos.');
 const activeIds=new Set((profiles.data??[]).map((p:{id:string})=>p.id));
 const profileOrg=new Map((profiles.data??[]).map((p:{id:string;organization_id:string|null})=>[p.id,p.organization_id]));
 const adminCounts=new Map<string,number>();
 for(const role of roles.data??[]){if(!activeIds.has(role.user_id))continue;const org=profileOrg.get(role.user_id);if(org)adminCounts.set(org,(adminCounts.get(org)??0)+1);}
 const count=(rows:Array<{organization_id:string}>)=>{const m=new Map<string,number>();for(const r of rows)m.set(r.organization_id,(m.get(r.organization_id)??0)+1);return m;};
 const neighborhoodCounts=count(neighborhoods.data??[]),yearCounts=count(years.data??[]);
 return orgs.map(o=>({...o,onboarding:calcularChecklistImplantacao({
  hasCnpj:Boolean(o.prefeitura_cnpj),hasActiveAdmin:(adminCounts.get(String(o.id))??0)>0,
  neighborhoodCount:neighborhoodCounts.get(String(o.id))??0,referenceYearCount:yearCounts.get(String(o.id))??0,
  modulesConfigured:Boolean(o.modules_configured_at),completedAt:o.onboarding_completed_at??null,
 })}));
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
  const actorResult = await caller.auth.getUser();
  const actorId = actorResult.data.user?.id;
  if (actorResult.error || !actorId) throw new Error('A sessão do Super Administrador expirou. Entre novamente antes de criar a organização.');

  const { supabaseAdmin } = await obterAdminRuntime();
  const adminDb = supabaseAdmin as unknown as SupabaseClient<any>;
  const secret = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim()
    || process.env['SUPABASE_SECRET_KEY']?.trim();
  if (!secret) throw new Error('Configuração incompleta: SUPABASE_SERVICE_ROLE_KEY ausente nos Secrets privados do servidor.');

  const canonicalPayload = {
    name: data.name, slug: data.slug, acronym: data.acronym ?? null, city: data.city ?? null, state: data.state,
    organization_type: data.organization_type, plan_id: data.plan_id, plan_name: data.plan_name,
    monthly_fee: data.monthly_fee, billing_cycle: data.billing_cycle, due_day: data.due_day,
    max_users: data.max_users, contract_notes: data.contract_notes ?? null, prefeitura_cnpj: data.prefeitura_cnpj ?? null,
    logo_url: data.logo_url ?? null,
    seed_default_neighborhoods: data.seed_default_neighborhoods !== false,
    admin_full_name: data.admin_full_name, admin_email: data.admin_email.toLowerCase(), admin_password: data.admin_password,
  };
  const requestHash = createHmac('sha256', secret).update(JSON.stringify(canonicalPayload)).digest('hex');
  const reservations = () => adminDb.from('master_organization_requests');

  const loadOrganization = async (organizationId: string, adminUserId: string) => {
    if (data.logo_url !== undefined) {
      const { error: logoError } = await adminDb.from('organizations')
        .update({ logo_url: data.logo_url ?? null }).eq('id', organizationId);
      if (logoError) throw new Error('A prefeitura foi criada, mas não foi possível salvar o brasão oficial.');
    }
    const { data: organization, error } = await adminDb.from('organizations')
      .select('id, name, slug, status, logo_url').eq('id', organizationId).single();
    if (error || !organization) {
      throw new Error('A solicitação já foi concluída, mas não foi possível carregar a prefeitura. Não repita o cadastro; consulte o Master.');
    }
    return { ok: true, organization, admin: { id: adminUserId, email: data.admin_email, role: 'admin' as const } };
  };

  let reservation: {
    actor_id: string; idempotency_key: string; request_hash: string; auth_user_id: string;
    state: 'pending_auth' | 'completed' | 'cancelled'; organization_id: string | null;
  };
  const { data: existing, error: lookupError } = await reservations()
    .select('actor_id, idempotency_key, request_hash, auth_user_id, state, organization_id')
    .eq('actor_id', actorId).eq('idempotency_key', data.idempotency_key).maybeSingle();
  if (lookupError) throw new Error('Não foi possível consultar a reserva idempotente do cadastro Master.');

  if (existing) {
    if (existing.request_hash !== requestHash) {
      throw new Error('Esta chave de idempotência já foi usada com dados diferentes. Atualize o formulário e tente novamente.');
    }
    reservation = existing;
    if (reservation.state === 'completed') {
      if (!reservation.organization_id) throw new Error('Reserva concluída sem organização vinculada. Procure o suporte antes de repetir.');
      return loadOrganization(reservation.organization_id, reservation.auth_user_id);
    }
    if (reservation.state === 'cancelled') {
      await removerAuthUserSeExistir(supabaseAdmin, reservation.auth_user_id);
      const { data: reopened, error: reopenError } = await reservations()
        .update({ auth_user_id: randomUUID(), state: 'pending_auth', updated_at: new Date().toISOString() })
        .eq('actor_id', actorId).eq('idempotency_key', data.idempotency_key).eq('state', 'cancelled')
        .select('actor_id, idempotency_key, request_hash, auth_user_id, state, organization_id').single();
      if (reopenError || !reopened) throw new Error('Não foi possível reabrir a solicitação cancelada. Gere uma nova chave e tente novamente.');
      reservation = reopened;
    }
  } else {
    const { data: inserted, error: insertError } = await reservations()
      .insert({
        actor_id: actorId, idempotency_key: data.idempotency_key, request_hash: requestHash,
        auth_user_id: randomUUID(), state: 'pending_auth',
      })
      .select('actor_id, idempotency_key, request_hash, auth_user_id, state, organization_id').single();
    if (insertError || !inserted) {
      if (insertError?.code !== '23505') throw new Error('Não foi possível reservar a chave de idempotência do cadastro Master.');
      const { data: concurrent, error: concurrentError } = await reservations()
        .select('actor_id, idempotency_key, request_hash, auth_user_id, state, organization_id')
        .eq('actor_id', actorId).eq('idempotency_key', data.idempotency_key).maybeSingle();
      if (concurrentError || !concurrent || concurrent.request_hash !== requestHash) {
        throw new Error('Já existe uma solicitação concorrente com esta chave. Recarregue o painel e confira as organizações antes de repetir.');
      }
      reservation = concurrent;
      if (reservation.state === 'completed' && reservation.organization_id) return loadOrganization(reservation.organization_id, reservation.auth_user_id);
      if (reservation.state !== 'pending_auth') throw new Error('A solicitação concorrente foi encerrada. Gere uma nova chave.');
    } else {
      reservation = inserted;
    }
  }

  const authUserId = reservation.auth_user_id;
  const cadCaller = cadUsersClient(caller);
  try {
    const { data: existingAuth, error: authLookupError } = await supabaseAdmin.auth.admin.getUserById(authUserId);
    let authUser = existingAuth.user;
    if (authLookupError) {
      const message = textoErro(authLookupError).toLowerCase();
      const notFound = message.includes('not found') || message.includes('user_not_found')
        || ('status' in authLookupError && Number((authLookupError as { status?: unknown }).status) === 404);
      if (!notFound) throw authLookupError;
    }
    if (!authUser) {
      const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
        id: authUserId, email: data.admin_email, password: data.admin_password,
        email_confirm: true, user_metadata: { full_name: data.admin_full_name },
      });
      if (createError || !created.user) throw createError ?? new Error('Administrador não criado no Auth.');
      authUser = created.user;
    } else if (authUser.email?.toLowerCase() !== data.admin_email.toLowerCase()) {
      throw new Error('O usuário Auth reservado para esta chave pertence a outro e-mail.');
    }

    const { data: organizationId, error: bundleError } = await cadCaller.rpc('fn_create_organization_bundle', {
      p_org_payload: {
        name: data.name, slug: data.slug, acronym: data.acronym?.trim() || null, city: data.city?.trim() || null,
        state: data.state, organization_type: data.organization_type, plan_id: data.plan_id, plan_name: data.plan_name,
        monthly_fee: data.monthly_fee, billing_cycle: data.billing_cycle, due_day: data.due_day, max_users: data.max_users,
        contract_notes: data.contract_notes?.trim() || null, prefeitura_cnpj: data.prefeitura_cnpj ?? null,
        seed_default_neighborhoods: data.seed_default_neighborhoods !== false,
      },
      p_admin_payload: {
        user_id: authUserId, full_name: data.admin_full_name, email: authUser.email ?? data.admin_email,
        phone: '', request_hash: requestHash,
      },
      p_idempotency_key: data.idempotency_key,
    });
    if (bundleError || typeof organizationId !== 'string' || !organizationId) {
      throw bundleError ?? new Error('O banco não retornou o identificador da prefeitura criada.');
    }
    return loadOrganization(organizationId, authUserId);
  } catch (error) {
    const { data: resolution, error: resolutionError } = await cadCaller.rpc('fn_cancel_master_organization_request', {
      p_idempotency_key: data.idempotency_key,
    });
    if (resolutionError || !resolution || typeof resolution !== 'object') {
      throw new Error(explicarFalhaCadastro(error) + ' O resultado ainda não pôde ser confirmado; repita usando a mesma chave para recuperar a solicitação sem duplicar a prefeitura.');
    }
    const resolutionRecord = resolution as unknown as { status?: string; organization_id?: string };
    if (resolutionRecord.status === 'completed' && typeof resolutionRecord.organization_id === 'string') {
      return loadOrganization(resolutionRecord.organization_id, authUserId);
    }
    if (resolutionRecord.status !== 'cancelled') {
      throw new Error(explicarFalhaCadastro(error) + ' A reserva não foi confirmada como cancelada. Não tente outra chave antes de revisar o cadastro.');
    }
    try {
      await removerAuthUserSeExistir(supabaseAdmin, authUserId);
    } catch (cleanupError) {
      console.error('[CADvisita] Não foi possível remover usuário Auth da tentativa revertida.', {
        userId: authUserId, reason: textoErro(cleanupError).slice(0, 200),
      });
      throw new Error(explicarFalhaCadastro(error) + ' O banco confirmou rollback, mas o usuário Auth reservado não pôde ser removido. Revise a conta técnica antes de tentar novamente.');
    }
    throw new Error(explicarFalhaCadastro(error));
  }
}

async function removerAuthUserSeExistir(
  supabaseAdmin: typeof import('@/integrations/supabase/client.server').supabaseAdmin,
  userId: string,
): Promise<void> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) {
    const message = textoErro(error).toLowerCase();
    const notFound = message.includes('not found') || message.includes('user_not_found')
      || ('status' in error && Number((error as { status?: unknown }).status) === 404);
    if (notFound) return;
    throw error;
  }
  if (!data.user) return;
  const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (deleteError) throw deleteError;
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


/** Lista somente os perfis com papel admin vinculados à organização solicitada. */
export async function listAuthorizedCadOrganizationAdmins(
  organizationId: string,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const { cadAdmin } = await obterAdminRuntime();

  const { data: adminRoles, error: rolesError } = await cadAdmin
    .from('user_roles')
    .select('user_id')
    .eq('role', 'admin');

  if (rolesError) throw new Error('Não foi possível verificar os papéis de administrador.');
  const adminUserIds = [...new Set((adminRoles ?? []).map((role) => role.user_id))];
  if (!adminUserIds.length) return [];

  const { data: profiles, error: profilesError } = await cadAdmin
    .from('profiles')
    .select('id, full_name, email, phone, active, created_at')
    .eq('organization_id', organizationId)
    .in('id', adminUserIds)
    .order('created_at', { ascending: false });

  if (profilesError) throw new Error('Não foi possível carregar os administradores desta organização.');
  return profiles ?? [];
}

/** Atualiza exclusivamente um administrador que pertence à organização informada. */
export async function updateAuthorizedCadOrganizationAdmin(
  input: CadOrganizationAdminUpdateInput,
  caller: SupabaseClient<Database>,
) {
  await exigirSuperAdmin(caller);
  const { supabaseAdmin, cadAdmin } = await obterAdminRuntime();

  const { data: profile, error: profileError } = await cadAdmin
    .from('profiles')
    .select('id, organization_id, email, full_name')
    .eq('id', input.admin_id)
    .eq('organization_id', input.organization_id)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error('Administrador não encontrado nesta organização.');
  }

  const { data: adminRole, error: roleError } = await cadAdmin
    .from('user_roles')
    .select('id')
    .eq('user_id', input.admin_id)
    .eq('role', 'admin')
    .maybeSingle();

  if (roleError || !adminRole) {
    throw new Error('O usuário informado não possui o papel de administrador municipal.');
  }

  const profileUpdates: { full_name?: string; email?: string; phone?: string | null } = {};
  if (input.full_name !== undefined) profileUpdates.full_name = input.full_name.trim();
  if (input.phone !== undefined) profileUpdates.phone = input.phone?.trim() || null;
  if (
    input.email !== undefined
    && input.email.trim().toLowerCase() !== profile.email.toLowerCase()
  ) {
    profileUpdates.email = input.email.trim().toLowerCase();
  }

  const emailToUpdate = profileUpdates.email;
  const emailChanged = emailToUpdate !== undefined;
  const updates = {
    ...profileUpdates,
    ...(input.active !== undefined ? { active: input.active } : {}),
  };

  if (Object.keys(updates).length > 0) {
    if (emailToUpdate !== undefined) {
      const { error: authEmailError } = await supabaseAdmin.auth.admin.updateUserById(input.admin_id, {
        email: emailToUpdate,
        email_confirm: true,
      });
      if (authEmailError) {
        throw new Error(`Não foi possível atualizar o e-mail de acesso do administrador: ${authEmailError.message}`);
      }
    }

    const { data: updatedProfile, error: profileUpdateError } = await cadAdmin
      .from('profiles')
      .update(updates)
      .eq('id', input.admin_id)
      .eq('organization_id', input.organization_id)
      .select('id')
      .maybeSingle();

    if (profileUpdateError || !updatedProfile) {
      if (emailChanged) {
        const { error: rollbackError } = await supabaseAdmin.auth.admin.updateUserById(input.admin_id, {
          email: profile.email,
          email_confirm: true,
        });
        if (rollbackError) {
          throw new Error(
            'Não foi possível atualizar o perfil do administrador e a restauração do e-mail de acesso também falhou. '
            + 'Verifique o cadastro no Supabase antes de tentar novamente.',
          );
        }
      }

      const detail = profileUpdateError?.message;
      throw new Error(
        detail
          ? `Não foi possível atualizar o perfil do administrador: ${detail}`
          : 'Não foi possível atualizar o perfil do administrador.',
      );
    }
  }

  if (input.new_password !== undefined) {
    const password = input.new_password.trim();
    if (password.length < 12 || password.length > 128) {
      throw new Error('A nova senha deve ter entre 12 e 128 caracteres.');
    }
    const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(input.admin_id, {
      password,
    });
    if (passwordError) throw new Error('Não foi possível redefinir a senha do administrador.');
  }

  return { success: true, id: input.admin_id };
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

export async function updateAuthorizedCadOrganizationModules(
 input:{organization_id:string;module_igd_pbf:boolean;module_field_gps:boolean;module_cecad_import:boolean},
 caller:SupabaseClient<Database>,
){
 await exigirSuperAdmin(caller);
 const{data,error}=await cadUsersClient(caller).rpc('fn_master_update_organization_modules',{
  p_id:input.organization_id,p_module_igd_pbf:input.module_igd_pbf,p_module_field_gps:input.module_field_gps,p_module_cecad_import:input.module_cecad_import,
 });
 if(error||data!==input.organization_id)throw new Error(error?.message??'Não foi possível atualizar os módulos contratados.');
 return{id:data};
}

export async function updateAuthorizedCadOrganizationOnboarding(
 input:{organization_id:string;notes:string;complete:boolean},
 caller:SupabaseClient<Database>,
){
 await exigirSuperAdmin(caller);
 const{data,error}=await cadUsersClient(caller).rpc('fn_master_update_organization_onboarding',{
  // PostgreSQL text aceita NULL; o tipo gerado do RPC não representa essa possibilidade.
  p_id:input.organization_id,p_notes:(input.notes.trim()||null) as unknown as string,p_complete:input.complete,
 });
 if(error||data!==input.organization_id)throw new Error(error?.message??'Não foi possível atualizar o checklist de implantação.');
 return{id:data,complete:input.complete};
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
  if (input.logo_url !== undefined) {
    const { error: logoError } = await supabaseAdmin.from('organizations')
      .update({ logo_url: input.logo_url ?? null }).eq('id', input.id);
    if (logoError) throw new Error('Os dados foram atualizados, mas não foi possível salvar o brasão oficial.');
  }
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('id, slug, name, acronym, city, state, status, is_template, organization_type, plan_id, plan_name, monthly_fee, billing_cycle, due_day, max_users, contract_notes, logo_url, created_at')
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
