import { createCadUser } from '@/lib/cad-users.functions';
import { exigirSupabase, modoDemo } from '@/cad/lib/supabase';
import { caseFormSchema } from '@/cad/lib/schemas';
import { executarEtapasComRollback, type EtapaAtualizacao } from '@/cad/features/case-update-transaction';
import * as demo from '@/cad/demo/localDb';
import type {
  Appointment,
  AuditLog,
  CaseEvent,
  CaseFilters,
  CaseFormValues,
  Citizen,
  CitizenAddress,
  CitizenFormValues,
  DashboardFilters,
  DashboardMetrics,
  DuplicateMatch,
  ImportBatch,
  ImportPreviewRow,
  LookupOption,
  Notification,
  Organization,
  Paginated,
  Profile,
  ReferenceYear,
  ServiceCase,
  TeamMember,
  TeamOperationalMetric,
  UserWithRole,
  Visit,
  VisitResult,
  VisitStatus,
  AppRole,
} from '@/cad/lib/types';
import { somenteDigitos } from '@/cad/lib/utils';
import { novoIdempotencyKey } from '@/cad/lib/idempotency';
import { cadFormDraftClient, type CadFormDraftType } from '@/cad/lib/form-drafts';
import { getCitizenAddressChange, normalizeCitizenAddress, shouldArchiveCitizenAddress } from '@/cad/lib/citizen-address';
import { uppercaseCitizenText } from '@/cad/lib/citizen-text';
import { addCadUnicoMonths } from '@/cad/lib/cadunico-validity';
import { distributeCadUnicoValidity, type CadUnicoStatusFilter } from '@/cad/features/goals/goals-utils';
import { isSafeOrganizationLogoUrl } from '@/cad/lib/organization-logo';
import { extrairPessoasEquipeLegada, normalizarChaveEquipeLegada, tituloCargoEquipeLegada, type PapelEquipeLegada } from '@/cad/features/import/equipeLegada';
import { cpfValido } from '@/cad/features/import/validacaoImportacao';

const JOIN_CASE =
  '*, citizen:citizens(id, full_name, cpf, nis, birth_date, phone, mobile, notes, active, cadunico_last_updated_at, created_at, updated_at), assigned_member:team_members!service_cases_assigned_to_fkey(id, full_name), reception_member:team_members!service_cases_reception_id_fkey(id, full_name), reference_year:reference_years(id, year)';

async function orgId(): Promise<string> {
  const sb = exigirSupabase();
  const { data: organizationId, error } = await sb.rpc('fn_current_org');
  if (error || !organizationId) throw new Error('Perfil sem organização ativa ou sessão sem permissão operacional.');
  return organizationId;
}

type OperadorAtual =
  | { tipo: 'gestao' | 'recepcao' }
  | { tipo: 'entrevistador'; teamMemberId: string };

async function identificarOperadorAtual(organizationId: string): Promise<OperadorAtual> {
  const sb = exigirSupabase();
  const { data: podeGerenciar, error: erroGestao } = await sb.rpc('fn_can_manage');
  if (erroGestao) throw new Error('Não foi possível validar sua permissão de gestão.');
  if (podeGerenciar === true) return { tipo: 'gestao' };

  const { data: sessao, error: erroSessao } = await sb.auth.getUser();
  if (erroSessao || !sessao.user) throw new Error('Sua sessão expirou. Entre novamente.');
  const { data: perfil, error: erroPerfil } = await sb.from('profiles')
    .select('user_roles(role)')
    .eq('id', sessao.user.id)
    .eq('organization_id', organizationId)
    .eq('active', true)
    .maybeSingle();
  if (erroPerfil) throw new Error('Não foi possível validar o perfil do usuário.');
  const papel = (perfil as unknown as { user_roles?: { role: AppRole }[] } | null)?.user_roles?.[0]?.role;

  if (papel === 'recepcao') return { tipo: 'recepcao' };
  if (papel === 'entrevistador') {
    const { data: membro, error: erroMembro } = await sb.from('team_members')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('profile_id', sessao.user.id)
      .eq('active', true)
      .maybeSingle();
    if (erroMembro) throw new Error('Não foi possível localizar seu vínculo na equipe.');
    if (!membro?.id) {
      throw new Error('Seu login ainda não está vinculado a um entrevistador da equipe. Peça à gestão para fazer o vínculo.');
    }
    return { tipo: 'entrevistador', teamMemberId: membro.id };
  }
  throw new Error('Seu perfil não possui permissão para esta operação.');
}

async function exigirAcessoAVisita(organizationId: string, interviewerId: string | null): Promise<OperadorAtual> {
  const operador = await identificarOperadorAtual(organizationId);
  if (operador.tipo === 'gestao') return operador;
  if (operador.tipo === 'entrevistador' && interviewerId && operador.teamMemberId === interviewerId) return operador;
  throw new Error('Esta visita não está atribuída ao seu usuário. Somente a gestão ou o entrevistador responsável pode alterá-la.');
}

async function escopoEntrevistadorDaSessao(organizationId: string): Promise<{ ehEntrevistador: boolean; teamMemberId: string | null }> {
  const sb = exigirSupabase();
  const { data: sessao, error: erroSessao } = await sb.auth.getUser();
  if (erroSessao || !sessao.user) throw new Error('Sua sessão expirou. Entre novamente.');
  const { data: perfil, error: erroPerfil } = await sb.from('profiles')
    .select('user_roles(role)')
    .eq('id', sessao.user.id)
    .eq('organization_id', organizationId)
    .eq('active', true)
    .maybeSingle();
  if (erroPerfil) throw new Error('Não foi possível validar seu perfil para consultar as visitas.');
  const papel = (perfil as unknown as { user_roles?: { role: AppRole }[] } | null)?.user_roles?.[0]?.role;
  if (papel !== 'entrevistador') return { ehEntrevistador: false, teamMemberId: null };

  const { data: membro, error: erroMembro } = await sb.from('team_members')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('profile_id', sessao.user.id)
    .eq('active', true)
    .maybeSingle();
  if (erroMembro) throw new Error('Não foi possível localizar seu vínculo na equipe.');
  return { ehEntrevistador: true, teamMemberId: membro?.id ?? null };
}

export async function listNeighborhoods(): Promise<string[]> {
  if (modoDemo) return demo.demoListNeighborhoods();
  const organizationId = await orgId();
  const sb = exigirSupabase();
  const [{ data: enderecos, error: erroEnderecos }, { data: catalogo, error: erroCatalogo }] = await Promise.all([
    sb.from('citizen_addresses')
      .select('neighborhood, citizen:citizens!inner(organization_id)')
      .eq('citizen.organization_id', organizationId)
      .eq('is_current', true).is('deleted_at', null).not('neighborhood', 'is', null),
    sb.from('lookup_options')
      .select('label, active')
      .eq('organization_id', organizationId)
      .eq('category', 'neighborhood'),
  ]);
  if (erroEnderecos) throw new Error(erroEnderecos.message);
  if (erroCatalogo) throw new Error(erroCatalogo.message);

  const bairrosEncontrados = (enderecos ?? []).map((item) =>
    (item as unknown as { neighborhood: string | null }).neighborhood?.trim().toUpperCase()
  ).filter((item): item is string => Boolean(item));
  const statusPorNome = new Map((catalogo ?? []).map((item) => [
    item.label.trim().toLocaleUpperCase('pt-BR'),
    item.active,
  ]));
  const bairrosCatalogadosAtivos = (catalogo ?? [])
    .filter((item) => item.active)
    .map((item) => item.label.trim().toUpperCase());
  const bairros = new Set([
    ...bairrosEncontrados.filter((nome) => statusPorNome.get(nome) !== false),
    ...bairrosCatalogadosAtivos,
  ].filter(Boolean));
  return Array.from(bairros).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

async function enderecosAtuaisPorCidadaos(
  idsCidadaos: string[],
  organizationId: string,
): Promise<Map<string, CitizenAddress>> {
  if (idsCidadaos.length === 0) return new Map();
  const sb = exigirSupabase();
  const enderecos = new Map<string, CitizenAddress>();
  const tamanhoLote = 200;

  for (let inicio = 0; inicio < idsCidadaos.length; inicio += tamanhoLote) {
    const lote = idsCidadaos.slice(inicio, inicio + tamanhoLote);
    const { data, error } = await sb.from('citizen_addresses')
      .select('*, tenant:citizens!inner(organization_id)')
      .in('citizen_id', lote)
      .eq('tenant.organization_id', organizationId)
      .eq('is_current', true).is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (error) return new Map();
    for (const endereco of data ?? []) {
      const cidadaoId = endereco.citizen_id as string;
      if (!enderecos.has(cidadaoId)) enderecos.set(cidadaoId, endereco as CitizenAddress);
    }
  }

  return enderecos;
}

async function anexarEnderecos(casos: ServiceCase[]): Promise<ServiceCase[]> {
  if (casos.length === 0) return casos;
  const organizationId = await orgId();
  const ids = Array.from(new Set(casos.map((caso) => caso.citizen_id)));
  const mapa = await enderecosAtuaisPorCidadaos(ids, organizationId);
  return casos.map((caso) => ({ ...caso, address: mapa.get(caso.citizen_id) ?? null }));
}

async function cidadaosPorBusca(termo: string): Promise<string[]> {
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const limpo = termo.replace(/[%,()*]/g, ' ').trim();
  if (!limpo) return [];
  const digitos = somenteDigitos(limpo);
  const condicoes = [`full_name.ilike.%${limpo}%`, `cpf.ilike.%${limpo}%`, `nis.ilike.%${limpo}%`];
  if (digitos.length >= 3) condicoes.push(`cpf.ilike.%${digitos}%`);
  const { data, error } = await sb.from('citizens').select('id')
    .eq('organization_id', organizationId)
    .is('deleted_at', null)
    .or(condicoes.join(','))
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => c.id as string);
}

async function cidadaosPorBairro(bairro: string): Promise<string[]> {
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const { data, error } = await sb.from('citizen_addresses')
    .select('citizen_id, citizen:citizens!inner(organization_id)')
    .eq('citizen.organization_id', organizationId)
    .eq('is_current', true).is('deleted_at', null).ilike('neighborhood', bairro).limit(1000);
  if (error) throw new Error(error.message);
  return Array.from(new Set((data ?? []).map((a) => a.citizen_id as string)));
}

/* ------------------------------------------------------------- dashboard --- */

export async function getDashboard(filters: DashboardFilters = {}): Promise<DashboardMetrics> {
  if (modoDemo) return demo.demoGetDashboard(filters);
  const sb = exigirSupabase();
  const payload: Record<string, string | number> = {};
  (Object.keys(filters) as (keyof DashboardFilters)[]).forEach((key) => {
    const valor = filters[key];
    if (valor !== undefined && valor !== null && valor !== 'todos') payload[key] = valor as string | number;
  });
  const { data, error } = await sb.rpc('fn_dashboard', { p_filters: payload });
  if (error) throw new Error(error.message);
  return data as DashboardMetrics;
}

/* ---------------------------------------------------------------- casos ---- */

export async function listCases(filters: CaseFilters = {}): Promise<Paginated<ServiceCase>> {
  if (modoDemo) return demo.demoListCases(filters);
  const sb = exigirSupabase();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = filters.page_size ?? 20;
  const inicio = (page - 1) * pageSize;

  let consulta = sb.from('service_cases').select(JOIN_CASE, { count: 'exact' });
  if (!filters.include_deleted) consulta = consulta.is('deleted_at', null);
  if (filters.case_type && filters.case_type !== 'todos') consulta = consulta.eq('case_type', filters.case_type);
  if (filters.visit_statuses?.length) {
    consulta = consulta.in('visit_status', filters.visit_statuses);
  } else if (filters.visit_status && filters.visit_status !== 'todos') {
    consulta = consulta.eq('visit_status', filters.visit_status);
  }
  if (filters.situation && filters.situation !== 'todos') consulta = consulta.eq('situation', filters.situation);
  if (filters.result && filters.result !== 'todos') consulta = consulta.eq('result', filters.result);
  if (filters.interviewer_id && filters.interviewer_id !== 'todos') consulta = consulta.eq('assigned_to', filters.interviewer_id);
  if (filters.year && filters.year !== 'todos') {
    consulta = consulta.gte('appointment_date', `${filters.year}-01-01`).lte('appointment_date', `${filters.year}-12-31`);
  }
  if (filters.month && filters.month !== 'todos') {
    const ano = filters.year && filters.year !== 'todos' ? filters.year : new Date().getFullYear();
    const mm = String(filters.month).padStart(2, '0');
    consulta = consulta.gte('appointment_date', `${ano}-${mm}-01`).lte('appointment_date', `${ano}-${mm}-31`);
  }
  if (filters.neighborhood && filters.neighborhood !== 'todos') {
    const ids = await cidadaosPorBairro(filters.neighborhood);
    consulta = ids.length > 0 ? consulta.in('citizen_id', ids) : consulta.eq('citizen_id', '00000000-0000-0000-0000-000000000000');
  }
  const gruposOr: string[] = [];
  if (filters.appointment_date_before) {
    // Mantém casos legados sem data e pendências vencidas; não oferece ao
    // agendamento os casos com data futura em relação ao dia selecionado.
    gruposOr.push(`or(appointment_date.lte.${filters.appointment_date_before},appointment_date.is.null)`);
  }
  if (filters.search && filters.search.trim()) {
    const termo = filters.search.replace(/[%,()*]/g, ' ').trim();
    const ids = await cidadaosPorBusca(termo);
    const ors = [`protocol.ilike.%${termo}%`, `observation.ilike.%${termo}%`];
    if (ids.length > 0) ors.push(`citizen_id.in.(${ids.join(',')})`);
    gruposOr.push(`or(${ors.join(',')})`);
  }
  if (gruposOr.length === 1) {
    const grupo = gruposOr.at(0);
    if (grupo) {
      consulta = consulta.or(grupo.startsWith('or(') ? grupo.slice(3, -1) : grupo);
    }
  } else if (gruposOr.length > 1) {
    // Uma única árvore lógica AND evita que a busca textual anule a faixa de data.
    consulta = consulta.or(`and(${gruposOr.join(',')})`);
  }

  const ordered = consulta
    .order('appointment_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });
  const collected: ServiceCase[] = [];
  let total = 0;
  while (collected.length < pageSize) {
    const offset = inicio + collected.length;
    const { data, error, count } = await ordered.range(offset, inicio + pageSize - 1);
    if (error) throw new Error(error.message);
    total = count ?? 0;
    if (!data?.length) break;
    collected.push(...data as unknown as ServiceCase[]);
    if (inicio + collected.length >= total) break;
  }
  const casos = await anexarEnderecos(collected);
  return { items: casos, total, page, page_size: pageSize };
}

export async function getCase(id: string): Promise<ServiceCase> {
  if (modoDemo) return demo.demoGetCase(id);
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const { data, error } = await sb.from('service_cases').select(JOIN_CASE).eq('id', id).eq('organization_id', organizationId).is('deleted_at', null).single();
  if (error) throw new Error(error.message);
  const [caso] = await anexarEnderecos([data as unknown as ServiceCase]);
  if (!caso) throw new Error("Caso não encontrado.");
  return caso;
}

export async function getCaseEvents(id: string): Promise<CaseEvent[]> {
  if (modoDemo) return demo.demoGetCaseEvents(id);
  const sb = exigirSupabase();
  const { data, error } = await sb
    .from('case_events')
    .select('*')
    .eq('case_id', id)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as CaseEvent[];
}

async function salvarCidadaoEpidEndereco(
  sb: ReturnType<typeof exigirSupabase>,
  org: string,
  values: CaseFormValues | CitizenFormValues,
  existingId?: string,
): Promise<string> {
  const cpf = values.cpf ? somenteDigitos(values.cpf) : '';
  const cpfFinal = cpf.length === 11 ? cpf : null;
  let citizenId: string | null = existingId ?? ('citizen_id' in values ? values.citizen_id ?? null : null);
  if (cpfFinal && !citizenId) {
    const { data, error } = await sb.from('citizens')
      .select('id, deleted_at')
      .eq('organization_id', org)
      .eq('cpf', cpfFinal)
      .maybeSingle();
    if (error) throw new Error(`Não foi possível verificar o CPF na organização ativa: ${error.message}`);
    if (data?.deleted_at) throw new Error('Já existe um cidadão com este CPF na lixeira. Restaure o cadastro antes de registrar um novo atendimento.');
    citizenId = (data?.id as string) ?? null;
  }
  if (!citizenId) {
    const { data, error } = await sb
      .from('citizens')
      .insert({
        organization_id: org,
        full_name: uppercaseCitizenText(values.full_name.trim()),
        cpf: cpfFinal,
        nis: 'nis' in values ? uppercaseCitizenText(values.nis || '') || null : null,
        birth_date: values.birth_date || null,
        phone: uppercaseCitizenText(values.phone || '') || null,
        mobile: uppercaseCitizenText(values.mobile || '') || null,
        notes: 'notes' in values ? uppercaseCitizenText(values.notes || '') || null : null,
        social_benefits: 'social_benefits' in values ? values.social_benefits ?? [] : [],
        cadunico_last_updated_at: 'cadunico_last_updated_at' in values ? values.cadunico_last_updated_at || null : null,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    citizenId = data.id as string;
  } else {
    const { data: updatedCitizen, error: updateError } = await sb
      .from('citizens')
      .update({
        cpf: cpfFinal,
        full_name: uppercaseCitizenText(values.full_name.trim()),
        nis: 'nis' in values ? uppercaseCitizenText(values.nis || '') || null : null,
        birth_date: values.birth_date || null,
        phone: uppercaseCitizenText(values.phone || '') || null,
        mobile: uppercaseCitizenText(values.mobile || '') || null,
        ...('notes' in values ? { notes: uppercaseCitizenText(values.notes || '') || null } : {}),
        ...('social_benefits' in values ? { social_benefits: values.social_benefits ?? [] } : {}),
        ...('cadunico_last_updated_at' in values ? { cadunico_last_updated_at: values.cadunico_last_updated_at || null } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', citizenId)
      .eq('organization_id', org)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle();
    if (updateError) throw new Error(updateError.message);
    if (!updatedCitizen) throw new Error('O cidadão está excluído ou não pertence ao município ativo. Restaure-o antes de editar.');
  }

  const nova = normalizeCitizenAddress(values);
  const { data: enderecosAtuais, error: erroEnderecosAtuais } = await sb
    .from('citizen_addresses').select('id, neighborhood, street_type, street, number, complement, tenant:citizens!inner(organization_id)')
    .eq('citizen_id', citizenId).eq('tenant.organization_id', org).eq('is_current', true).is('deleted_at', null).order('created_at', { ascending: false });
  if (erroEnderecosAtuais) throw new Error(erroEnderecosAtuais.message);
  const atual = enderecosAtuais?.[0] ?? null;
  const alteracaoEndereco = getCitizenAddressChange(atual, nova);

  if (alteracaoEndereco === 'save') {
    const { data: organization, error: organizationError } = await sb
      .from('organizations')
      .select('city, state')
      .eq('id', org)
      .maybeSingle();
    if (organizationError || !organization) {
      throw new Error('Não foi possível identificar o município para salvar o endereço.');
    }

    const { data: novoEndereco, error: addressError } = await sb.from('citizen_addresses').insert({
      citizen_id: citizenId, ...nova, city: organization.city, state: organization.state, is_current: true,
    }).select('id').single();
    if (addressError) throw new Error(addressError.message);
    const idsAnteriores = (enderecosAtuais ?? []).map((endereco) => endereco.id as string);
    if (idsAnteriores.length > 0) {
      const { error: archiveError } = await sb.from('citizen_addresses').update({ is_current: false })
        .in('id', idsAnteriores).neq('id', novoEndereco.id);
      if (archiveError) throw new Error(archiveError.message);
    }
  } else if (shouldArchiveCitizenAddress(alteracaoEndereco, Boolean(existingId))) {
    // Limpa o endereço apenas na edição explícita do cidadão. O formulário de atendimento
    // também reutiliza esta rotina, mas campos vazios nele não devem apagar o endereço atual.
    const idsAtuais = (enderecosAtuais ?? []).map((endereco) => endereco.id as string);
    if (idsAtuais.length > 0) {
      const { error: archiveError } = await sb.from('citizen_addresses').update({ is_current: false }).in('id', idsAtuais);
      if (archiveError) throw new Error(archiveError.message);
    }
  }
  return citizenId;
}

export async function createCase(values: CaseFormValues, requestId = novoIdempotencyKey()): Promise<ServiceCase> {
  if (modoDemo) return demo.demoCreateCase(values);
  const sb = exigirSupabase();
  const org = await orgId();
  const citizenId = await salvarCidadaoEpidEndereco(sb, org, values);
  let anoRefId: string | null = values.reference_year_id || null;
  if (!anoRefId) {
    const ano = (values.appointment_date || new Date().toISOString()).slice(0, 4);
    const { data } = await sb.from('reference_years').select('id').eq('organization_id', org).eq('year', Number(ano)).maybeSingle();
    anoRefId = (data?.id as string) ?? null;
  }

  // Caso, agenda, visita e resultado ficam na mesma transação do banco.
  const { data: caseId, error } = await sb.rpc('fn_create_service_case_bundle', {
    p_request_id: requestId,
    p_case_type: values.case_type,
    p_citizen_id: citizenId,
    p_reference_year_id: anoRefId,
    p_appointment_date: values.appointment_date || null,
    p_appointment_time: values.appointment_time || null,
    p_situation: values.situation || null,
    p_visit_status: values.visit_status,
    p_observation: values.observation?.trim() || null,
    p_result: values.result || null,
    p_result_detail: values.result_detail?.trim() || null,
    p_assigned_to: values.assigned_to || null,
    p_reception_id: values.reception_id || null,
    p_origin: 'app',
  });
  if (error) throw new Error(error.message);
  if (typeof caseId !== 'string' || !caseId) {
    throw new Error('O banco não retornou o identificador do atendimento criado.');
  }
  return getCase(caseId);
}

export interface CaseUpdateIds {
  appointmentId?: string | undefined;
  visitId?: string | undefined;
  resultId?: string | undefined;
}

export async function updateCase(
  id: string,
  values: CaseFormValues,
  ids: CaseUpdateIds = {},
): Promise<ServiceCase> {
  if (modoDemo) return demo.demoUpdateCase(id, values);

  // Valida o formulário antes de executar qualquer gravação.
  const validacao = caseFormSchema.safeParse(values);
  if (!validacao.success) {
    throw new Error(validacao.error.issues[0]?.message ?? 'Revise os campos obrigatórios antes de salvar.');
  }

  const sb = exigirSupabase();
  const org = await orgId();
  const appointmentId = ids.appointmentId || novoIdempotencyKey();
  const visitId = ids.visitId || novoIdempotencyKey();
  const resultId = ids.resultId || novoIdempotencyKey();

  // Reutiliza a leitura canônica já escopada por organização e sem casos excluídos.
  const casoAnterior = await getCase(id);

  const { data: cidadaoBruto, error: erroCidadao } = await sb
    .from('citizens')
    .select('*')
    .eq('id', casoAnterior.citizen_id)
    .eq('organization_id', org)
    .is('deleted_at', null)
    .maybeSingle();
  if (erroCidadao) throw new Error(`Não foi possível carregar o cidadão vinculado: ${erroCidadao.message}`);
  if (!cidadaoBruto) throw new Error('O cidadão vinculado não pertence à organização ativa ou foi excluído.');
  const cidadaoAnterior = cidadaoBruto as Citizen;

  // citizen_addresses não possui organization_id: o vínculo é restringido pelo cidadão
  // previamente validado e pelo relacionamento tenant da consulta.
  const { data: enderecosBrutos, error: erroEnderecos } = await sb
    .from('citizen_addresses')
    .select('*, tenant:citizens!inner(organization_id)')
    .eq('citizen_id', cidadaoAnterior.id)
    .eq('tenant.organization_id', org);
  if (erroEnderecos) throw new Error(`Não foi possível preservar o endereço anterior: ${erroEnderecos.message}`);
  const enderecosAnteriores = (enderecosBrutos ?? []) as unknown as CitizenAddress[];

  const [{ data: agendamentosBrutos, error: erroAgendamentos }, { data: visitasBrutas, error: erroVisitas }] = await Promise.all([
    sb.from('appointments').select('*').eq('organization_id', org).eq('case_id', id).order('created_at', { ascending: false }),
    sb.from('visits').select('*').eq('organization_id', org).eq('case_id', id).order('created_at', { ascending: false }),
  ]);
  if (erroAgendamentos) throw new Error(`Não foi possível ler os agendamentos anteriores: ${erroAgendamentos.message}`);
  if (erroVisitas) throw new Error(`Não foi possível ler as visitas anteriores: ${erroVisitas.message}`);
  const agendamentosAnteriores = (agendamentosBrutos ?? []) as Appointment[];
  const visitasAnteriores = (visitasBrutas ?? []) as Visit[];
  const visitaAtual = visitasAnteriores[0] ?? null;

  let resultadosAnteriores: VisitResult[] = [];
  if (visitaAtual) {
    // visit_results não possui organization_id; o join limita a leitura à visita do tenant validado.
    const { data, error } = await sb
      .from('visit_results')
      .select('*, tenant:visits!inner(organization_id)')
      .eq('visit_id', visitaAtual.id)
      .eq('tenant.organization_id', org)
      .order('created_at', { ascending: false });
    if (error) throw new Error(`Não foi possível preservar o resultado anterior: ${error.message}`);
    resultadosAnteriores = (data ?? []) as unknown as VisitResult[];
  }

  const mudouAgenda =
    casoAnterior.appointment_date !== (values.appointment_date || null) ||
    (casoAnterior.appointment_time ?? null) !== (values.appointment_time || null) ||
    (casoAnterior.assigned_to ?? null) !== (values.assigned_to || null) ||
    agendamentosAnteriores.some((agendamento) => agendamento.id === appointmentId) ||
    visitasAnteriores.some((visita) => visita.id === visitId);

  const alteracaoCaso = {
    case_type: values.case_type,
    citizen_id: casoAnterior.citizen_id,
    reference_year_id: values.reference_year_id || casoAnterior.reference_year_id,
    appointment_date: values.appointment_date || null,
    appointment_time: values.appointment_time || null,
    situation: values.situation || null,
    visit_status: values.visit_status,
    observation: values.observation?.trim() || null,
    result: values.result || null,
    result_detail: values.result_detail?.trim() || null,
    assigned_to: values.assigned_to || null,
    reception_id: values.reception_id || null,
  };

  const etapas: EtapaAtualizacao[] = [
    {
      nome: 'cidadão e endereço',
      executar: async () => {
        const citizenId = await salvarCidadaoEpidEndereco(sb, org, values, casoAnterior.citizen_id);
        if (citizenId !== casoAnterior.citizen_id) {
          throw new Error('O vínculo do cidadão foi alterado inesperadamente; a edição foi interrompida.');
        }
      },
      reverter: async () => {
        const { error: erroRestaurarCidadao } = await sb
          .from('citizens')
          .update({
            full_name: cidadaoAnterior.full_name,
            cpf: cidadaoAnterior.cpf,
            nis: cidadaoAnterior.nis,
            birth_date: cidadaoAnterior.birth_date,
            phone: cidadaoAnterior.phone,
            mobile: cidadaoAnterior.mobile,
            notes: cidadaoAnterior.notes,
            social_benefits: cidadaoAnterior.social_benefits ?? [],
            cadunico_last_updated_at: cidadaoAnterior.cadunico_last_updated_at ?? null,
            updated_at: cidadaoAnterior.updated_at,
          })
          .eq('id', cidadaoAnterior.id)
          .eq('organization_id', org);
        if (erroRestaurarCidadao) throw erroRestaurarCidadao;

        const { data: enderecosDepois, error: erroLerDepois } = await sb
          .from('citizen_addresses')
          .select('id, tenant:citizens!inner(organization_id)')
          .eq('citizen_id', cidadaoAnterior.id)
          .eq('tenant.organization_id', org);
        if (erroLerDepois) throw erroLerDepois;
        const idsOriginais = new Set(enderecosAnteriores.map((item) => item.id));
        const idsNovos = (enderecosDepois ?? [])
          .map((item) => (item as { id: string }).id)
          .filter((addressId) => !idsOriginais.has(addressId));
        if (idsNovos.length > 0) {
          const { error } = await sb.from('citizen_addresses')
            .update({ is_current: false })
            .eq('citizen_id', cidadaoAnterior.id)
            .in('id', idsNovos);
          if (error) throw error;
        }
        for (const endereco of enderecosAnteriores) {
          const { error } = await sb.from('citizen_addresses')
            .update({ is_current: endereco.is_current })
            .eq('citizen_id', cidadaoAnterior.id)
            .eq('id', endereco.id);
          if (error) throw error;
        }
      },
    },
    {
      nome: 'atendimento',
      executar: async () => {
        const { data, error } = await sb
          .from('service_cases')
          .update(alteracaoCaso)
          .eq('id', id)
          .eq('organization_id', org)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('O atendimento não foi atualizado na organização ativa.');
      },
      reverter: async () => {
        const { error } = await sb
          .from('service_cases')
          .update({
            case_type: casoAnterior.case_type,
            citizen_id: casoAnterior.citizen_id,
            reference_year_id: casoAnterior.reference_year_id,
            appointment_date: casoAnterior.appointment_date,
            appointment_time: casoAnterior.appointment_time,
            situation: casoAnterior.situation,
            visit_status: casoAnterior.visit_status,
            observation: casoAnterior.observation,
            result: casoAnterior.result,
            result_detail: casoAnterior.result_detail,
            assigned_to: casoAnterior.assigned_to,
            reception_id: casoAnterior.reception_id,
            updated_at: casoAnterior.updated_at,
            updated_by: casoAnterior.updated_by,
            updated_by_name: casoAnterior.updated_by_name,
          })
          .eq('id', id)
          .eq('organization_id', org);
        if (error) throw error;
      },
    },
  ];

  if (mudouAgenda) {
    etapas.push(
      {
        nome: 'encerramento do agendamento anterior',
        executar: async () => {
          const { error } = await sb.from('appointments')
            .update({ status: 'reagendado', updated_at: new Date().toISOString() })
            .eq('organization_id', org)
            .eq('case_id', id)
            .eq('status', 'agendado')
            .select('id');
          if (error) throw error;
        },
        reverter: async () => {
          for (const agendamento of agendamentosAnteriores) {
            const { error } = await sb.from('appointments')
              .update({ status: agendamento.status, updated_at: agendamento.updated_at })
              .eq('id', agendamento.id)
              .eq('organization_id', org)
              .eq('case_id', id);
            if (error) throw error;
          }
        },
      },
      {
        nome: 'encerramento da visita anterior',
        executar: async () => {
          const { error } = await sb.from('visits')
            .update({ status: 'reagendado', updated_at: new Date().toISOString() })
            .eq('organization_id', org)
            .eq('case_id', id)
            .in('status', ['agendado', 'pendente', 'reagendado'])
            .select('id');
          if (error) throw error;
        },
        reverter: async () => {
          for (const visita of visitasAnteriores) {
            const { error } = await sb.from('visits')
              .update({ status: visita.status, updated_at: visita.updated_at })
              .eq('id', visita.id)
              .eq('organization_id', org)
              .eq('case_id', id);
            if (error) throw error;
          }
        },
      },
      {
        nome: 'novo agendamento',
        executar: async () => {
          const payload = {
            case_id: id,
            scheduled_date: values.appointment_date || null,
            scheduled_time: values.appointment_time || null,
            assigned_to: values.assigned_to || null,
            status: values.visit_status === 'realizado' ? 'realizado' : 'agendado',
          };
          const { data: existente, error: erroBusca } = await sb.from('appointments')
            .select('id, case_id')
            .eq('id', appointmentId)
            .eq('organization_id', org)
            .maybeSingle();
          if (erroBusca) throw erroBusca;
          if (existente && existente.case_id !== id) throw new Error('O identificador de idempotência do agendamento pertence a outro atendimento.');
          const { error } = existente
            ? await sb.from('appointments').update({ ...payload, updated_at: new Date().toISOString() })
                .eq('id', appointmentId).eq('organization_id', org).select('id').maybeSingle()
            : await sb.from('appointments').insert({ id: appointmentId, organization_id: org, ...payload }).select('id').single();
          if (error) throw error;
        },
        reverter: async () => {
          const existenteAnterior = agendamentosAnteriores.find((agendamento) => agendamento.id === appointmentId);
          if (existenteAnterior) {
            const { error } = await sb.from('appointments')
              .update({
                scheduled_date: existenteAnterior.scheduled_date,
                scheduled_time: existenteAnterior.scheduled_time,
                assigned_to: existenteAnterior.assigned_to,
                status: existenteAnterior.status,
                notes: existenteAnterior.notes,
                updated_at: existenteAnterior.updated_at,
              })
              .eq('id', appointmentId)
              .eq('organization_id', org)
              .eq('case_id', id);
            if (error) throw error;
            return;
          }
          const { error } = await sb.from('appointments')
            .update({ status: 'cancelado', updated_at: new Date().toISOString() })
            .eq('id', appointmentId)
            .eq('organization_id', org)
            .eq('case_id', id);
          if (error) throw error;
        },
      },
      {
        nome: 'nova visita',
        executar: async () => {
          const payload = {
            case_id: id,
            appointment_id: appointmentId,
            interviewer_id: values.assigned_to || null,
            scheduled_date: values.appointment_date || null,
            scheduled_time: values.appointment_time || null,
            status: values.visit_status,
          };
          const { data: existente, error: erroBusca } = await sb.from('visits')
            .select('id, case_id')
            .eq('id', visitId)
            .eq('organization_id', org)
            .maybeSingle();
          if (erroBusca) throw erroBusca;
          if (existente && existente.case_id !== id) throw new Error('O identificador de idempotência da visita pertence a outro atendimento.');
          const { error } = existente
            ? await sb.from('visits').update({ ...payload, updated_at: new Date().toISOString() })
                .eq('id', visitId).eq('organization_id', org).select('id').maybeSingle()
            : await sb.from('visits').insert({ id: visitId, organization_id: org, ...payload }).select('id').single();
          if (error) throw error;
        },
        reverter: async () => {
          const existenteAnterior = visitasAnteriores.find((visita) => visita.id === visitId);
          if (existenteAnterior) {
            const { error } = await sb.from('visits')
              .update({
                appointment_id: existenteAnterior.appointment_id,
                interviewer_id: existenteAnterior.interviewer_id,
                scheduled_date: existenteAnterior.scheduled_date,
                scheduled_time: existenteAnterior.scheduled_time,
                actual_date: existenteAnterior.actual_date,
                status: existenteAnterior.status,
                notes: existenteAnterior.notes,
                updated_at: existenteAnterior.updated_at,
              })
              .eq('id', visitId)
              .eq('organization_id', org)
              .eq('case_id', id);
            if (error) throw error;
            return;
          }
          const { error } = await sb.from('visits')
            .update({ status: 'cancelado', updated_at: new Date().toISOString() })
            .eq('id', visitId)
            .eq('organization_id', org)
            .eq('case_id', id);
          if (error) throw error;
        },
      },
    );

    if (values.result) {
      let resultadoAnteriorDaNovaVisita: VisitResult | null = null;
      let resultadoNovoId: string | null = null;
      etapas.push({
        nome: 'resultado da nova visita',
        executar: async () => {
          const { data: existente, error: erroBusca } = await sb.from('visit_results')
            .select('*, visit:visits!inner(organization_id)')
            .eq('visit_id', visitId)
            .eq('visit.organization_id', org)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (erroBusca) throw erroBusca;
          if (existente) {
            resultadoAnteriorDaNovaVisita = existente as unknown as VisitResult;
            const { data, error } = await sb.from('visit_results')
              .update({
                result: values.result,
                notes: values.result_detail || null,
              })
              .eq('id', existente.id)
              .eq('visit_id', visitId)
              .select('id')
              .maybeSingle();
            if (error) throw error;
            if (!data) throw new Error('O resultado da nova visita deixou de estar disponível para atualização.');
          } else {
            resultadoNovoId = resultId;
            const { error } = await sb.from('visit_results').insert({
              id: resultId,
              visit_id: visitId,
              result: values.result,
              notes: values.result_detail || null,
            });
            if (error) throw error;
          }
        },
        reverter: async () => {
          if (resultadoAnteriorDaNovaVisita) {
            const { error } = await sb.from('visit_results')
              .update({
                result: resultadoAnteriorDaNovaVisita.result,
                notes: resultadoAnteriorDaNovaVisita.notes,
                latitude: resultadoAnteriorDaNovaVisita.latitude ?? null,
                longitude: resultadoAnteriorDaNovaVisita.longitude ?? null,
                accuracy: resultadoAnteriorDaNovaVisita.accuracy ?? null,
                captured_at: resultadoAnteriorDaNovaVisita.captured_at ?? null,
                signature_base64: resultadoAnteriorDaNovaVisita.signature_base64 ?? null,
                signed_by_name: resultadoAnteriorDaNovaVisita.signed_by_name ?? null,
                signed_by_cpf: resultadoAnteriorDaNovaVisita.signed_by_cpf ?? null,
              })
              .eq('id', resultadoAnteriorDaNovaVisita.id)
              .eq('visit_id', visitId);
            if (error) throw error;
          } else if (resultadoNovoId) {
            const { error } = await sb.from('visit_results')
              .delete()
              .eq('id', resultadoNovoId)
              .eq('visit_id', visitId);
            if (error) throw error;
          }
        },
      });
    }
  } else if (visitaAtual) {
    etapas.push({
      nome: 'atualização da visita',
      executar: async () => {
        const { data, error } = await sb.from('visits')
          .update({
            status: values.visit_status,
            interviewer_id: values.assigned_to || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', visitaAtual.id)
          .eq('organization_id', org)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('A visita não foi atualizada na organização ativa.');
      },
      reverter: async () => {
        const { error } = await sb.from('visits')
          .update({
            status: visitaAtual.status,
            interviewer_id: visitaAtual.interviewer_id,
            updated_at: visitaAtual.updated_at,
          })
          .eq('id', visitaAtual.id)
          .eq('organization_id', org);
        if (error) throw error;
      },
    });

    if (values.result) {
      const resultadoAnterior = resultadosAnteriores[0] ?? null;
      etapas.push({
        nome: 'resultado da visita',
        executar: async () => {
          if (resultadoAnterior) {
            const { data, error } = await sb.from('visit_results')
              .update({ result: values.result, notes: values.result_detail || null })
              .eq('id', resultadoAnterior.id)
              .eq('visit_id', visitaAtual.id)
              .select('id')
              .maybeSingle();
            if (error) throw error;
            if (!data) throw new Error('O resultado anterior deixou de estar disponível para edição.');
          } else {
            const { error } = await sb.from('visit_results')
              .insert({
                id: resultId,
                visit_id: visitaAtual.id,
                result: values.result,
                notes: values.result_detail || null,
              });
            if (error) throw error;
          }
        },
        reverter: async () => {
          if (resultadoAnterior) {
            const { error } = await sb.from('visit_results')
              .update({
                result: resultadoAnterior.result,
                notes: resultadoAnterior.notes,
              })
              .eq('id', resultadoAnterior.id)
              .eq('visit_id', visitaAtual.id);
            if (error) throw error;
          } else {
            // Delete by the stable ID even when the server committed but the response was lost.
            const { error } = await sb.from('visit_results')
              .delete()
              .eq('id', resultId)
              .eq('visit_id', visitaAtual.id);
            if (error) throw error;
          }
        },
      });
    }
  }

  await executarEtapasComRollback(etapas);
  return getCase(id);
}

export async function deleteCase(id: string, reason: string | null): Promise<void> {
  if (modoDemo) return demo.demoDeleteCase(id, reason);
  const { error } = await exigirSupabase().rpc('fn_excluir_caso', { p_id: id, p_motivo: reason });
  if (error) throw new Error(error.message);
}

export async function restoreCase(id: string): Promise<void> {
  if (modoDemo) return demo.demoRestoreCase(id);
  const { error } = await exigirSupabase().rpc('fn_restaurar_caso', { p_id: id });
  if (error) throw new Error(error.message);
}

/* ------------------------------------------------------------- cidadãos ---- */

export async function listCitizens(
  search = '',
  page = 1,
  pageSize = 20,
  dueSoon60 = false,
  includeDeleted = false,
  cadunicoStatus?: CadUnicoStatusFilter,
): Promise<Paginated<Citizen>> {
  if (modoDemo) return demo.demoListCitizens(search, page, pageSize);
  const organizationId = await orgId();
  const sb = exigirSupabase();
  let consulta = sb.from('citizens').select('*', { count: 'exact' }).eq('organization_id', organizationId);
  if (includeDeleted) {
    const { data: allowed, error: permissionError } = await sb.rpc('fn_can_manage');
    if (permissionError || allowed !== true) throw new Error('Somente administradores e coordenadores podem acessar a lixeira de cidadãos.');
    consulta = consulta.not('deleted_at', 'is', null);
  } else {
    consulta = consulta.is('deleted_at', null);
  }
  if (cadunicoStatus) {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const limite18Meses = addCadUnicoMonths(today, -18).toISOString().slice(0, 10);
    const limite24Meses = addCadUnicoMonths(today, -24).toISOString().slice(0, 10);
    consulta = consulta.eq('active', true).not('cadunico_last_updated_at', 'is', null);
    consulta = cadunicoStatus === 'expired'
      ? consulta.lte('cadunico_last_updated_at', limite24Meses)
      : consulta.gt('cadunico_last_updated_at', limite24Meses).lte('cadunico_last_updated_at', limite18Meses);
  }
  if (search.trim()) {
    const termo = search.replace(/[%,()*]/g, ' ').trim();
    const digitos = somenteDigitos(termo);
    const ors = [
      'full_name.ilike.%' + termo + '%',
      'cpf.ilike.%' + termo + '%',
      'nis.ilike.%' + termo + '%',
      'mobile.ilike.%' + termo + '%',
    ];
    if (digitos.length >= 3) ors.push('cpf.ilike.%' + digitos + '%');
    consulta = consulta.or(ors.join(','));
  }
  if (dueSoon60) {
    const today = new Date();
    const later = new Date(today.getTime() + 60 * 86_400_000);
    const minusTwoYears = (date: Date) => {
      const year = date.getUTCFullYear() - 2;
      const month = date.getUTCMonth();
      const day = Math.min(date.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
      return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
    };
    consulta = consulta.gte('cadunico_last_updated_at', minusTwoYears(today)).lte('cadunico_last_updated_at', minusTwoYears(later));
  }
  const inicio = (page - 1) * pageSize;
  const { data, error, count } = await consulta.order('full_name').range(inicio, inicio + pageSize - 1);
  if (error) throw new Error(error.message);
  return { items: (data ?? []) as Citizen[], total: count ?? 0, page, page_size: pageSize };
}

export async function getCitizen(id: string): Promise<Citizen> {
  if (modoDemo) return demo.demoGetCitizen(id);
  const { data, error } = await exigirSupabase().from('citizens').select('*').eq('id', id).is('deleted_at', null).single();
  if (error) throw new Error(error.message);
  return data as Citizen;
}

export async function getCitizenCurrentAddress(id: string): Promise<CitizenAddress | null> {
  if (modoDemo) return demo.demoGetCitizenCurrentAddress(id);
  const organizationId = await orgId();
  const { data, error } = await exigirSupabase().from('citizen_addresses')
    .select('*, citizen:citizens!inner(organization_id)')
    .eq('citizen_id', id).eq('citizen.organization_id', organizationId)
    .eq('is_current', true).is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as CitizenAddress | null) ?? null;
}

export async function getCitizen360(id: string) {
  if (modoDemo) return { ...(await demo.demoGetCitizen360(id)), dependents: [] };
  const sb = exigirSupabase();
  const citizen = await getCitizen(id);
  const { data: enderecos, error: enderecosError } = await sb.from('citizen_addresses').select('*').eq('citizen_id', id).is('deleted_at', null).order('created_at', { ascending: false });
  if (enderecosError) throw new Error(enderecosError.message);
  const { data: casosData } = await sb.from('service_cases').select(JOIN_CASE).eq('citizen_id', id).order('appointment_date', { ascending: false });
  const casos = await anexarEnderecos((casosData ?? []) as unknown as ServiceCase[]);
  const caseIds = casos.map((c) => c.id);
  const [apptRes, visitRes, eventRes, dependentRes] = await Promise.all([
    caseIds.length ? sb.from('appointments').select('*').in('case_id', caseIds).order('scheduled_date', { ascending: false }) : Promise.resolve({ data: [] as Appointment[] }),
    caseIds.length ? sb.from('visits').select('*, result_item:visit_results(id, result, notes, latitude, longitude, accuracy, captured_at, signature_base64, signed_by_name, signed_by_cpf, created_at)').in('case_id', caseIds).order('scheduled_date', { ascending: false }) : Promise.resolve({ data: [] as Visit[] }),
    caseIds.length ? sb.from('case_events').select('*').in('case_id', caseIds).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as CaseEvent[] }),
    sb.from('citizen_dependents').select('*').eq('citizen_id', id).order('full_name'),
  ]);
  if (dependentRes.error) throw new Error(dependentRes.error.message);
  return {
    citizen,
    addresses: (enderecos ?? []) as CitizenAddress[],
    cases: casos,
    appointments: (apptRes.data ?? []) as Appointment[],
    visits: (visitRes.data ?? []) as Visit[],
    dependents: (dependentRes.data ?? []) as import('@/cad/lib/types').CitizenDependent[],
    events: (eventRes.data ?? []) as CaseEvent[],
  };
}

export async function deleteFormDraftAfterOfflineSync(
  formType: CadFormDraftType,
  draftKey: string,
  expectedRevision: string | null,
): Promise<void> {
  if (modoDemo || !expectedRevision) return;
  const { error } = await cadFormDraftClient(exigirSupabase())
    .from('form_drafts')
    .delete()
    .eq('form_type', formType)
    .eq('draft_key', draftKey)
    .eq('revision', expectedRevision);
  if (error) throw new Error('Não foi possível remover o rascunho após sincronizar a operação offline.');
}

export async function deleteCitizen(id: string, reason: string): Promise<void> {
  if (modoDemo) throw new Error('A lixeira de cidadãos não está disponível no modo demonstração.');
  const { error } = await exigirSupabase().rpc('fn_soft_delete_citizen', { p_citizen_id: id, p_reason: reason });
  if (error) throw new Error(error.message);
}

export async function restoreCitizen(id: string): Promise<void> {
  if (modoDemo) throw new Error('A restauração da lixeira não está disponível no modo demonstração.');
  const { error } = await exigirSupabase().rpc('fn_restore_citizen', { p_citizen_id: id });
  if (error) throw new Error(error.message);
}

export async function createCitizen(values: CitizenFormValues): Promise<Citizen> {
  if (modoDemo) return demo.demoCreateCitizen(values);
  const sb = exigirSupabase();
  const org = await orgId();
  const id = await salvarCidadaoEpidEndereco(sb, org, values);
  return getCitizen(id);
}

export async function updateCitizen(id: string, values: CitizenFormValues): Promise<Citizen> {
  if (modoDemo) return demo.demoUpdateCitizen(id, values);
  const sb = exigirSupabase();
  const org = await orgId();
  await salvarCidadaoEpidEndereco(sb, org, values, id);
  return getCitizen(id);
}

/* ----------------------------------------------------------------- equipa -- */

export async function listTeam(): Promise<TeamMember[]> {
  if (modoDemo) return demo.demoListTeam();
  const organizationId = await orgId();
  const sb = exigirSupabase();
  const { data, error } = await sb.from('team_members').select('*').eq('organization_id', organizationId).order('full_name');
  if (error) throw new Error(error.message);
  const members = (data ?? []) as TeamMember[];
  const profileIds = Array.from(new Set(members.flatMap((member) => member.profile_id ? [member.profile_id] : [])));
  if (!profileIds.length) return members;
  const { data: profiles, error: profilesError } = await sb.from('profiles')
    .select('id, monthly_visit_goal')
    .eq('organization_id', organizationId)
    .in('id', profileIds);
  if (profilesError) throw new Error(profilesError.message);
  const goals = new Map((profiles ?? []).map((profile) => [profile.id, profile.monthly_visit_goal]));
  return members.map((member) => ({ ...member, monthly_visit_goal: member.profile_id ? goals.get(member.profile_id) ?? 60 : null }));
}

export async function getTeamOperationalSummary(
  dateFrom: string,
  dateTo: string,
): Promise<TeamOperationalMetric[]> {
  if (modoDemo) {
    const [team, visits] = await Promise.all([
      demo.demoListTeam(),
      demo.demoListVisits({ date_from: dateFrom, date_to: dateTo }),
    ]);
    const cases: ServiceCase[] = [];
    for (let page = 1; ; page += 1) {
      const resultado = await demo.demoListCases({ page, page_size: 100, visit_status: 'todos' });
      cases.push(...resultado.items);
      if (cases.length >= resultado.total || resultado.items.length === 0) break;
    }
    const successResults = new Set([
      'CADASTRO_FEITO_NA_VISITA',
      'CADASTRO_REALIZADO_NO_CAD',
      'ATUALIZACAO_FEITA_NA_VISITA',
      'ATUALIZACAO_REALIZADA_NO_CAD',
    ]);
    const difficultyResults = new Set([
      'CASA_FECHADA',
      'ENDERECO_NAO_ENCONTRADO',
      'MUDOU_DE_ENDERECO',
      'VIAJANDO',
    ]);
    return team.map((member) => {
      const assigned = cases.filter((item) =>
        item.assigned_to === member.id && !item.deleted_at && item.visit_status !== 'realizado'
      ).length;
      const completed = visits.filter((visit) =>
        visit.interviewer_id === member.id && visit.status === 'realizado'
      );
      return {
        team_member_id: member.id,
        pending_cases: assigned,
        completed_visits: completed.length,
        success_visits: completed.filter((visit) => successResults.has(visit.result_item?.result ?? '')).length,
        difficulty_visits: completed.filter((visit) => difficultyResults.has(visit.result_item?.result ?? '')).length,
      };
    });
  }

  const { data, error } = await exigirSupabase().rpc('fn_team_operational_summary', {
    p_date_from: dateFrom,
    p_date_to: dateTo,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as TeamOperationalMetric[];
}

export async function updateMonthlyVisitGoal(profileId: string, goal: number): Promise<void> {
  if (!Number.isInteger(goal) || goal < 0 || goal > 10000) throw new Error('A meta deve estar entre 0 e 10.000 visitas.');
  const organizationId = await orgId();
  const { error } = await exigirSupabase().from('profiles')
    .update({ monthly_visit_goal: goal })
    .eq('id', profileId)
    .eq('organization_id', organizationId);
  if (error) throw new Error(error.message);
}

export async function saveCitizenDependent(
  citizenId: string,
  values: Pick<import('@/cad/lib/types').CitizenDependent, 'full_name' | 'kinship' | 'cpf' | 'nis' | 'birth_date' | 'is_pcd' | 'is_pregnant'>,
  dependentId?: string,
): Promise<void> {
  if (modoDemo) throw new Error('A composição familiar requer conexão com o município.');
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const payload = { ...values, citizen_id: citizenId, organization_id: organizationId, updated_at: new Date().toISOString() };
  const query = dependentId
    ? sb.from('citizen_dependents').update(payload).eq('id', dependentId).eq('citizen_id', citizenId)
    : sb.from('citizen_dependents').insert(payload);
  const { error } = await query;
  if (error) throw new Error(error.message);
}

export async function deleteCitizenDependent(dependentId: string): Promise<void> {
  if (modoDemo) throw new Error('A composição familiar requer conexão com o município.');
  const { error } = await exigirSupabase().from('citizen_dependents').delete().eq('id', dependentId);
  if (error) throw new Error(error.message);
}

export async function createTeamMember(dados: { full_name: string; role_title?: string  | undefined}): Promise<TeamMember> {
  if (modoDemo) return demo.demoCreateTeamMember(dados);
  const sb = exigirSupabase();
  const org = await orgId();
  const operador = await identificarOperadorAtual(org);
  if (operador.tipo !== 'gestao') throw new Error('Somente a gestão pode cadastrar integrantes da equipe.');
  const { data, error } = await sb
    .from('team_members')
    .insert({ organization_id: org, full_name: dados.full_name.trim().toUpperCase(), role_title: dados.role_title || null })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as TeamMember;
}

export async function updateTeamMember(id: string, dados: Partial<Pick<TeamMember, 'full_name' | 'role_title' | 'active' | 'profile_id'>>): Promise<void> {
  if (modoDemo) return demo.demoUpdateTeamMember(id, dados);
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const operador = await identificarOperadorAtual(organizationId);
  if (operador.tipo !== 'gestao') throw new Error('Somente a gestão pode alterar o cadastro e o vínculo da equipe.');

  if (dados.profile_id) {
    const { data: perfil, error: erroPerfil } = await sb.from('profiles')
      .select('id, user_roles(role)')
      .eq('id', dados.profile_id)
      .eq('organization_id', organizationId)
      .eq('active', true)
      .maybeSingle();
    if (erroPerfil) throw new Error('Não foi possível validar a conta selecionada.');
    const papel = (perfil as unknown as { id: string; user_roles?: { role: AppRole }[] } | null)?.user_roles?.[0]?.role;
    if (!perfil || papel !== 'entrevistador') {
      throw new Error('Vincule somente uma conta ativa com o perfil Entrevistador desta organização.');
    }
    const { data: vinculoExistente, error: erroVinculo } = await sb.from('team_members')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('profile_id', dados.profile_id)
      .neq('id', id)
      .maybeSingle();
    if (erroVinculo) throw new Error('Não foi possível verificar se essa conta já está vinculada.');
    if (vinculoExistente) throw new Error('Essa conta já está vinculada a outro integrante da equipe.');
  }

  const { error } = await sb.from('team_members').update(dados)
    .eq('organization_id', organizationId)
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/* ------------------------------------------------------------ agendamentos - */

const JOIN_APPT =
  '*, case_item:service_cases!appointments_case_id_fkey!inner(id, organization_id, protocol, case_type, citizen_id, result, visit_status, citizen:citizens!inner(id, organization_id, full_name, cpf, mobile, phone), assigned_member:team_members!service_cases_assigned_to_fkey(id, full_name)), member:team_members!appointments_assigned_to_fkey(id, full_name)';

export async function listAppointments(filters: {
  date?: string | undefined;
  interviewer_id?: string | undefined;
  search?: string | undefined;
  abertos?: boolean | undefined;
  neighborhood?: string | undefined;
} = {}): Promise<Appointment[]> {
  if (modoDemo) return demo.demoListAppointments(filters);
  const organizationId = await orgId();
  const sb = exigirSupabase();
  const escopoEntrevistador = await escopoEntrevistadorDaSessao(organizationId);
  if (escopoEntrevistador.ehEntrevistador && !escopoEntrevistador.teamMemberId) return [];
  const tamanhoPagina = 500;
  const carregarAgendamentos = async (modo: 'todos' | 'data' | 'sem-data'): Promise<Appointment[]> => {
    const carregados: Appointment[] = [];
    for (let inicio = 0; ; ) {
      let consulta = sb.from('appointments').select(JOIN_APPT, { count: 'exact' })
        .eq('organization_id', organizationId)
        .eq('case_item.organization_id', organizationId)
        .eq('case_item.citizen.organization_id', organizationId);
      if (modo === 'data' && filters.date) consulta = consulta.eq('scheduled_date', filters.date);
      if (modo === 'sem-data') {
        consulta = consulta.is('scheduled_date', null).in('status', ['agendado', 'reagendado']);
      }
      if (escopoEntrevistador.ehEntrevistador && escopoEntrevistador.teamMemberId) {
        consulta = consulta.eq('assigned_to', escopoEntrevistador.teamMemberId);
      } else if (filters.interviewer_id === 'abertos') {
        consulta = consulta.is('assigned_to', null);
      } else if (filters.interviewer_id && filters.interviewer_id !== 'todos') {
        consulta = consulta.eq('assigned_to', filters.interviewer_id);
      }

      const { data, error, count } = await consulta
        .order('scheduled_date', { ascending: true, nullsFirst: false })
        .order('scheduled_time', { ascending: true, nullsFirst: false })
        .range(inicio, inicio + tamanhoPagina - 1);
      if (error) throw new Error(error.message);

      const pagina = (data ?? []) as unknown as Appointment[];
      carregados.push(...pagina);
      const total = count ?? inicio + pagina.length;
      if (pagina.length < tamanhoPagina || inicio + pagina.length >= total) break;
      inicio += pagina.length;
    }
    return carregados;
  };

  const registros = filters.date
    ? (await Promise.all([carregarAgendamentos('data'), carregarAgendamentos('sem-data')])).flat()
    : await carregarAgendamentos('todos');

  const idsCidadaos = Array.from(new Set(registros.flatMap((item) => item.case_item?.citizen_id ? [item.case_item.citizen_id] : [])));
  const enderecos = await enderecosAtuaisPorCidadaos(idsCidadaos, organizationId);
  let itens = registros.map((item) => ({
    ...item,
    case_item: item.case_item ? { ...item.case_item, address: enderecos.get(item.case_item.citizen_id) ?? null } : null,
  })) as Appointment[];
  if (filters.abertos) itens = itens.filter((a) => a.status === 'agendado' || a.status === 'reagendado');
  if (filters.neighborhood?.trim()) {
    const bairro = filters.neighborhood.trim().toLocaleLowerCase('pt-BR');
    itens = itens.filter((a) => (a.case_item?.address?.neighborhood ?? '').trim().toLocaleLowerCase('pt-BR') === bairro);
  }
  if (filters.search?.trim()) {
    const termo = filters.search.trim().toLocaleLowerCase('pt-BR');
    itens = itens.filter((a) => [a.case_item?.citizen?.full_name ?? '', a.case_item?.protocol ?? '']
      .join(' ').toLocaleLowerCase('pt-BR').includes(termo));
  }
  return itens;
}

export async function assignCase(id: string, memberId: string | null): Promise<void> {
  if (modoDemo) return demo.demoAssignCase(id, memberId);
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const operador = await identificarOperadorAtual(organizationId);
  if (operador.tipo !== 'gestao') throw new Error('Somente a gestão pode distribuir ou trocar o responsável por uma visita.');
  if (memberId) {
    const { data: membro, error: erroMembro } = await sb.from('team_members')
      .select('id')
      .eq('id', memberId)
      .eq('organization_id', organizationId)
      .eq('active', true)
      .maybeSingle();
    if (erroMembro) throw new Error(erroMembro.message);
    if (!membro) throw new Error('O entrevistador selecionado não está ativo nesta organização.');
  }

  const { data: casoAtualizado, error } = await sb.from('service_cases')
    .update({ assigned_to: memberId, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('organization_id', organizationId)
    .select('id')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!casoAtualizado) throw new Error('Atendimento não encontrado nesta organização.');

  const { error: erroAgendamentos } = await sb.from('appointments')
    .update({ assigned_to: memberId, updated_at: new Date().toISOString() })
    .eq('organization_id', organizationId)
    .eq('case_id', id)
    .in('status', ['agendado', 'reagendado']);
  if (erroAgendamentos) throw new Error(erroAgendamentos.message);

  const { error: erroVisitas } = await sb.from('visits')
    .update({ interviewer_id: memberId, updated_at: new Date().toISOString() })
    .eq('organization_id', organizationId)
    .eq('case_id', id)
    .neq('status', 'realizado');
  if (erroVisitas) throw new Error(erroVisitas.message);
}

export async function createAppointment(
  dados: { case_id: string; scheduled_date: string; scheduled_time?: string | undefined; assigned_to?: string | undefined; notes?: string | undefined },
  requestId = novoIdempotencyKey(),
): Promise<Appointment> {
  if (modoDemo) return demo.demoCreateAppointment(dados);
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const operador = await identificarOperadorAtual(organizationId);
  if (operador.tipo !== 'gestao' && operador.tipo !== 'recepcao') {
    throw new Error('Somente a gestão ou a recepção pode criar e distribuir agendamentos.');
  }

  // O RPC grava agendamento, visita e atualização do atendimento em conjunto.
  const { data: appointmentId, error: bundleError } = await sb.rpc('fn_create_appointment_bundle', {
    p_request_id: requestId,
    p_case_id: dados.case_id,
    p_scheduled_date: dados.scheduled_date,
    p_scheduled_time: dados.scheduled_time || null,
    p_assigned_to: dados.assigned_to || null,
    p_notes: dados.notes || null,
  });
  if (bundleError) throw new Error(bundleError.message);
  if (typeof appointmentId !== 'string' || !appointmentId) {
    throw new Error('O banco não retornou o identificador do agendamento criado.');
  }

  const { data, error } = await sb.from('appointments').select('*').eq('id', appointmentId).single();
  if (error) throw new Error(error.message);
  return data as Appointment;
}

export async function updateAppointment(id: string, dados: Partial<Pick<Appointment, 'scheduled_date' | 'scheduled_time' | 'assigned_to' | 'status' | 'notes'>>): Promise<void> {
  if (modoDemo) return demo.demoUpdateAppointment(id, dados);
  const sb = exigirSupabase();
  const organizationId = await orgId();

  // Validação preliminar para feedback imediato; a RPC repete as regras sob trava de linha.
  const operador = await identificarOperadorAtual(organizationId);
  if (operador.tipo === 'entrevistador') {
    if (Object.prototype.hasOwnProperty.call(dados, 'assigned_to')) {
      throw new Error('Entrevistadores não podem redistribuir visitas. Solicite à gestão.');
    }
  } else if (operador.tipo !== 'gestao' && operador.tipo !== 'recepcao') {
    throw new Error('Seu perfil não pode alterar agendamentos.');
  }

  const possuiResponsavel = Object.prototype.hasOwnProperty.call(dados, 'assigned_to');
  const { error } = await sb.rpc('fn_update_appointment_bundle', {
    p_appointment_id: id,
    p_scheduled_date: dados.scheduled_date ?? null,
    p_scheduled_time: dados.scheduled_time ?? null,
    p_assigned_to: possuiResponsavel ? (dados.assigned_to ?? null) : null,
    p_clear_assigned_to: possuiResponsavel && dados.assigned_to === null,
    p_status: dados.status ?? null,
    p_notes: dados.notes !== undefined ? (dados.notes ?? '') : null,
  });

  if (error) throw new Error(error.message);
}

/* --------------------------------------------------------------- visitas --- */

const JOIN_VISIT =
  '*, case_item:service_cases!visits_case_id_fkey!inner(id, organization_id, protocol, case_type, citizen_id, result, visit_status, citizen:citizens!inner(id, organization_id, full_name, cpf, nis, phone, mobile, birth_date)), member:team_members!visits_interviewer_id_fkey(id, full_name), result_item:visit_results(id, result, notes, created_by, created_by_name, latitude, longitude, accuracy, captured_at, signature_base64, signed_by_name, signed_by_cpf, created_at)';

export interface VisitListFilters {
  status?: VisitStatus | 'todos' | undefined;
  interviewer_id?: string | undefined;
  date?: string | undefined;
  date_from?: string | undefined;
  date_to?: string | undefined;
  neighborhood?: string | undefined;
  search?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

export interface PaginatedVisits {
  items: Visit[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<VisitStatus, number>;
}

const VISIT_STATUS_VALUES: VisitStatus[] = [
  'agendado', 'pendente', 'reagendado', 'realizado', 'nao_realizado', 'cancelado',
];

async function coletarTodasAsLinhas<T>(
  buscarPagina: (inicio: number, fim: number) => Promise<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const encontrados: T[] = [];
  const tamanhoPagina = 500;
  for (let inicio = 0; ; inicio += tamanhoPagina) {
    const { data, error } = await buscarPagina(inicio, inicio + tamanhoPagina - 1);
    if (error) throw new Error(error.message);
    const lote = data ?? [];
    encontrados.push(...lote);
    if (lote.length < tamanhoPagina) break;
  }
  return encontrados;
}

async function obterIdsCasosPorCidadaos(
  sb: ReturnType<typeof exigirSupabase>,
  organizationId: string,
  idsCidadaos: string[],
): Promise<string[]> {
  if (idsCidadaos.length === 0) return [];
  const idsCasos = new Set<string>();
  const tamanhoLote = 200;
  for (let inicio = 0; inicio < idsCidadaos.length; inicio += tamanhoLote) {
    const loteIds = idsCidadaos.slice(inicio, inicio + tamanhoLote);
    const linhas = await coletarTodasAsLinhas(async (from, to) => {
      const { data, error } = await sb.from('service_cases').select('id')
        .eq('organization_id', organizationId)
        .in('citizen_id', loteIds)
        .order('id', { ascending: true })
        .range(from, to);
      return { data, error };
    });
    linhas.forEach((linha) => idsCasos.add(linha.id));
  }
  return Array.from(idsCasos);
}

async function resolverIdsCasosFiltrados(
  sb: ReturnType<typeof exigirSupabase>,
  organizationId: string,
  filters: VisitListFilters,
): Promise<string[] | null> {
  let idsPorBairro: string[] | null = null;
  if (filters.neighborhood?.trim()) {
    const bairro = filters.neighborhood.trim();
    const enderecos = await coletarTodasAsLinhas(async (inicio, fim) => {
      const { data, error } = await sb.from('citizen_addresses')
        .select('citizen_id, tenant:citizens!inner(organization_id)')
        .eq('tenant.organization_id', organizationId)
        .eq('is_current', true).is('deleted_at', null)
        .ilike('neighborhood', bairro)
        .order('citizen_id', { ascending: true })
        .range(inicio, fim);
      return { data, error };
    });
    const idsCidadaos = Array.from(new Set(enderecos.map((endereco) => endereco.citizen_id as string)));
    idsPorBairro = await obterIdsCasosPorCidadaos(sb, organizationId, idsCidadaos);
  }

  let idsPorBusca: string[] | null = null;
  const termo = filters.search?.replace(/[%,()*]/g, ' ').trim();
  if (termo) {
    const digitos = somenteDigitos(termo);
    const condicoes = [
      `full_name.ilike.%${termo}%`,
      `cpf.ilike.%${termo}%`,
      `nis.ilike.%${termo}%`,
      `mobile.ilike.%${termo}%`,
      `phone.ilike.%${termo}%`,
    ];
    if (digitos.length >= 3) condicoes.push(`cpf.ilike.%${digitos}%`);
    const cidadaos = await coletarTodasAsLinhas(async (inicio, fim) => {
      const { data, error } = await sb.from('citizens').select('id')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .or(condicoes.join(','))
        .order('id', { ascending: true })
        .range(inicio, fim);
      return { data, error };
    });
    const idsCidadaos = Array.from(new Set(cidadaos.map((cidadao) => cidadao.id)));
    const idsCasosCidadaos = await obterIdsCasosPorCidadaos(sb, organizationId, idsCidadaos);
    const casosPorProtocolo = await coletarTodasAsLinhas(async (inicio, fim) => {
      const { data, error } = await sb.from('service_cases').select('id')
        .eq('organization_id', organizationId)
        .ilike('protocol', `%${termo}%`)
        .order('id', { ascending: true })
        .range(inicio, fim);
      return { data, error };
    });
    idsPorBusca = Array.from(new Set([
      ...idsCasosCidadaos,
      ...casosPorProtocolo.map((caso) => caso.id),
    ]));
  }

  if (idsPorBairro === null) return idsPorBusca;
  if (idsPorBusca === null) return idsPorBairro;
  const bairroSet = new Set(idsPorBairro);
  return idsPorBusca.filter((id) => bairroSet.has(id));
}

function mapearVisitas(visitas: (Visit & { result_item?: VisitResult | VisitResult[] | null | undefined })[]): Visit[] {
  return visitas.map((visita) => ({
    ...visita,
    result_item: Array.isArray(visita.result_item)
      ? [...visita.result_item].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
      : visita.result_item ?? null,
  }));
}

function ordenarVisitas(visitas: Visit[]): Visit[] {
  return [...visitas].sort((a, b) =>
    (b.scheduled_date ?? '').localeCompare(a.scheduled_date ?? '')
    || (b.scheduled_time ?? '').localeCompare(a.scheduled_time ?? '')
    || a.id.localeCompare(b.id),
  );
}

async function anexarEnderecoDasVisitas(visitas: Visit[], organizationId: string): Promise<Visit[]> {
  const idsCidadaos = Array.from(new Set(visitas.flatMap((visita) => (
    visita.case_item?.citizen_id ? [visita.case_item.citizen_id] : []
  ))));
  const enderecos = await enderecosAtuaisPorCidadaos(idsCidadaos, organizationId);
  return visitas.map((visita) => ({
    ...visita,
    case_item: visita.case_item
      ? { ...visita.case_item, address: enderecos.get(visita.case_item.citizen_id) ?? null }
      : null,
  }));
}

export function listVisits(
  filters: VisitListFilters & { page: number },
): Promise<PaginatedVisits>;
export function listVisits(filters?: VisitListFilters & { page?: undefined }): Promise<Visit[]>;
export async function listVisits(
  filters: VisitListFilters = {},
): Promise<Visit[] | PaginatedVisits> {
  if (modoDemo) {
    const todas = await demo.demoListVisits(filters);
    if (filters.page === undefined) return todas;
    const page = Math.max(1, Math.floor(filters.page));
    const pageSize = Math.min(100, Math.max(1, Math.floor(filters.pageSize ?? 30)));
    const filtradas = filters.neighborhood?.trim()
      ? todas.filter((visita) => visita.case_item?.address?.neighborhood?.toLocaleLowerCase('pt-BR') === filters.neighborhood?.trim().toLocaleLowerCase('pt-BR'))
      : todas;
    const buscadas = filters.search?.trim()
      ? filtradas.filter((visita) => {
        const cidadao = visita.case_item?.citizen;
        const texto = [cidadao?.full_name, cidadao?.cpf, cidadao?.mobile, cidadao?.phone, visita.case_item?.protocol]
          .filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
        return texto.includes(filters.search?.trim().toLocaleLowerCase('pt-BR') ?? '');
      })
      : filtradas;
    const counts = Object.fromEntries(VISIT_STATUS_VALUES.map((status) => [
      status,
      buscadas.filter((visita) => visita.status === status).length,
    ])) as Record<VisitStatus, number>;
    const inicio = (page - 1) * pageSize;
    return { items: buscadas.slice(inicio, inicio + pageSize), total: buscadas.length, page, pageSize, counts };
  }

  const organizationId = await orgId();
  const sb = exigirSupabase();
  const escopoEntrevistador = await escopoEntrevistadorDaSessao(organizationId);
  if (escopoEntrevistador.ehEntrevistador && !escopoEntrevistador.teamMemberId) {
    if (filters.page === undefined) return [];
    const page = Math.max(1, Math.floor(filters.page));
    const pageSize = Math.min(100, Math.max(1, Math.floor(filters.pageSize ?? 30)));
    return {
      items: [], total: 0, page, pageSize,
      counts: Object.fromEntries(VISIT_STATUS_VALUES.map((status) => [status, 0])) as Record<VisitStatus, number>,
    };
  }
  const montarConsulta = (statusOverride?: VisitStatus, somenteContagem = false) => {
    const selecaoContagem = 'id, case_item:service_cases!visits_case_id_fkey!inner(id, organization_id, citizen:citizens!inner(id, organization_id))';
    let consulta = sb.from('visits')
      .select(somenteContagem ? selecaoContagem : JOIN_VISIT, { count: 'exact', head: somenteContagem })
      .eq('organization_id', organizationId)
      .eq('case_item.organization_id', organizationId)
      .eq('case_item.citizen.organization_id', organizationId);
    const statusAplicado = filters.status && filters.status !== 'todos' ? filters.status : statusOverride;
    if (statusAplicado) consulta = consulta.eq('status', statusAplicado);
    if (escopoEntrevistador.ehEntrevistador && escopoEntrevistador.teamMemberId) {
      consulta = consulta.eq('interviewer_id', escopoEntrevistador.teamMemberId);
    } else if (filters.interviewer_id && filters.interviewer_id !== 'todos') {
      consulta = consulta.eq('interviewer_id', filters.interviewer_id);
    }
    if (filters.date) {
      consulta = consulta.eq('scheduled_date', filters.date);
    } else {
      if (filters.date_from) consulta = consulta.gte('scheduled_date', filters.date_from);
      if (filters.date_to) consulta = consulta.lte('scheduled_date', filters.date_to);
    }
    return consulta;
  };

  // Sem paginação, mantém o array completo usado por exportações e roteirização,
  // percorrendo lotes menores que o limite padrão do PostgREST/Supabase.
  if (filters.page === undefined) {
    const linhas: (Visit & { result_item?: VisitResult | VisitResult[] | null | undefined })[] = [];
    const tamanhoLote = 500;
    for (let inicio = 0; ; ) {
      const { data, error, count } = await montarConsulta().order('scheduled_date', { ascending: false })
        .order('scheduled_time', { ascending: false })
        .order('id', { ascending: true })
        .range(inicio, inicio + tamanhoLote - 1);
      if (error) throw new Error(error.message);
      const pagina = (data ?? []) as unknown as (Visit & { result_item?: VisitResult | VisitResult[] | null | undefined })[];
      linhas.push(...pagina);
      const total = count ?? inicio + pagina.length;
      if (pagina.length < tamanhoLote || inicio + pagina.length >= total) break;
      inicio += pagina.length;
    }
    const visitas = mapearVisitas(linhas);
    const visitasComEndereco = await anexarEnderecoDasVisitas(visitas, organizationId);
    return visitasComEndereco.filter((visita) => {
      if (filters.neighborhood?.trim()) {
        const bairro = visita.case_item?.address?.neighborhood?.trim() ?? '';
        if (bairro.toLocaleLowerCase('pt-BR') !== filters.neighborhood.trim().toLocaleLowerCase('pt-BR')) return false;
      }
      if (!filters.search?.trim()) return true;
      const termo = filters.search.trim().toLocaleLowerCase('pt-BR');
      const cidadao = visita.case_item?.citizen;
      const texto = [cidadao?.full_name, cidadao?.cpf, cidadao?.mobile, cidadao?.phone, visita.case_item?.protocol]
        .filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
      return texto.includes(termo);
    });
  }

  const page = Math.max(1, Math.floor(filters.page));
  const pageSize = Math.min(100, Math.max(1, Math.floor(filters.pageSize ?? 30)));
  const inicio = (page - 1) * pageSize;
  const idsCasos = await resolverIdsCasosFiltrados(sb, organizationId, filters);
  if (idsCasos !== null && idsCasos.length === 0) {
    return {
      items: [], total: 0, page, pageSize,
      counts: Object.fromEntries(VISIT_STATUS_VALUES.map((status) => [status, 0])) as Record<VisitStatus, number>,
    };
  }

  const lotesCasos = idsCasos ? Array.from({ length: Math.ceil(idsCasos.length / 200) }, (_, index) => idsCasos.slice(index * 200, (index + 1) * 200)) : [null];
  const limiteLocal = idsCasos && lotesCasos.length > 1 ? inicio + pageSize : pageSize;
  const consultasPagina = await Promise.all(lotesCasos.map(async (lote) => {
    let consulta = montarConsulta();
    if (lote) consulta = consulta.in('case_id', lote);
    const inicioConsulta = idsCasos && lotesCasos.length > 1 ? 0 : inicio;
    const fimConsulta = idsCasos && lotesCasos.length > 1 ? limiteLocal - 1 : inicio + pageSize - 1;
    const { data, error, count } = await consulta
      .order('scheduled_date', { ascending: false })
      .order('scheduled_time', { ascending: false })
      .order('id', { ascending: true })
      .range(inicioConsulta, fimConsulta);
    if (error) throw new Error(error.message);
    return { data: (data ?? []) as unknown as Visit[], total: count ?? 0 };
  }));
  const total = consultasPagina.reduce((soma, lote) => soma + lote.total, 0);
  const candidatos = ordenarVisitas(consultasPagina.flatMap((lote) => lote.data));
  const itensDaPagina = candidatos.slice(inicio, inicio + pageSize);
  const items = await anexarEnderecoDasVisitas(itensDaPagina, organizationId);

  const countsEntries = await Promise.all(VISIT_STATUS_VALUES.map(async (status) => {
    if (filters.status && filters.status !== 'todos' && filters.status !== status) return [status, 0] as const;
    const contagensPorLote = await Promise.all(lotesCasos.map(async (lote) => {
      let consulta = montarConsulta(status, true);
      if (lote) consulta = consulta.in('case_id', lote);
      const { count, error } = await consulta;
      if (error) throw new Error(error.message);
      return count ?? 0;
    }));
    return [status, contagensPorLote.reduce((soma, count) => soma + count, 0)] as const;
  }));
  const counts = Object.fromEntries(countsEntries) as Record<VisitStatus, number>;
  return { items, total, page, pageSize, counts };
}

export async function listVisitsByIds(
  ids: string[],
  filters: Omit<VisitListFilters, 'page' | 'pageSize'> = {},
): Promise<Visit[]> {
  if (ids.length === 0) return [];
  if (modoDemo) {
    const todas = await demo.demoListVisits(filters);
    return todas.filter((visita) => ids.includes(visita.id));
  }
  const organizationId = await orgId();
  const escopoEntrevistador = await escopoEntrevistadorDaSessao(organizationId);
  if (escopoEntrevistador.ehEntrevistador && !escopoEntrevistador.teamMemberId) return [];
  let consulta = exigirSupabase().from('visits')
    .select(JOIN_VISIT)
    .eq('organization_id', organizationId)
    .eq('case_item.organization_id', organizationId)
    .eq('case_item.citizen.organization_id', organizationId)
    .in('id', ids);
  if (filters.status && filters.status !== 'todos') consulta = consulta.eq('status', filters.status);
  if (escopoEntrevistador.ehEntrevistador && escopoEntrevistador.teamMemberId) {
    consulta = consulta.eq('interviewer_id', escopoEntrevistador.teamMemberId);
  } else if (filters.interviewer_id && filters.interviewer_id !== 'todos') {
    consulta = consulta.eq('interviewer_id', filters.interviewer_id);
  }
  if (filters.date) {
    consulta = consulta.eq('scheduled_date', filters.date);
  } else {
    if (filters.date_from) consulta = consulta.gte('scheduled_date', filters.date_from);
    if (filters.date_to) consulta = consulta.lte('scheduled_date', filters.date_to);
  }
  const { data, error } = await consulta.order('scheduled_date', { ascending: false })
    .order('scheduled_time', { ascending: false });
  if (error) throw new Error(error.message);
  const visitas = mapearVisitas((data ?? []) as unknown as (Visit & { result_item?: VisitResult | VisitResult[] | null | undefined })[]);
  const comEnderecos = await anexarEnderecoDasVisitas(visitas, organizationId);
  return comEnderecos.filter((visita) => {
    if (filters.neighborhood?.trim()) {
      const bairro = visita.case_item?.address?.neighborhood?.trim() ?? '';
      if (bairro.toLocaleLowerCase('pt-BR') !== filters.neighborhood.trim().toLocaleLowerCase('pt-BR')) return false;
    }
    if (!filters.search?.trim()) return true;
    const termo = filters.search.trim().toLocaleLowerCase('pt-BR');
    const cidadao = visita.case_item?.citizen;
    const texto = [cidadao?.full_name, cidadao?.cpf, cidadao?.mobile, cidadao?.phone, visita.case_item?.protocol]
      .filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
    return texto.includes(termo);
  });
}

export async function updateVisit(id: string, dados: Partial<Pick<Visit, 'status' | 'actual_date' | 'notes' | 'interviewer_id' | 'scheduled_date' | 'scheduled_time'>>): Promise<void> {
  if (modoDemo) return demo.demoUpdateVisit(id, dados);
  const sb = exigirSupabase();
  const org = await orgId();
  const { data: anterior, error: erroAnterior } = await sb.from('visits')
    .select('case_id, interviewer_id')
    .eq('id', id)
    .eq('organization_id', org)
    .maybeSingle();
  if (erroAnterior) throw erroAnterior;
  if (!anterior) throw new Error('Visita não encontrada nesta organização.');
  const operador = await exigirAcessoAVisita(org, anterior.interviewer_id);
  if (operador.tipo === 'entrevistador' && Object.prototype.hasOwnProperty.call(dados, 'interviewer_id')) {
    throw new Error('Entrevistadores não podem transferir visitas para outras pessoas.');
  }
  const { data, error } = await sb.from('visits')
    .update({ ...dados, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('organization_id', org)
    .select('case_id')
    .single();
  if (error) throw error;
  if (dados.status) {
    const { error: erroCaso } = await sb.from('service_cases')
      .update({ visit_status: dados.status })
      .eq('id', data.case_id)
      .eq('organization_id', org);
    if (erroCaso) throw erroCaso;
  }
}

export async function completeVisitWithResult(
  visitId: string,
  status: VisitStatus,
  result: string,
  notes: string | null,
  capture?: Partial<Pick<VisitResult, 'latitude' | 'longitude' | 'accuracy' | 'captured_at' | 'signature_base64' | 'signed_by_name' | 'signed_by_cpf'>>,
  requestId?: string,
): Promise<VisitResult> {
  if (modoDemo) return demo.demoRegisterVisitResult(visitId, result, notes);

  if (!result.trim()) throw new Error('Selecione o resultado da visita antes de concluir.');
  if (status === 'cancelado') throw new Error('Uma visita cancelada não pode receber resultado.');

  const sb = exigirSupabase();
  const org = await orgId();
  const captura = capture ?? {};
  const stableResultId = requestId || novoIdempotencyKey();
  const { data: visitaBruta, error: erroVisita } = await sb.from('visits')
    .select('id, case_id, status, actual_date, updated_at, interviewer_id')
    .eq('id', visitId)
    .eq('organization_id', org)
    .maybeSingle();
  if (erroVisita) throw erroVisita;
  if (!visitaBruta) throw new Error('Visita não encontrada ou inacessível nesta organização.');
  if (visitaBruta.status === 'cancelado') throw new Error('A visita já está cancelada e não pode receber resultado.');
  await exigirAcessoAVisita(org, visitaBruta.interviewer_id);
  const visitaAnterior = visitaBruta as Pick<Visit, 'id' | 'case_id' | 'status' | 'actual_date' | 'updated_at' | 'interviewer_id'>;

  const { data: casoBruto, error: erroCaso } = await sb.from('service_cases')
    .select('id, visit_status, result, result_detail')
    .eq('id', visitaAnterior.case_id)
    .eq('organization_id', org)
    .is('deleted_at', null)
    .maybeSingle();
  if (erroCaso) throw erroCaso;
  if (!casoBruto) throw new Error('O atendimento vinculado à visita não está acessível nesta organização.');
  const casoAnterior = casoBruto as Pick<ServiceCase, 'id' | 'visit_status' | 'result' | 'result_detail'>;

  // visit_results não contém organization_id: o join exige uma visita pertencente ao tenant ativo.
  const { data: resultadoBruto, error: erroResultado } = await sb.from('visit_results')
    .select('*, tenant:visits!inner(organization_id)')
    .eq('id', stableResultId)
    .eq('visit_id', visitId)
    .eq('tenant.organization_id', org)
    .maybeSingle();
  if (erroResultado) throw erroResultado;
  const resultadoAnterior = resultadoBruto as unknown as VisitResult | null;
  const atualizadoEm = new Date().toISOString();
  let resultadoSalvo: VisitResult | null = null;
  let resultadoCriadoId: string | null = null;

  const etapas: EtapaAtualizacao[] = [
    {
      nome: 'status da visita',
      executar: async () => {
        const { data, error } = await sb.from('visits')
          .update({ status, actual_date: atualizadoEm, updated_at: atualizadoEm })
          .eq('id', visitId)
          .eq('organization_id', org)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('A visita deixou de estar disponível antes da conclusão.');
      },
      reverter: async () => {
        const { error } = await sb.from('visits')
          .update({
            status: visitaAnterior.status,
            actual_date: visitaAnterior.actual_date,
            updated_at: visitaAnterior.updated_at,
          })
          .eq('id', visitId)
          .eq('organization_id', org);
        if (error) throw error;
      },
    },
    {
      nome: 'resultado, GPS e assinatura',
      executar: async () => {
        const dadosResultado = {
          result,
          notes,
          ...(captura.latitude !== undefined ? { latitude: captura.latitude } : {}),
          ...(captura.longitude !== undefined ? { longitude: captura.longitude } : {}),
          ...(captura.accuracy !== undefined ? { accuracy: captura.accuracy } : {}),
          ...(captura.captured_at !== undefined ? { captured_at: captura.captured_at } : {}),
          ...(captura.signature_base64 !== undefined ? { signature_base64: captura.signature_base64 } : {}),
          ...(captura.signed_by_name !== undefined ? { signed_by_name: captura.signed_by_name } : {}),
          ...(captura.signed_by_cpf !== undefined ? { signed_by_cpf: captura.signed_by_cpf } : {}),
        };
        if (resultadoAnterior) {
          const { data, error } = await sb.from('visit_results')
            .update(dadosResultado)
            .eq('id', resultadoAnterior.id)
            .eq('visit_id', visitId)
            .select('*')
            .single();
          if (error) throw error;
          resultadoSalvo = data as VisitResult;
        } else {
          // A ID estável permite localizar e atualizar o resultado se a resposta da rede se perder.
          resultadoCriadoId = stableResultId;
          const { data, error } = await sb.from('visit_results')
            .insert({ id: stableResultId, visit_id: visitId, ...dadosResultado })
            .select('*')
            .single();
          if (error) throw error;
          resultadoSalvo = data as VisitResult;
        }
      },
      reverter: async () => {
        if (resultadoAnterior) {
          const { error } = await sb.from('visit_results')
            .update({
              result: resultadoAnterior.result,
              notes: resultadoAnterior.notes,
              latitude: resultadoAnterior.latitude ?? null,
              longitude: resultadoAnterior.longitude ?? null,
              accuracy: resultadoAnterior.accuracy ?? null,
              captured_at: resultadoAnterior.captured_at ?? null,
              signature_base64: resultadoAnterior.signature_base64 ?? null,
              signed_by_name: resultadoAnterior.signed_by_name ?? null,
              signed_by_cpf: resultadoAnterior.signed_by_cpf ?? null,
            })
            .eq('id', resultadoAnterior.id)
            .eq('visit_id', visitId);
          if (error) throw error;
        } else if (resultadoCriadoId) {
          const { error } = await sb.from('visit_results')
            .delete()
            .eq('id', resultadoCriadoId)
            .eq('visit_id', visitId);
          if (error) throw error;
        }
      },
    },
    {
      nome: 'atendimento vinculado à visita',
      executar: async () => {
        const { data, error } = await sb.from('service_cases')
          .update({ visit_status: status, result, result_detail: notes })
          .eq('id', visitaAnterior.case_id)
          .eq('organization_id', org)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('O atendimento vinculado deixou de estar disponível nesta organização.');
      },
      reverter: async () => {
        const { error } = await sb.from('service_cases')
          .update({
            visit_status: casoAnterior.visit_status,
            result: casoAnterior.result,
            result_detail: casoAnterior.result_detail,
          })
          .eq('id', visitaAnterior.case_id)
          .eq('organization_id', org);
        if (error) throw error;
      },
    },
  ];

  await executarEtapasComRollback(etapas);
  if (!resultadoSalvo) {
    throw new Error('A conclusão não retornou o resultado gravado; atualize a visita antes de continuar.');
  }
  return resultadoSalvo;
}

export async function registerVisitResult(
  visitId: string,
  result: string,
  notes: string | null,
  capture?: Partial<Pick<VisitResult, 'latitude' | 'longitude' | 'accuracy' | 'captured_at' | 'signature_base64' | 'signed_by_name' | 'signed_by_cpf'>>,
  requestId?: string,
): Promise<VisitResult> {
  return completeVisitWithResult(visitId, 'realizado', result, notes, capture, requestId);
}

export async function listPending(): Promise<ServiceCase[]> {
  if (modoDemo) return demo.demoListPending();
  const organizationId = await orgId();
  const sb = exigirSupabase();
  const escopoEntrevistador = await escopoEntrevistadorDaSessao(organizationId);
  if (escopoEntrevistador.ehEntrevistador && !escopoEntrevistador.teamMemberId) return [];
  const casos: ServiceCase[] = [];
  const tamanhoPagina = 500;
  const statusAbertos: VisitStatus[] = ['agendado', 'pendente', 'reagendado', 'nao_realizado'];

  for (let inicio = 0; ; ) {
    let consulta = sb
      .from('service_cases')
      .select(JOIN_CASE, { count: 'exact' })
      .eq('organization_id', organizationId)
      .is('deleted_at', null)
      .in('visit_status', statusAbertos);
    if (escopoEntrevistador.ehEntrevistador && escopoEntrevistador.teamMemberId) {
      consulta = consulta.eq('assigned_to', escopoEntrevistador.teamMemberId);
    }
    const { data, error, count } = await consulta
      .order('appointment_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .range(inicio, inicio + tamanhoPagina - 1);
    if (error) throw new Error(error.message);

    const pagina = (data ?? []) as unknown as ServiceCase[];
    casos.push(...pagina);
    const total = count ?? inicio + pagina.length;
    if (pagina.length < tamanhoPagina || inicio + pagina.length >= total) break;
    inicio += pagina.length;
  }

  return anexarEnderecos(casos);
}

/* -------------------------------------------------------------- histórico -- */

export async function listCaseEvents(filters: { search?: string | undefined; case_id?: string | undefined; page?: number | undefined; page_size?: number  | undefined} = {}): Promise<Paginated<CaseEvent>> {
  if (modoDemo) return demo.demoListCaseEvents(filters);
  const sb = exigirSupabase();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = filters.page_size ?? 30;
  let consulta = sb.from('case_events').select('*, case_item:service_cases!case_events_case_id_fkey(id, protocol, case_type, citizen_id, citizen:citizens(full_name))', { count: 'exact' });
  if (filters.case_id) consulta = consulta.eq('case_id', filters.case_id);
  if (filters.search?.trim()) {
    const ids = await cidadaosPorBusca(filters.search.trim());
    const termo = filters.search.replace(/[%,()*]/g, ' ').trim();
    const ors = [`actor_name.ilike.%${termo}%`, `event_type.ilike.%${termo}%`];
    if (ids.length > 0) ors.push(`case_id.in.(${ids.join(',')})`);
    consulta = consulta.or(ors.join(','));
  }
  const inicio = (page - 1) * pageSize;
  const { data, error, count } = await consulta.order('created_at', { ascending: false }).range(inicio, inicio + pageSize - 1);
  if (error) throw new Error(error.message);
  return { items: (data ?? []) as unknown as CaseEvent[], total: count ?? 0, page, page_size: pageSize };
}

export async function listAuditLogs(): Promise<AuditLog[]> {
  if (modoDemo) return demo.demoListAuditLogs();
  const { data, error } = await exigirSupabase().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []) as AuditLog[];
}

/* ---------------------------------------------------------------- buscas --- */

export async function globalSearch(term: string) {
  if (modoDemo) return demo.demoGlobalSearch(term);
  const [citizens, cases] = await Promise.all([
    listCitizens(term, 1, 5),
    listCases({ search: term, page: 1, page_size: 5 }),
  ]);
  return { citizens: citizens.items, cases: cases.items };
}

export async function findDuplicates(cpf: string, fullName: string, birthDate: string | null): Promise<DuplicateMatch[]> {
  if (modoDemo) return demo.demoFindDuplicates(cpf, fullName, birthDate);
  const { data, error } = await exigirSupabase().rpc('fn_find_duplicates', {
    p_cpf: cpf || null,
    p_full_name: fullName || null,
    p_birth: birthDate || null,
  });
  if (error) return [];
  return ((data ?? []) as { kind: string; id: string; label: string }[]).map((r) => ({
    kind: r.kind === 'citizen_cpf' ? 'citizen_cpf' : 'citizen_nome_nascimento',
    id: r.id,
    label: r.label,
  }));
}

/* --------------------------------------------------------- configurações --- */

export async function listLookups(category?: string | undefined, onlyActive = true): Promise<LookupOption[]> {
  if (modoDemo) return demo.demoListLookups(category, onlyActive);
  let consulta = exigirSupabase().from('lookup_options').select('*');
  if (onlyActive) consulta = consulta.eq('active', true);
  if (category) consulta = consulta.eq('category', category);
  const { data, error } = await consulta.order('sort_order');
  if (error) throw new Error(error.message);
  return (data ?? []) as LookupOption[];
}

export async function createLookup(dados: { category: string; label: string; value?: string | undefined; sort_order?: number  | undefined}): Promise<LookupOption> {
  if (modoDemo) return demo.demoCreateLookup(dados);
  const sb = exigirSupabase();
  const org = await orgId();
  const { data, error } = await sb
    .from('lookup_options')
    .insert({
      organization_id: org,
      category: dados.category,
      label: dados.label.trim(),
      value: (dados.value || dados.label).trim().toUpperCase().replace(/\s+/g, '_'),
      sort_order: dados.sort_order ?? 99,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as LookupOption;
}

export async function updateLookup(id: string, dados: Partial<Pick<LookupOption, 'label' | 'value' | 'sort_order' | 'active'>>): Promise<void> {
  if (modoDemo) return demo.demoUpdateLookup(id, dados);
  const { error } = await exigirSupabase().from('lookup_options').update(dados).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveOrganizationSettings(
  category: string,
  settings: { key: string; value: string }[],
): Promise<void> {
  if (modoDemo) return demo.demoSaveOrganizationSettings(category, settings);
  const sb = exigirSupabase();
  const organizationId = await orgId();

  for (const setting of settings) {
    const { data: existing, error: findError } = await sb.from('lookup_options')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('category', category)
      .eq('label', setting.key)
      .maybeSingle();
    if (findError) throw new Error(findError.message);

    if (existing?.id) {
      const { error } = await sb.from('lookup_options')
        .update({ value: setting.value, active: true })
        .eq('id', existing.id)
        .eq('organization_id', organizationId);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from('lookup_options').insert({
        organization_id: organizationId,
        category,
        label: setting.key,
        value: setting.value,
        sort_order: 0,
        active: true,
      });
      if (error) throw new Error(error.message);
    }
  }
}

export async function setLookupOptionActive(category: string, label: string, active: boolean): Promise<void> {
  if (modoDemo) return demo.demoSetLookupOptionActive(category, label, active);
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const nome = label.trim().toUpperCase();
  const { data: existing, error: findError } = await sb.from('lookup_options')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('category', category)
    .eq('label', nome)
    .maybeSingle();
  if (findError) throw new Error(findError.message);

  if (existing?.id) {
    const { error } = await sb.from('lookup_options')
      .update({ active })
      .eq('id', existing.id)
      .eq('organization_id', organizationId);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await sb.from('lookup_options').insert({
    organization_id: organizationId,
    category,
    label: nome,
    value: nome.replace(/\s+/g, '_'),
    sort_order: 99,
    active,
  });
  if (error) throw new Error(error.message);
}

export async function listReferenceYears(): Promise<ReferenceYear[]> {
  if (modoDemo) return demo.demoListReferenceYears();
  const { data, error } = await exigirSupabase().from('reference_years').select('*').order('year', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ReferenceYear[];
}

export async function createReferenceYear(year: number, label?: string): Promise<ReferenceYear> {
  if (modoDemo) return demo.demoCreateReferenceYear(year, label);
  const sb = exigirSupabase();
  const org = await orgId();
  const { data, error } = await sb.from('reference_years').insert({ organization_id: org, year, label: label || `Exercício ${year}` }).select('*').single();
  if (error) throw new Error(error.message);
  return data as ReferenceYear;
}

export async function updateReferenceYear(id: string, dados: Partial<Pick<ReferenceYear, 'label' | 'active'>>): Promise<void> {
  if (modoDemo) return demo.demoUpdateReferenceYear(id, dados);
  const { error } = await exigirSupabase().from('reference_years').update(dados).eq('id', id);
  if (error) throw new Error(error.message);
}

/** Atualiza apenas os dados institucionais editáveis da organização do perfil autenticado. */
/** Atualiza apenas nome e sigla da organização resolvida pelo perfil autenticado. */
export async function updateOrganization(
  dados: Pick<Organization, 'name' | 'acronym'> & Partial<Pick<Organization, 'prefeitura_cnpj' | 'social_assistance_fund_name' | 'cadunico_total_families' | 'cadunico_manager_name' | 'social_assistance_secretary_name'>>,
): Promise<void> {
  const nome = dados.name.trim();
  if (!nome) throw new Error('Informe o nome do órgão ou secretaria.');

  const valores = {
    name: nome,
    acronym: dados.acronym?.trim() || null,
    ...(dados.prefeitura_cnpj !== undefined ? { prefeitura_cnpj: (dados.prefeitura_cnpj ?? '').trim() || null } : {}),
    ...(dados.social_assistance_fund_name !== undefined ? { social_assistance_fund_name: (dados.social_assistance_fund_name ?? '').trim() || null } : {}),
    ...(dados.cadunico_total_families !== undefined ? { cadunico_total_families: dados.cadunico_total_families } : {}),
    ...(dados.cadunico_manager_name !== undefined ? { cadunico_manager_name: (dados.cadunico_manager_name ?? '').trim() || null } : {}),
    ...(dados.social_assistance_secretary_name !== undefined ? { social_assistance_secretary_name: (dados.social_assistance_secretary_name ?? '').trim() || null } : {}),
  };

  if (modoDemo) {
    demo.demoUpdateOrganization({ name: valores.name, acronym: valores.acronym });
    return;
  }

  const organizationId = await orgId();
  const { error } = await exigirSupabase()
    .from('organizations')
    .update(valores)
    .eq('id', organizationId);
  if (error) throw new Error(error.message);
}

export type OrganizationLicenseSummary = {
  plan_name: string;
  max_users: number;
  active_users: number;
};

/** Retorna apenas o nome do plano, teto contratado e consumo da própria organização. */
export async function getMyOrganizationLicenseSummary(): Promise<OrganizationLicenseSummary> {
  if (modoDemo) {
    const organization = demo.demoGetOrganization();
    const activeUsers = demo.demoListUsers().filter((user) => user.active).length;
    return {
      plan_name: organization.plan_name ?? 'Padrão',
      max_users: organization.max_users ?? 10,
      active_users: activeUsers,
    };
  }

  const sb = exigirSupabase();
  const organizationId = await orgId();
  const [{ data: commercial, error: commercialError }, { count, error: usersError }] = await Promise.all([
    sb.rpc('fn_admin_current_org_commercial'),
    sb.from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('active', true),
  ]);

  const organization = commercial?.[0];
  if (commercialError || !organization) {
    throw new Error('Não foi possível carregar o plano contratado da organização.');
  }
  if (usersError) {
    throw new Error('Não foi possível consultar o consumo de licenças da organização.');
  }

  return {
    plan_name: organization.plan_name,
    max_users: organization.max_users,
    active_users: count ?? 0,
  };
}

export async function getOrganization(): Promise<Organization> {
  if (modoDemo) return demo.demoGetOrganization();
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const { data, error } = await sb.from('organizations').select('id, name, acronym, city, state, slug, status, is_template, logo_url, prefeitura_cnpj, social_assistance_fund_name, cadunico_total_families, cadunico_manager_name, social_assistance_secretary_name, created_at').eq('id', organizationId).single();
  if (error) throw new Error(error.message);
  return data as Organization;
}

export async function getCadUnicoValidityCounts() {
  if (modoDemo) {
    const demoCitizens = demo.demoListCitizens('', 1, 10000).items.filter((citizen) => citizen.active && !citizen.deleted_at);
    return distributeCadUnicoValidity(demoCitizens.map((citizen) => citizen.cadunico_last_updated_at));
  }
  const organizationId = await orgId();
  const sb = exigirSupabase();
  const citizens = await carregarTodasAsPaginas((inicio, fim) => sb.from('citizens')
    .select('cadunico_last_updated_at')
    .eq('organization_id', organizationId)
    .eq('active', true)
    .is('deleted_at', null)
    .range(inicio, fim));
  return distributeCadUnicoValidity(citizens.map((citizen) => citizen.cadunico_last_updated_at));
}

/** Atualiza somente o brasão da organização vinculada ao perfil autenticado. */
export async function updateOrganizationLogo(logoUrl: string | null): Promise<void> {
  if (modoDemo) throw new Error('A personalização do brasão está disponível na organização conectada.');
  const valor = logoUrl?.trim() || null;
  if (valor && !isSafeOrganizationLogoUrl(valor)) {
    throw new Error('Informe uma URL HTTPS válida ou uma imagem raster de até 150 KB para o brasão.');
  }
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const { error } = await sb.from('organizations').update({ logo_url: valor }).eq('id', organizationId);
  if (error) throw new Error(error.message);
}


async function carregarTodasAsPaginas<T>(carregar: (inicio: number, fim: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const todos: T[] = [];
  const tamanho = 1000;
  for (let inicio = 0; ; inicio += tamanho) {
    const { data, error } = await carregar(inicio, inicio + tamanho - 1);
    if (error) throw new Error(error.message);
    const pagina = data ?? [];
    todos.push(...pagina);
    if (pagina.length < tamanho) return todos;
  }
}

export async function exportOrganizationBackup(): Promise<{ filename: string; backup: Record<string, unknown> }> {
  if (modoDemo) throw new Error('O backup municipal completo está disponível somente na organização conectada.');
  const sb = exigirSupabase();
  const organizationId = await orgId();
  const [citizens, addresses, dependents, cases, appointments, visits, visitResults, auditLogs] = await Promise.all([
    carregarTodasAsPaginas((a, b) => sb.from('citizens').select('*').eq('organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('citizen_addresses').select('*, citizen:citizens!inner(organization_id)').eq('citizen.organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('citizen_dependents').select('*').eq('organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('service_cases').select('*').eq('organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('appointments').select('*').eq('organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('visits').select('*').eq('organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('visit_results').select('*, visit:visits!inner(organization_id)').eq('visit.organization_id', organizationId).range(a, b)),
    carregarTodasAsPaginas((a, b) => sb.from('audit_logs').select('*').eq('organization_id', organizationId).range(a, b)),
  ]);
  const organization = await getOrganization();
  const slug = (organization.acronym || organization.slug || 'municipio').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const filename = 'backup-cadvisita-' + slug + '-' + new Date().toISOString().slice(0, 10) + '.json';
  const backup = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    organization: { id: organization.id, name: organization.name, acronym: organization.acronym, city: organization.city, state: organization.state },
    data: { citizens, citizen_addresses: addresses, citizen_dependents: dependents, service_cases: cases, appointments, visits, visit_results: visitResults, audit_logs: auditLogs },
  };
  const recordCount = citizens.length + addresses.length + dependents.length + cases.length + appointments.length + visits.length + visitResults.length + auditLogs.length;
  const { error: auditError } = await sb.rpc('fn_log_organization_backup_export', { p_organization_id: organizationId, p_file_name: filename, p_record_count: recordCount });
  if (auditError) throw new Error('Não foi possível registrar a exportação na auditoria: ' + auditError.message);
  return { filename, backup };
}

/* ------------------------------------------------------------ importação --- */

export async function listImportBatches(): Promise<ImportBatch[]> {
  if (modoDemo) return demo.demoListImportBatches();
  const { data, error } = await exigirSupabase().from('import_batches').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ImportBatch[];
}

async function uuidDeterministicoImportacao(chave: string): Promise<string> {
  const cryptoSeguro = globalThis.crypto?.subtle;
  if (!cryptoSeguro) throw new Error('Este navegador não oferece criptografia segura para uma importação idempotente.');
  const digest = await cryptoSeguro.digest('SHA-256', new TextEncoder().encode(chave));
  const bytes = Array.from(new Uint8Array(digest).slice(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

interface CandidatoEquipeLegada {
  nome: string;
  papeis: Set<PapelEquipeLegada>;
  qualificacoes: Set<string>;
}

async function garantirEquipeLegada(
  sb: ReturnType<typeof exigirSupabase>,
  org: string,
  linhas: ImportPreviewRow[],
): Promise<{ porChave: Map<string, TeamMember>; criados: number }> {
  const candidatos = new Map<string, CandidatoEquipeLegada>();
  const adicionar = (valor: string, papel: PapelEquipeLegada) => {
    for (const pessoa of extrairPessoasEquipeLegada(valor, papel)) {
      const atual = candidatos.get(pessoa.chave) ?? {
        nome: pessoa.nome,
        papeis: new Set<PapelEquipeLegada>(),
        qualificacoes: new Set<string>(),
      };
      atual.papeis.add(papel);
      if (pessoa.qualificacao) atual.qualificacoes.add(pessoa.qualificacao);
      candidatos.set(pessoa.chave, atual);
    }
  };
  for (const linha of linhas) {
    adicionar(linha.interviewer_name, 'entrevistador');
    adicionar(linha.reception_name, 'recepcao');
  }

  const { data: membrosAtuais, error: erroEquipe } = await sb
    .from('team_members')
    .select('*')
    .eq('organization_id', org)
    .order('full_name');
  if (erroEquipe) throw new Error(`Não foi possível conferir a equipe atual de Oriximiná: ${erroEquipe.message}`);

  const porChave = new Map<string, TeamMember>();
  for (const membro of (membrosAtuais ?? []) as TeamMember[]) {
    const chave = normalizarChaveEquipeLegada(membro.full_name);
    if (chave && !porChave.has(chave)) porChave.set(chave, membro);
  }

  let criados = 0;
  for (const [chave, candidato] of candidatos) {
    if (porChave.has(chave)) continue;
    const id = await uuidDeterministicoImportacao(`cadvisita: equipe legada:${org}:${chave}`);
    const payload = {
      id,
      organization_id: org,
      full_name: candidato.nome,
      role_title: tituloCargoEquipeLegada(candidato.papeis, candidato.qualificacoes),
      active: true,
    };
    const { data: criado, error: erroCriacao } = await sb
      .from('team_members')
      .insert(payload)
      .select('*')
      .single();

    if (erroCriacao || !criado) {
      // Uma segunda tentativa deve reutilizar o membro criado antes da interrupção.
      const { data: recuperado, error: erroRecuperacao } = await sb
        .from('team_members')
        .select('*')
        .eq('organization_id', org)
        .eq('id', id)
        .maybeSingle();
      if (erroRecuperacao || !recuperado) {
        const { data: porNome, error: erroPorNome } = await sb
          .from('team_members')
          .select('*')
          .eq('organization_id', org)
          .eq('full_name', candidato.nome)
          .maybeSingle();
        if (erroPorNome || !porNome) {
          throw new Error(`Não foi possível criar o membro da equipe ${candidato.nome}; confira a permissão de gestão da equipe.`);
        }
        porChave.set(chave, porNome as TeamMember);
      } else {
        porChave.set(chave, recuperado as TeamMember);
      }
      continue;
    }
    porChave.set(chave, criado as TeamMember);
    criados += 1;
  }

  return { porChave, criados };
}

function pessoasDaLinha(linha: ImportPreviewRow, papel: PapelEquipeLegada): string[] {
  const valor = papel === 'entrevistador' ? linha.interviewer_name : linha.reception_name;
  return extrairPessoasEquipeLegada(valor, papel).map((pessoa) => pessoa.chave);
}

function observacaoComEquipeLegada(linha: ImportPreviewRow): string {
  const partes = [linha.observation?.trim() ?? ''];
  const entrevistadores = extrairPessoasEquipeLegada(linha.interviewer_name, 'entrevistador');
  const recepcionistas = extrairPessoasEquipeLegada(linha.reception_name, 'recepcao');

  if (entrevistadores.length > 1) {
    partes.push(`Equipe de entrevistadores registrada na planilha: ${linha.interviewer_name}`);
  }
  if (linha.interviewer_name.trim() && entrevistadores.length === 0) {
    partes.push(`Nome de entrevistador não identificado automaticamente; conferir: ${linha.interviewer_name.slice(0, 300)}`);
  }
  if (recepcionistas.length > 1) {
    partes.push(`Equipe de recepção registrada na planilha: ${linha.reception_name}`);
  }
  if (linha.reception_name.trim() && recepcionistas.length === 0) {
    partes.push(`Campo de recepção não reconhecido como nome de pessoa; conferir: ${linha.reception_name.slice(0, 300)}`);
  }

  return partes.filter(Boolean).join('\\n');
}

async function salvarCidadaoDaImportacao(
  sb: ReturnType<typeof exigirSupabase>,
  org: string,
  linha: ImportPreviewRow,
  municipio: { city: string | null; state: string | null },
): Promise<{ id: string; nomeAtual: string; enderecoDivergente: string }> {
  const cpf = linha.cpf && cpfValido(linha.cpf) ? somenteDigitos(linha.cpf) : '';
  const nomeOrigem = linha.full_name.trim().toLocaleUpperCase('pt-BR');
  const chaveCidadao = cpf
    ? 'cpf:' + cpf
    : 'operacao:' + linha.case_type + ':' + linha.legacy_id;
  const citizenId = await uuidDeterministicoImportacao('cadvisita: cidadao:' + org + ':' + chaveCidadao);

  type CidadaoImportado = {
    id: string;
    full_name: string;
    cpf: string | null;
    nis: string | null;
    birth_date: string | null;
    phone: string | null;
    mobile: string | null;
    deleted_at: string | null;
  };
  let cidad: CidadaoImportado | null = null;

  if (cpf) {
    const { data, error } = await sb.from('citizens')
      .select('id, full_name, cpf, nis, birth_date, phone, mobile, deleted_at')
      .eq('organization_id', org)
      .eq('cpf', cpf)
      .maybeSingle();
    if (error) throw new Error('Não foi possível localizar o cidadão pelo CPF: ' + error.message);
    cidad = data as CidadaoImportado | null;
  }

  // Sem CPF, só reutiliza um cadastro quando nome e nascimento identificam um único cidadão.
  // Se houver ambiguidade (ou faltar nascimento), cria um registro próprio para a operação.
  if (!cidad && !cpf && linha.birth_date) {
    const { data: candidatos, error } = await sb.from('citizens')
      .select('id, full_name, cpf, nis, birth_date, phone, mobile, deleted_at')
      .eq('organization_id', org)
      .eq('full_name', nomeOrigem)
      .eq('birth_date', linha.birth_date)
      .is('deleted_at', null)
      .limit(2);
    if (error) throw new Error('Não foi possível comparar cidadão sem CPF: ' + error.message);
    if ((candidatos ?? []).length === 1) cidad = candidatos?.[0] as CidadaoImportado;
  }

  if (!cidad) {
    const { data, error } = await sb.from('citizens')
      .select('id, full_name, cpf, nis, birth_date, phone, mobile, deleted_at')
      .eq('organization_id', org)
      .eq('id', citizenId)
      .maybeSingle();
    if (error) throw new Error('Não foi possível conferir o cidadão da importação: ' + error.message);
    cidad = data as CidadaoImportado | null;
  }

  if (cidad?.deleted_at) {
    throw new Error('O CPF ou identificador corresponde a um cidadão excluído; revisão administrativa necessária.');
  }

  if (!cidad) {
    const payload = {
      id: citizenId,
      organization_id: org,
      full_name: nomeOrigem,
      cpf: cpf || null,
      nis: linha.nis || null,
      birth_date: linha.birth_date || null,
      mobile: linha.mobile || null,
    };
    const { data, error } = await sb.from('citizens')
      .insert(payload)
      .select('id, full_name, cpf, nis, birth_date, phone, mobile, deleted_at')
      .single();
    if (error || !data) {
      // Recupera uma criação confirmada mesmo se a resposta da rede foi interrompida.
      const consultaRecuperacao = cpf
        ? sb.from('citizens').select('id, full_name, cpf, nis, birth_date, phone, mobile, deleted_at').eq('organization_id', org).eq('cpf', cpf).maybeSingle()
        : sb.from('citizens').select('id, full_name, cpf, nis, birth_date, phone, mobile, deleted_at').eq('organization_id', org).eq('id', citizenId).maybeSingle();
      const { data: recuperado, error: erroRecuperacao } = await consultaRecuperacao;
      if (erroRecuperacao || !recuperado) {
        throw new Error('Não foi possível cadastrar o cidadão disponível na linha importada.');
      }
      cidad = recuperado as CidadaoImportado;
    } else {
      cidad = data as CidadaoImportado;
    }
  }

  if (!cidad) throw new Error('O cidadão não retornou identificador após a gravação.');

  const atualizacaoCidadao: Record<string, string> = {};
  if (!cidad.nis && linha.nis) atualizacaoCidadao['nis'] = linha.nis;
  if (!cidad.birth_date && linha.birth_date) atualizacaoCidadao['birth_date'] = linha.birth_date;
  if (!cidad.mobile && linha.mobile) atualizacaoCidadao['mobile'] = linha.mobile;
  // Telefone fixo e campos ausentes da origem nunca são apagados.
  if (Object.keys(atualizacaoCidadao).length > 0) {
    const { error } = await sb.from('citizens')
      .update(atualizacaoCidadao)
      .eq('id', cidad.id)
      .eq('organization_id', org);
    if (error) throw new Error('Não foi possível complementar os dados vazios do cidadão: ' + error.message);
  }

  let enderecoDivergente = '';
  const temEndereco = Boolean(linha.neighborhood || linha.street_type || linha.street || linha.number);
  if (temEndereco) {
    const { data: enderecoAtual, error: erroEndereco } = await sb.from('citizen_addresses')
      .select('id, neighborhood, street_type, street, number')
      .eq('citizen_id', cidad.id)
      .eq('is_current', true)
      .limit(1)
      .maybeSingle();
    if (erroEndereco) throw new Error('Não foi possível conferir o endereço atual do cidadão: ' + erroEndereco.message);

    if (enderecoAtual) {
      const atualizacaoEndereco: Record<string, string> = {};
      if (!enderecoAtual.neighborhood && linha.neighborhood) atualizacaoEndereco['neighborhood'] = linha.neighborhood;
      if (!enderecoAtual.street_type && linha.street_type) atualizacaoEndereco['street_type'] = linha.street_type;
      if (!enderecoAtual.street && linha.street) atualizacaoEndereco['street'] = linha.street;
      if (!enderecoAtual.number && linha.number) atualizacaoEndereco['number'] = linha.number;

      const camposDivergentes = [
        ['bairro', enderecoAtual.neighborhood, linha.neighborhood],
        ['tipo de logradouro', enderecoAtual.street_type, linha.street_type],
        ['logradouro', enderecoAtual.street, linha.street],
        ['número', enderecoAtual.number, linha.number],
      ].filter((item) => Boolean(item[1]) && Boolean(item[2]) && String(item[1]).trim().toLocaleUpperCase('pt-BR') !== String(item[2]).trim().toLocaleUpperCase('pt-BR'));
      if (camposDivergentes.length > 0) {
        enderecoDivergente = 'Endereço informado na planilha antiga: ' +
          [linha.street_type, linha.street, linha.number, linha.neighborhood].filter(Boolean).join(' ') +
          '. O endereço atual do cadastro foi preservado.';
      }

      if (Object.keys(atualizacaoEndereco).length > 0) {
        const { error } = await sb.from('citizen_addresses').update(atualizacaoEndereco)
          .eq('id', enderecoAtual.id)
          .eq('citizen_id', cidad.id);
        if (error) throw new Error('Não foi possível complementar o endereço vazio do cidadão: ' + error.message);
      }
    } else {
      const addressId = await uuidDeterministicoImportacao('cadvisita: endereco legado:' + org + ':' + cidad.id);
      const { data: enderecoExistente, error: erroExistente } = await sb.from('citizen_addresses')
        .select('id')
        .eq('id', addressId)
        .eq('citizen_id', cidad.id)
        .maybeSingle();
      if (erroExistente) throw new Error('Não foi possível conferir o endereço anterior do cidadão: ' + erroExistente.message);
      if (!enderecoExistente) {
        const { error } = await sb.from('citizen_addresses').insert({
          id: addressId,
          citizen_id: cidad.id,
          neighborhood: linha.neighborhood || null,
          street_type: linha.street_type || null,
          street: linha.street || null,
          number: linha.number || null,
          city: municipio.city,
          state: municipio.state,
          is_current: true,
        });
        if (error) throw new Error('Não foi possível gravar o endereço disponível do cidadão: ' + error.message);
      }
    }
  }

  return { id: cidad.id, nomeAtual: cidad.full_name, enderecoDivergente };
}
export async function importRows(linhas: ImportPreviewRow[], filename: string, importedBy: string): Promise<ImportBatch> {
  if (modoDemo) return demo.demoImportRows(linhas, filename, importedBy);
  const sb = exigirSupabase();
  const org = await orgId();
  let imported = 0;
  let duplicates = 0;
  let errors = 0;
  const falhas: { linha: number; etapa: string }[] = [];

  // Os membros antigos entram como equipe operacional, sem criar perfis, senhas ou contas de acesso.
  const equipe = await garantirEquipeLegada(sb, org, linhas.filter((linha) => linha.valid));
  const { data: anos, error: erroAnos } = await sb.from('reference_years')
    .select('id, year')
    .eq('organization_id', org);
  if (erroAnos) throw new Error(`Não foi possível conferir os exercícios de referência do município: ${erroAnos.message}`);
  const referenciaPorAno = new Map<number, string>();
  for (const ano of (anos ?? []) as { id: string; year: number }[]) referenciaPorAno.set(Number(ano.year), ano.id);
  const { data: dadosMunicipio, error: erroMunicipio } = await sb.from('organizations').select('city, state').eq('id', org).maybeSingle();
  if (erroMunicipio || !dadosMunicipio) throw new Error('Não foi possível identificar o município da importação.');
  const municipio = {
    city: (dadosMunicipio?.city as string | null | undefined) ?? null,
    state: (dadosMunicipio?.state as string | null | undefined) ?? null,
  };

  const { data: batch, error: erroBatch } = await sb
    .from('import_batches')
    .insert({ organization_id: org, filename, status: 'processando', total_rows: linhas.length })
    .select('*')
    .single();
  if (erroBatch || !batch) throw new Error(erroBatch?.message ?? 'Não foi possível iniciar o lote de importação.');

  for (const linha of linhas) {
    if (!linha.valid) {
      errors += 1;
      falhas.push({ linha: linha.row, etapa: 'validacao_nome_ou_identificador_legado' });
      continue;
    }

    let etapa = 'identificador_estavel';
    try {
      const caseId = await uuidDeterministicoImportacao(
        `cadvisita: atendimento legado:${org}:${linha.case_type}:${linha.legacy_id}`,
      );
      const { data: casoPorId, error: erroCasoPorId } = await sb.from('service_cases')
        .select('id, citizen_id, legacy_id, origin, deleted_at')
        .eq('organization_id', org)
        .eq('id', caseId)
        .maybeSingle();
      if (erroCasoPorId) throw erroCasoPorId;

      if (!casoPorId) {
        etapa = 'verificacao_duplicidade';
        const { data: casoPorLegado, error: erroCasoPorLegado } = await sb.from('service_cases')
          .select('id, deleted_at')
          .eq('organization_id', org)
          .eq('legacy_id', linha.legacy_id)
          .eq('case_type', linha.case_type)
          .limit(1)
          .maybeSingle();
        if (erroCasoPorLegado) throw erroCasoPorLegado;
        if (casoPorLegado) {
          if (casoPorLegado.deleted_at) {
            errors += 1;
            falhas.push({ linha: linha.row, etapa: 'registro_legado_excluido_revisao' });
          } else {
            duplicates += 1;
          }
          continue;
        }
      } else {
        if (casoPorId.deleted_at) throw new Error('O atendimento criado por esta chave foi excluído; revisão administrativa necessária.');
        if (casoPorId.legacy_id && casoPorId.legacy_id !== linha.legacy_id) {
          throw new Error('A chave estável já pertence a outra operação legada.');
        }
      }

      etapa = 'cidadao_endereco';
      const cidadao = casoPorId?.citizen_id
        ? null
        : await salvarCidadaoDaImportacao(sb, org, linha, municipio);
      const citizenId = casoPorId?.citizen_id ?? cidadao?.id;
      if (!citizenId) throw new Error('Não foi possível identificar o cidadão da linha importada.');

      const nomeEntrevistador = pessoasDaLinha(linha, 'entrevistador')[0];
      const nomeRecepcao = pessoasDaLinha(linha, 'recepcao')[0];
      const entrevistador = nomeEntrevistador ? equipe.porChave.get(nomeEntrevistador) : undefined;
      const recepcao = nomeRecepcao ? equipe.porChave.get(nomeRecepcao) : undefined;
      const observacao = [
        observacaoComEquipeLegada(linha),
        cidadao && normalizarChaveEquipeLegada(cidadao.nomeAtual) !== normalizarChaveEquipeLegada(linha.full_name)
          ? 'Nome registrado na planilha antiga: ' + linha.full_name + '. O nome atual do cidadão foi preservado.'
          : '',
        cidadao?.enderecoDivergente ?? '',
      ].filter(Boolean).join('\n');
      const dataReferencia = linha.appointment_date || linha.visit_date?.slice(0, 10) || '';
      const anoReferencia = dataReferencia ? Number(dataReferencia.slice(0, 4)) : null;
      const referenceYearId = anoReferencia ? referenciaPorAno.get(anoReferencia) ?? null : null;

      if (!casoPorId) {
        etapa = 'atendimento_agendamento_visita_atomicos';
        const { data: idCriado, error: erroCriacaoAtomica } = await sb.rpc('fn_create_service_case_bundle', {
          p_request_id: caseId,
          p_case_type: linha.case_type,
          p_citizen_id: citizenId,
          p_reference_year_id: referenceYearId,
          p_appointment_date: linha.appointment_date || null,
          p_appointment_time: linha.appointment_time || null,
          p_situation: linha.situation || null,
          p_visit_status: linha.visit_status,
          p_observation: observacao || null,
          // O RPC transforma qualquer resultado em "realizado". O resultado é gravado
          // depois, para não converter pendências antigas em visitas concluídas.
          p_result: null,
          p_result_detail: null,
          p_assigned_to: entrevistador?.id ?? null,
          p_reception_id: recepcao?.id ?? null,
          p_origin: 'importacao',
        });
        if (erroCriacaoAtomica) throw erroCriacaoAtomica;
        if (!idCriado) throw new Error('O atendimento atômico não retornou identificador.');
      }

      etapa = 'vinculos_e_status';
      const [{ data: agendamento, error: erroAgendamento }, { data: visita, error: erroVisita }] = await Promise.all([
        sb.from('appointments').select('id')
          .eq('organization_id', org)
          .eq('case_id', caseId)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
        sb.from('visits').select('id')
          .eq('organization_id', org)
          .eq('case_id', caseId)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);
      if (erroAgendamento) throw erroAgendamento;
      if (erroVisita) throw erroVisita;
      if (!agendamento?.id || !visita?.id) {
        throw new Error('Atendimento legado incompleto: falta o agendamento ou a visita vinculada. Não foi criada uma segunda operação.');
      }

      etapa = 'marcacao_do_atendimento';
      const atualizacaoCaso: Record<string, string | null> = {
        legacy_id: linha.legacy_id,
        origin: 'importacao',
        visit_status: linha.visit_status,
      };
      if (entrevistador) atualizacaoCaso['assigned_to'] = entrevistador.id;
      if (recepcao) atualizacaoCaso['reception_id'] = recepcao.id;
      if (linha.visit_status === 'realizado' && linha.result) {
        atualizacaoCaso['result'] = linha.result;
        atualizacaoCaso['result_detail'] = linha.result_detail || null;
      }
      const { error: erroAtualizarCaso } = await sb.from('service_cases').update(atualizacaoCaso)
        .eq('id', caseId)
        .eq('organization_id', org);
      if (erroAtualizarCaso) throw erroAtualizarCaso;

      etapa = 'sincronizacao_do_agendamento';
      const statusAgendamento = linha.visit_status === 'realizado'
        ? 'realizado'
        : linha.visit_status === 'reagendado'
          ? 'reagendado'
          : linha.visit_status === 'cancelado'
            ? 'cancelado'
            : 'agendado';
      const { error: erroAtualizarAgendamento } = await sb.from('appointments')
        .update({ status: statusAgendamento })
        .eq('id', agendamento.id)
        .eq('organization_id', org)
        .eq('case_id', caseId);
      if (erroAtualizarAgendamento) throw erroAtualizarAgendamento;

      etapa = 'sincronizacao_da_visita';
      const atualizacaoVisita: Record<string, string | null> = {
        status: linha.visit_status,
      };
      if (linha.visit_date) atualizacaoVisita['actual_date'] = linha.visit_date;
      if (entrevistador) atualizacaoVisita['interviewer_id'] = entrevistador.id;
      const { error: erroAtualizarVisita } = await sb.from('visits')
        .update(atualizacaoVisita)
        .eq('id', visita.id)
        .eq('organization_id', org)
        .eq('case_id', caseId);
      if (erroAtualizarVisita) throw erroAtualizarVisita;

      if (linha.visit_status === 'realizado' && linha.result) {
        etapa = 'resultado_da_visita';
        const { data: resultadoExistente, error: erroResultadoExistente } = await sb.from('visit_results')
          .select('id')
          .eq('visit_id', visita.id)
          .limit(1)
          .maybeSingle();
        if (erroResultadoExistente) throw erroResultadoExistente;
        if (!resultadoExistente) {
          const resultId = await uuidDeterministicoImportacao(`cadvisita: resultado legado:${org}:${caseId}`);
          const { error: erroResultado } = await sb.from('visit_results').insert({
            id: resultId,
            visit_id: visita.id,
            result: linha.result,
            notes: linha.result_detail || null,
          });
          if (erroResultado) throw erroResultado;
        }
      }

      imported += 1;
    } catch {
      errors += 1;
      falhas.push({ linha: linha.row, etapa });
    }
  }

  const { data: final, error: erroFinal } = await sb
    .from('import_batches')
    .update({
      status: errors === linhas.length && linhas.length > 0 ? 'erro' : errors > 0 ? 'aguardando_revisao' : 'concluida',
      imported_rows: imported,
      duplicate_rows: duplicates,
      error_rows: errors,
      summary: {
        importado_por: importedBy,
        membros_equipe_criados: equipe.criados,
        pendencias_sem_data: linhas.filter((linha) => linha.valid && linha.visit_status !== 'realizado' && !linha.appointment_date).length,
        visitas_agendadas_ou_reagendadas_com_data: linhas.filter((linha) => linha.valid && (linha.visit_status === 'agendado' || linha.visit_status === 'reagendado') && Boolean(linha.appointment_date)).length,
        falhas,
      },
      finished_at: new Date().toISOString(),
    })
    .eq('id', batch.id)
    .select('*')
    .single();
  if (erroFinal) throw new Error(erroFinal.message);
  return final as ImportBatch;
}

/* -------------------------------------------------------------- usuários --- */

export async function listUsers(): Promise<UserWithRole[]> {
  if (modoDemo) return demo.demoListUsers();
  const sb = exigirSupabase();
  const { data, error } = await sb.from('profiles').select('*, user_roles(id, role)').order('full_name');
  if (error) throw new Error(error.message);
  return ((data ?? []) as (Profile & { user_roles?: { id: string; role: AppRole }[] })[]).map((p) => {
    const role = p.user_roles?.[0];
    return { ...p, role: role?.role ?? 'consulta', user_role_id: role?.id };
  });
}

export async function updateUser(id: string, dados: Partial<Pick<Profile, 'full_name' | 'phone' | 'active'>>): Promise<void> {
  if (modoDemo) return demo.demoUpdateUser(id, dados);
  const { error } = await exigirSupabase().from('profiles').update({ ...dados, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function updateUserRole(userId: string, role: AppRole): Promise<void> {
  if (role === 'super_admin') {
    throw new Error('O papel Super Administrador só pode ser provisionado pelo procedimento global de segurança.');
  }
  if (modoDemo) return demo.demoUpdateUserRole(userId, role);

  const sb = exigirSupabase();
  const { data: existingRoles, error: lookupError } = await sb
    .from('user_roles')
    .select('id')
    .eq('user_id', userId)
    .limit(20);

  if (lookupError) throw new Error(lookupError.message);

  const firstRole = existingRoles?.[0];
  if (!firstRole) {
    const { error: insertError } = await sb.from('user_roles').insert({ user_id: userId, role });
    if (insertError) throw new Error(insertError.message);
    return;
  }

  const { error: updateError } = await sb.from('user_roles').update({ role }).eq('id', firstRole.id);
  if (updateError) throw new Error(updateError.message);

  const extraRoleIds = (existingRoles ?? []).slice(1).map((item) => item.id);
  if (extraRoleIds.length > 0) {
    const { error: cleanupError } = await sb.from('user_roles').delete().in('id', extraRoleIds);
    if (cleanupError) throw new Error(cleanupError.message);
  }
}

export async function createUser(dados: { full_name: string; email: string; role: Exclude<AppRole, 'super_admin'>; password: string; phone?: string  | undefined}): Promise<void> {
  if (modoDemo) {
    demo.demoCreateUser({ full_name: dados.full_name, email: dados.email, role: dados.role, phone: dados.phone });
    return;
  }
  await createCadUser({ data: dados });
}

/* ---------------------------------------------------------- notificações --- */

export async function listNotifications(): Promise<Notification[]> {
  if (modoDemo) return demo.demoListNotifications();
  const sb = exigirSupabase();
  try {
    await sb.rpc('fn_gerar_notificacoes_pendencias');
  } catch {
    // função pode não existir antes da migração 03; não bloqueia a listagem
  }
  const { data, error } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as Notification[];
}

export async function markNotificationRead(id: string): Promise<void> {
  if (modoDemo) return demo.demoMarkNotificationRead(id);
  const { error } = await exigirSupabase().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}
