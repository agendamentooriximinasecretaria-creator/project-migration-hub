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
  UserRole,
  UserWithRole,
  Visit,
  VisitResult,
  VisitStatus,
  CaseType,
  Situation,
  AppRole,
  AppointmentStatus,
} from '@/cad/lib/types';
import {
  BENEFITS,
  ORG_PADRAO,
  RESULTS,
  SITUATIONS,
  STREET_TYPES,
  VISIT_STATUSES,
} from '@/cad/lib/constants';
import { somenteDigitos } from '@/cad/lib/utils';
import seed from './seed.json';

const CHAVE_STORAGE = 'cad-visita-demo-v2';

/* -------------------------------------------------------------- estrutura -- */

interface BancoDemo {
  organizations: Organization[];
  profiles: Profile[];
  userRoles: UserRole[];
  teamMembers: TeamMember[];
  citizens: Citizen[];
  citizenAddresses: CitizenAddress[];
  referenceYears: ReferenceYear[];
  lookupOptions: LookupOption[];
  serviceCases: ServiceCase[];
  appointments: Appointment[];
  visits: Visit[];
  visitResults: VisitResult[];
  caseEvents: CaseEvent[];
  importBatches: ImportBatch[];
  auditLogs: AuditLog[];
  notifications: Notification[];
  seq: number;
}

export const USUARIO_DEMO: UserWithRole = {
  id: 'demo-master',
  organization_id: ORG_PADRAO.id,
  full_name: 'Usuário de Teste',
  email: 'demo@cad.local',
  phone: null,
  active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  monthly_visit_goal: 60,
  role: 'admin',
};

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function agora(): string {
  return new Date().toISOString();
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

function dataHoje(): string {
  const d = new Date();
  const fuso = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return fuso.toISOString().slice(0, 10);
}

/* ----------------------------------------------------------- seed inicial -- */

interface LegacyCase {
  id: string;
  protocolo: string;
  tipo: CaseType;
  nome: string;
  cpf: string | null;
  nascimento: string | null;
  celular: string | null;
  bairro: string | null;
  tipo_logradouro: string | null;
  endereco: string | null;
  numero: string | null;
  data_agendamento: string | null;
  observacao: string | null;
  situacao: string | null;
  receptor_id: string | null;
  status: string;
  data_visita: string | null;
  resultado: string | null;
  resultado_detalhe: string | null;
  entrevistador_id: string | null;
  origem: string;
  legado_id: string | null;
  criado_em: string;
  atualizado_em: string;
  excluido_em: string | null;
  excluido_motivo: string | null;
  codigo_familiar?: string | null | undefined;
  beneficio?: string | null | undefined;
}

interface LegacySeed {
  usuarios?: { id: string; nome: string; email: string; papel: string; ativo: boolean; criado_em: string }[];
  entrevistadores: { id: string; nome: string; ativo: boolean }[];
  receptores: { id: string; nome: string; ativo: boolean }[];
  bairros: { id: string; nome: string; ativo: boolean }[];
  agendamentos: LegacyCase[];
}

function montarBancoInicial(): BancoDemo {
  const base = seed as unknown as LegacySeed;
  const org = ORG_PADRAO;

  const organizations: Organization[] = [{ ...org, created_at: '2026-01-01T00:00:00Z' }];
  const profiles: Profile[] = [
    {
      id: USUARIO_DEMO.id,
      organization_id: org.id,
      full_name: USUARIO_DEMO.full_name,
      email: USUARIO_DEMO.email,
      phone: null,
      active: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      monthly_visit_goal: 60,
    },
  ];
  const userRoles: UserRole[] = [
    { id: uid(), user_id: USUARIO_DEMO.id, role: 'admin', created_at: '2026-01-01T00:00:00Z' },
  ];

  const teamMembers: TeamMember[] = [
    ...(base.entrevistadores ?? []).map((e) => ({
      id: e.id,
      organization_id: org.id,
      profile_id: null,
      full_name: e.nome,
      role_title: 'Entrevistador(a)',
      active: e.ativo,
      created_at: '2026-01-01T00:00:00Z',
    })),
    ...(base.receptores ?? []).map((r) => ({
      id: r.id,
      organization_id: org.id,
      profile_id: null,
      full_name: r.nome,
      role_title: 'Recepção',
      active: r.ativo,
      created_at: '2026-01-01T00:00:00Z',
    })),
  ];

  const referenceYears: ReferenceYear[] = [2025, 2026, 2027].map((year) => ({
    id: `year-${year}`,
    organization_id: org.id,
    year,
    label: `Exercício ${year}`,
    active: true,
    created_at: '2026-01-01T00:00:00Z',
  }));

  const lookupOptions: LookupOption[] = [];
  const pushLookup = (category: string, label: string, value: string, order: number) =>
    lookupOptions.push({
      id: uid(),
      organization_id: org.id,
      category,
      label,
      value,
      sort_order: order,
      active: true,
      color: null,
      created_at: '2026-01-01T00:00:00Z',
    });
  SITUATIONS.forEach((s, i) => pushLookup('situation', s.label, s.value, i + 1));
  VISIT_STATUSES.forEach((s, i) => pushLookup('visit_status', s.label, s.value, i + 1));
  RESULTS.forEach((r, i) => pushLookup('result', r.label, r.value, i + 1));
  STREET_TYPES.forEach((s, i) => pushLookup('street_type', s, s, i + 1));
  BENEFITS.forEach((b, i) => pushLookup('benefit', b.label, b.value, i + 1));
  ['08:00', '09:00', '10:00', '14:00', '15:00'].forEach((h, i) => pushLookup('appointment_time', h, h, i + 1));

  const citizens: Citizen[] = [];
  const citizenAddresses: CitizenAddress[] = [];
  const serviceCases: ServiceCase[] = [];
  const appointments: Appointment[] = [];
  const visits: Visit[] = [];
  const visitResults: VisitResult[] = [];
  const caseEvents: CaseEvent[] = [];

  const porCpf = new Map<string, Citizen>();
  const addressesPorCidadao = new Map<string, { address: CitizenAddress; date: string }[]>();
  let eventId = 1;

  const mapAppointmentStatus = (st: VisitStatus): AppointmentStatus => {
    if (st === 'realizado') return 'realizado';
    if (st === 'reagendado') return 'reagendado';
    if (st === 'cancelado') return 'cancelado';
    return 'agendado';
  };

  (base.agendamentos ?? []).forEach((item) => {
    const cpf = item.cpf ? somenteDigitos(item.cpf) : '';
    let citizen: Citizen | undefined;
    if (cpf.length === 11) {
      citizen = porCpf.get(cpf);
    }
    if (!citizen) {
      citizen = {
        id: uid(),
        organization_id: org.id,
        full_name: item.nome,
        cpf: cpf.length === 11 ? cpf : null,
        nis: null,
        birth_date: item.nascimento,
        phone: null,
        mobile: item.celular,
        notes: null,
        active: true,
        social_benefits: [],
        cadunico_last_updated_at: null,
        created_at: item.criado_em,
        updated_at: item.atualizado_em,
      };
      citizens.push(citizen);
      if (citizen.cpf) porCpf.set(citizen.cpf, citizen);
    } else {
      citizen.birth_date = citizen.birth_date ?? item.nascimento;
      citizen.mobile = citizen.mobile ?? item.celular;
    }

    const situacao = item.situacao
      ? (item.situacao.toLowerCase() as Situation)
      : legacyStatusToSituation(item.status);
    const visitStatus = legacyVisitStatus(item.status, situacao);
    const ano = (item.data_agendamento ?? item.criado_em ?? '').slice(0, 4);
    const yearRef = referenceYears.find((y) => y.year === Number(ano)) ?? referenceYears[1];

    serviceCases.push({
      id: item.id,
      organization_id: org.id,
      protocol: item.protocolo,
      case_type: item.tipo,
      citizen_id: citizen.id,
      reference_year_id: yearRef?.id ?? null,
      appointment_date: item.data_agendamento,
      appointment_time: null,
      situation: situacao,
      visit_status: visitStatus,
      observation: item.observacao,
      result: item.resultado,
      result_detail: item.resultado_detalhe,
      assigned_to: item.entrevistador_id,
      reception_id: item.receptor_id,
      legacy_id: item.legado_id,
      origin: item.origem,
      created_by: null,
      created_by_name: 'Importação da planilha',
      created_at: item.criado_em,
      updated_by: null,
      updated_by_name: null,
      updated_at: item.atualizado_em,
      deleted_at: item.excluido_em,
      deleted_by: null,
      deleted_reason: item.excluido_motivo,
    });

    if (item.bairro || item.endereco) {
      const lista = addressesPorCidadao.get(citizen.id) ?? [];
      const ja = lista.find(
        (a) =>
          a.address.neighborhood === item.bairro &&
          a.address.street === item.endereco &&
          a.address.number === item.numero,
      );
      if (!ja) {
        const address: CitizenAddress = {
          id: uid(),
          citizen_id: citizen.id,
          neighborhood: item.bairro ? normalizar(item.bairro) : null,
          street_type: item.tipo_logradouro,
          street: item.endereco,
          number: item.numero,
          complement: null,
          city: org.city,
          state: org.state,
          is_current: false,
          created_at: item.data_agendamento ?? item.criado_em,
          created_by: null,
        };
        citizenAddresses.push(address);
        lista.push({ address, date: item.data_agendamento ?? item.criado_em });
        addressesPorCidadao.set(citizen.id, lista);
      }
    }

    const apptId = uid();
    const appointment: Appointment = {
      id: apptId,
      organization_id: org.id,
      case_id: item.id,
      scheduled_date: item.data_agendamento,
      scheduled_time: null,
      assigned_to: item.entrevistador_id,
      status: mapAppointmentStatus(visitStatus),
      notes: null,
      created_by: null,
      created_at: item.criado_em,
      updated_at: item.atualizado_em,
    };
    appointments.push(appointment);

    const visitId = uid();
    visits.push({
      id: visitId,
      organization_id: org.id,
      case_id: item.id,
      appointment_id: apptId,
      interviewer_id: item.entrevistador_id,
      scheduled_date: item.data_agendamento,
      scheduled_time: null,
      actual_date: item.data_visita,
      status: visitStatus,
      notes: null,
      created_by: null,
      created_at: item.criado_em,
      updated_at: item.atualizado_em,
    });

    if (item.resultado) {
      visitResults.push({
        id: uid(),
        visit_id: visitId,
        result: item.resultado,
        notes: item.resultado_detalhe,
        created_by: null,
        created_by_name: 'Importação da planilha',
        created_at: item.data_visita ?? item.atualizado_em,
      });
    }

    caseEvents.push({
      id: eventId++,
      case_id: item.id,
      event_type: 'importacao',
      changed_fields: null,
      old_data: null,
      new_data: null,
      actor_id: null,
      actor_name: 'Importação da planilha',
      created_at: item.criado_em,
    });
  });

  // Define o endereço atual (mais recente) de cada cidadão.
  addressesPorCidadao.forEach((lista) => {
    lista.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
    lista.forEach((item, indice) => {
      item.address.is_current = indice === lista.length - 1;
    });
  });

  const importBatches: ImportBatch[] = [
    {
      id: uid(),
      organization_id: org.id,
      filename: '_AGENDAMENTO CAD DE TERRA SANTA 2025.xlsm.xlsx',
      status: 'concluida',
      total_rows: serviceCases.length,
      imported_rows: serviceCases.length,
      duplicate_rows: 0,
      error_rows: 0,
      summary: { fonte: 'seed local', registros: serviceCases.length },
      created_by: USUARIO_DEMO.id,
      created_at: '2026-01-01T00:00:00Z',
      finished_at: '2026-01-01T00:00:01Z',
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 1,
      organization_id: org.id,
      table_name: 'service_cases',
      record_id: null,
      action: 'IMPORT',
      old_data: null,
      new_data: { total: serviceCases.length, arquivo: importBatches[0]?.filename ?? "" },
      actor_id: USUARIO_DEMO.id,
      actor_name: 'Importação da planilha',
      created_at: '2026-01-01T00:00:01Z',
    },
  ];

  const urgentes = serviceCases.filter((c) => c.situation === 'urgente' && !c.deleted_at).slice(0, 3);
  const notifications: Notification[] = urgentes.map((c, i) => ({
    id: uid(),
    organization_id: org.id,
    user_id: null,
    title: 'Caso urgente pendente',
    message: `Protocolo ${c.protocol} aguarda atendimento prioritário.`,
    type: 'urgente',
    link: `/casos/${c.id}`,
    read_at: null,
    created_at: new Date(Date.now() - i * 3600_000).toISOString(),
  }));

  return {
    organizations,
    profiles,
    userRoles,
    teamMembers,
    citizens,
    citizenAddresses,
    referenceYears,
    lookupOptions,
    serviceCases,
    appointments,
    visits,
    visitResults,
    caseEvents,
    importBatches,
    auditLogs,
    notifications,
    seq: serviceCases.length,
  };
}

function legacyStatusToSituation(status: string): Situation {
  if (status === 'FEITO_VISITA') return 'normal';
  if (status === 'REAGENDAMENTO') return 'reagendado';
  return 'normal';
}
function legacyVisitStatus(status: string, situacao: Situation): VisitStatus {
  if (status === 'FEITO_VISITA') return 'realizado';
  if (status === 'REAGENDAMENTO' || situacao === 'reagendado') return 'reagendado';
  if (status === 'AGENDADO') return 'agendado';
  return 'pendente';
}

/* ----------------------------------------------------------- persistência -- */

let cache: BancoDemo | null = null;

function carregar(): BancoDemo {
  if (cache) return cache;
  try {
    const bruto = localStorage.getItem(CHAVE_STORAGE);
    if (bruto) {
      const salvo = JSON.parse(bruto) as BancoDemo;
      if (salvo && Array.isArray(salvo.serviceCases) && Array.isArray(salvo.citizens)) {
        cache = salvo;
        return cache;
      }
    }
  } catch {
    // ignora
  }
  cache = montarBancoInicial();
  salvar(cache);
  return cache;
}

function salvar(banco: BancoDemo): void {
  try {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(banco));
  } catch {
    // sem espaço no navegador: mantém em memória
  }
}

export function resetarBancoDemo(): void {
  cache = null;
  try {
    localStorage.removeItem(CHAVE_STORAGE);
    localStorage.removeItem('cad-terra-santa-demo-v1');
  } catch {
    // ignora
  }
}

function registrarAuditoria(banco: BancoDemo, table: string, recordId: string | null, action: string, oldData: unknown, newData: unknown): void {
  const id = banco.auditLogs.reduce((m, a) => Math.max(m, a.id), 0) + 1;
  banco.auditLogs.push({
    id,
    organization_id: USUARIO_DEMO.organization_id,
    table_name: table,
    record_id: recordId,
    action,
    old_data: oldData ? (JSON.parse(JSON.stringify(oldData)) as Record<string, unknown>) : null,
    new_data: newData ? (JSON.parse(JSON.stringify(newData)) as Record<string, unknown>) : null,
    actor_id: USUARIO_DEMO.id,
    actor_name: USUARIO_DEMO.full_name,
    created_at: agora(),
  });
}

function registrarEvento(
  banco: BancoDemo,
  caseId: string,
  eventType: string,
  fromCase: boolean,
  oldData: unknown,
  newData: unknown,
  changedFields: string[] | null = null,
): void {
  const id = banco.caseEvents.reduce((m, e) => Math.max(m, e.id), 0) + 1;
  banco.caseEvents.push({
    id,
    case_id: caseId,
    event_type: eventType,
    changed_fields: changedFields,
    old_data: oldData ? (JSON.parse(JSON.stringify(oldData)) as Record<string, unknown>) : null,
    new_data: newData ? (JSON.parse(JSON.stringify(newData)) as Record<string, unknown>) : null,
    actor_id: fromCase ? USUARIO_DEMO.id : null,
    actor_name: fromCase ? USUARIO_DEMO.full_name : 'Sistema',
    created_at: agora(),
  });
}

/* --------------------------------------------------------------- helpers -- */

function enderecoAtual(banco: BancoDemo, citizenId: string): CitizenAddress | null {
  return (
    banco.citizenAddresses
      .filter((a) => a.citizen_id === citizenId && a.is_current)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
  );
}

function comRelacoes(banco: BancoDemo, item: ServiceCase): ServiceCase {
  const citizen = banco.citizens.find((c) => c.id === item.citizen_id) ?? null;
  const endereco = citizen ? enderecoAtual(banco, citizen.id) : null;
  return {
    ...item,
    citizen,
    address: endereco,
    assigned_member:
      banco.teamMembers.find((m) => m.id === item.assigned_to) ?? null,
    reception_member:
      banco.teamMembers.find((m) => m.id === item.reception_id) ?? null,
    reference_year:
      banco.referenceYears.find((y) => y.id === item.reference_year_id) ?? null,
  };
}

function atualizarEndereco(banco: BancoDemo, citizenId: string, dados: Partial<CitizenAddress>): void {
  const atual = enderecoAtual(banco, citizenId);
  const normalizarCampo = (v: string | null | undefined) => (v ?? '').toString().trim().toUpperCase();
  const mudou =
    !atual ||
    normalizarCampo(atual.neighborhood) !== normalizarCampo(dados.neighborhood) ||
    normalizarCampo(atual.street) !== normalizarCampo(dados.street) ||
    normalizarCampo(atual.number) !== normalizarCampo(dados.number) ||
    normalizarCampo(atual.complement) !== normalizarCampo(dados.complement) ||
    normalizarCampo(atual.street_type) !== normalizarCampo(dados.street_type);
  if (!mudou) return;
  banco.citizenAddresses.forEach((a) => {
    if (a.citizen_id === citizenId) a.is_current = false;
  });
  banco.citizenAddresses.push({
    id: uid(),
    citizen_id: citizenId,
    neighborhood: normalizarCampo(dados.neighborhood) || null,
    street_type: normalizarCampo(dados.street_type) || null,
    street: dados.street?.trim() || null,
    number: dados.number?.trim() || null,
    complement: dados.complement?.trim() || null,
    city: ORG_PADRAO.city,
    state: ORG_PADRAO.state,
    is_current: true,
    created_at: agora(),
    created_by: USUARIO_DEMO.id,
  });
}

function acharOuCriarCidadao(banco: BancoDemo, dados: {
  full_name: string;
  cpf?: string | null | undefined;
  nis?: string | null | undefined;
  birth_date?: string | null | undefined;
  phone?: string | null | undefined;
  mobile?: string | null | undefined;
  notes?: string | null | undefined;
}): { citizen: Citizen; criado: boolean } {
  const cpf = dados.cpf ? somenteDigitos(dados.cpf) : '';
  let citizen = cpf.length === 11 ? banco.citizens.find((c) => c.cpf === cpf) : undefined;
  if (!citizen) {
    citizen = {
      id: uid(),
      organization_id: ORG_PADRAO.id,
      full_name: dados.full_name.trim(),
      cpf: cpf.length === 11 ? cpf : null,
      nis: dados.nis?.trim() || null,
      birth_date: dados.birth_date || null,
      phone: dados.phone || null,
      mobile: dados.mobile || null,
      notes: dados.notes || null,
      active: true,
      social_benefits: [],
      cadunico_last_updated_at: null,
      created_at: agora(),
      updated_at: agora(),
    };
    banco.citizens.push(citizen);
    registrarAuditoria(banco, 'citizens', citizen.id, 'INSERT', null, citizen);
    return { citizen, criado: true };
  }
  citizen.full_name = dados.full_name.trim() || citizen.full_name;
  citizen.nis = dados.nis?.trim() || citizen.nis;
  citizen.birth_date = dados.birth_date || citizen.birth_date;
  citizen.phone = dados.phone || citizen.phone;
  citizen.mobile = dados.mobile || citizen.mobile;
  citizen.updated_at = agora();
  return { citizen, criado: false };
}

function gerarProtocolo(banco: BancoDemo, tipo: CaseType, data: string | null): string {
  banco.seq += 1;
  const ano = (data || dataHoje()).slice(0, 4);
  const prefixo = tipo === 'inclusao' ? 'INC' : 'ATU';
  return `${prefixo}-${ano}-${String(banco.seq).padStart(6, '0')}`;
}

function proximoAnoRef(banco: BancoDemo, data: string | null): string {
  const ano = Number((data || dataHoje()).slice(0, 4));
  return (banco.referenceYears.find((y) => y.year === ano) ?? banco.referenceYears.find((y) => y.year === new Date().getFullYear()) ?? banco.referenceYears[0])?.id ?? "";
}

/* ================================================================= API ===== */

export function demoGetDashboard(filters: DashboardFilters = {}): DashboardMetrics {
  const banco = carregar();
  const base = banco.serviceCases.filter((c) => {
    if (c.deleted_at) return false;
    const ano = (c.appointment_date ?? '').slice(0, 4);
    const mes = Number((c.appointment_date ?? '').slice(5, 7));
    if (filters.year && filters.year !== 'todos' && Number(ano) !== filters.year) return false;
    if (filters.month && filters.month !== 'todos' && mes !== filters.month) return false;
    if (filters.interviewer_id && filters.interviewer_id !== 'todos' && c.assigned_to !== filters.interviewer_id) return false;
    if (filters.situation && filters.situation !== 'todos' && c.situation !== filters.situation) return false;
    if (filters.case_type && filters.case_type !== 'todos' && c.case_type !== filters.case_type) return false;
    if (filters.neighborhood && filters.neighborhood !== 'todos') {
      const cidade = banco.citizens.find((ci) => ci.id === c.citizen_id);
      const endereco = cidade ? enderecoAtual(banco, cidade.id) : null;
      if ((endereco?.neighborhood ?? '') !== filters.neighborhood) return false;
    }
    return true;
  });

  const agrupar = (obter: (c: ServiceCase) => string) => {
    const mapa = new Map<string, number>();
    base.forEach((c) => {
      const k = obter(c) || 'Não identificado';
      mapa.set(k, (mapa.get(k) ?? 0) + 1);
    });
    return Array.from(mapa.entries()).map(([k, total]) => ({ k, total })).sort((a, b) => b.total - a.total);
  };

  const porStatus = new Map<string, number>();
  base.forEach((c) => porStatus.set(c.visit_status, (porStatus.get(c.visit_status) ?? 0) + 1));

  const meses = new Map<string, { month: string; inclusions: number; updates: number }>();
  base.forEach((c) => {
    const mes = (c.appointment_date ?? '').slice(0, 7);
    if (!mes) return;
    const atual = meses.get(mes) ?? { month: mes, inclusions: 0, updates: 0 };
    if (c.case_type === 'inclusao') atual.inclusions += 1;
    else atual.updates += 1;
    meses.set(mes, atual);
  });

  return {
    citizens: banco.citizens.filter((c) => c.active).length,
    inclusions: base.filter((c) => c.case_type === 'inclusao').length,
    updates: base.filter((c) => c.case_type === 'atualizacao').length,
    visits_done: base.filter((c) => c.visit_status === 'realizado').length,
    visits_pending: base.filter((c) => ['agendado', 'pendente', 'reagendado'].includes(c.visit_status)).length,
    urgent: base.filter((c) => c.situation === 'urgente').length,
    visit_status: VISIT_STATUSES.map((s) => ({ status: s.value, total: porStatus.get(s.value) ?? 0 })),
    monthly: Array.from(meses.values()).sort((a, b) => a.month.localeCompare(b.month)),
    by_interviewer: agrupar((c) => banco.teamMembers.find((m) => m.id === c.assigned_to)?.full_name ?? 'Não identificado').map(
      (r) => ({ name: r.k, total: r.total }),
    ),
    by_result: agrupar((c) => c.result || 'Em aberto').map((r) => ({ result: r.k, total: r.total })),
    by_neighborhood: agrupar((c) => {
      const cidade = banco.citizens.find((ci) => ci.id === c.citizen_id);
      return (cidade ? enderecoAtual(banco, cidade.id)?.neighborhood : null) || 'Sem bairro';
    }).map((r) => ({ neighborhood: r.k, total: r.total })),
  };
}

export function demoListCases(filters: CaseFilters = {}): Paginated<ServiceCase> {
  const banco = carregar();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = filters.page_size ?? 20;
  const termo = normalizar(filters.search ?? '');
  const digitos = somenteDigitos(filters.search ?? '');

  let itens = banco.serviceCases.filter((c) => {
    if (!filters.include_deleted && c.deleted_at) return false;
    if (filters.case_type && filters.case_type !== 'todos' && c.case_type !== filters.case_type) return false;
    if (filters.visit_statuses?.length && !filters.visit_statuses.includes(c.visit_status)) return false;
    if (!filters.visit_statuses?.length && filters.visit_status && filters.visit_status !== 'todos' && c.visit_status !== filters.visit_status) return false;
    if (filters.appointment_date_before && c.appointment_date && c.appointment_date > filters.appointment_date_before) return false;
    if (filters.situation && filters.situation !== 'todos' && c.situation !== filters.situation) return false;
    if (filters.result && filters.result !== 'todos' && c.result !== filters.result) return false;
    if (filters.interviewer_id && filters.interviewer_id !== 'todos' && c.assigned_to !== filters.interviewer_id) return false;
    const cidade = banco.citizens.find((ci) => ci.id === c.citizen_id);
    const endereco = cidade ? enderecoAtual(banco, cidade.id) : null;
    if (filters.neighborhood && filters.neighborhood !== 'todos' && (endereco?.neighborhood ?? '') !== filters.neighborhood) return false;
    if (filters.year && filters.year !== 'todos' && (c.appointment_date ?? '').slice(0, 4) !== String(filters.year)) return false;
    if (filters.month && filters.month !== 'todos' && Number((c.appointment_date ?? '').slice(5, 7)) !== filters.month) return false;
    return true;
  });

  if (termo) {
    itens = itens.filter((c) => {
      const cidade = banco.citizens.find((ci) => ci.id === c.citizen_id);
      const endereco = cidade ? enderecoAtual(banco, cidade.id) : null;
      const texto = normalizar(
        `${c.protocol} ${cidade?.full_name ?? ''} ${cidade?.cpf ?? ''} ${cidade?.nis ?? ''} ${cidade?.mobile ?? ''} ${endereco?.street ?? ''} ${endereco?.neighborhood ?? ''} ${c.observation ?? ''}`,
      );
      return texto.includes(termo) || (digitos.length >= 3 && texto.includes(digitos));
    });
  }

  itens = [...itens].sort((a, b) => (b.appointment_date ?? '').localeCompare(a.appointment_date ?? '') || b.created_at.localeCompare(a.created_at));
  const total = itens.length;
  const inicio = (page - 1) * pageSize;
  return {
    items: itens.slice(inicio, inicio + pageSize).map((c) => comRelacoes(banco, c)),
    total,
    page,
    page_size: pageSize,
  };
}

export function demoGetCase(id: string): ServiceCase {
  const banco = carregar();
  const item = banco.serviceCases.find((c) => c.id === id);
  if (!item) throw new Error('Caso não encontrado.');
  return comRelacoes(banco, item);
}

export function demoGetCaseEvents(id: string): CaseEvent[] {
  const banco = carregar();
  return banco.caseEvents
    .filter((e) => e.case_id === id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function demoCreateCase(values: CaseFormValues): ServiceCase {
  const banco = carregar();
  const { citizen } = acharOuCriarCidadao(banco, {
    full_name: values.full_name,
    cpf: values.cpf,
    nis: values.nis,
    birth_date: values.birth_date,
    phone: values.phone,
    mobile: values.mobile,
  });
  atualizarEndereco(banco, citizen.id, {
    street_type: values.street_type,
    street: values.street,
    number: values.number,
    complement: values.complement,
    neighborhood: values.neighborhood,
  });

  const item: ServiceCase = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    protocol: '',
    case_type: values.case_type,
    citizen_id: citizen.id,
    reference_year_id: values.reference_year_id || proximoAnoRef(banco, values.appointment_date),
    appointment_date: values.appointment_date || null,
    appointment_time: values.appointment_time || null,
    situation: (values.situation || null) as Situation | null,
    visit_status: values.visit_status,
    observation: values.observation?.trim() || null,
    result: values.result || null,
    result_detail: values.result_detail?.trim() || null,
    assigned_to: values.assigned_to || null,
    reception_id: values.reception_id || null,
    legacy_id: null,
    origin: 'app',
    created_by: USUARIO_DEMO.id,
    created_by_name: USUARIO_DEMO.full_name,
    created_at: agora(),
    updated_by: null,
    updated_by_name: null,
    updated_at: agora(),
    deleted_at: null,
    deleted_by: null,
    deleted_reason: null,
  };
  item.protocol = gerarProtocolo(banco, values.case_type, values.appointment_date);
  banco.serviceCases.push(item);
  registrarEvento(banco, item.id, 'criacao', false, null, item);
  registrarAuditoria(banco, 'service_cases', item.id, 'INSERT', null, item);

  const appt: Appointment = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    case_id: item.id,
    scheduled_date: item.appointment_date,
    scheduled_time: item.appointment_time,
    assigned_to: item.assigned_to,
    status: statusFromVisit(item.visit_status),
    notes: null,
    created_by: USUARIO_DEMO.id,
    created_at: agora(),
    updated_at: agora(),
  };
  banco.appointments.push(appt);

  const visit: Visit = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    case_id: item.id,
    appointment_id: appt.id,
    interviewer_id: item.assigned_to,
    scheduled_date: item.appointment_date,
    scheduled_time: item.appointment_time,
    actual_date: item.visit_status === 'realizado' ? agora() : null,
    status: item.visit_status,
    notes: null,
    created_by: USUARIO_DEMO.id,
    created_at: agora(),
    updated_at: agora(),
  };
  banco.visits.push(visit);
  if (item.result) {
    banco.visitResults.push({
      id: uid(),
      visit_id: visit.id,
      result: item.result,
      notes: item.result_detail,
      created_by: USUARIO_DEMO.id,
      created_by_name: USUARIO_DEMO.full_name,
      created_at: agora(),
    });
  }
  salvar(banco);
  return comRelacoes(banco, item);
}

function statusFromVisit(status: VisitStatus): AppointmentStatus {
  if (status === 'realizado') return 'realizado';
  if (status === 'reagendado') return 'reagendado';
  if (status === 'cancelado') return 'cancelado';
  return 'agendado';
}

export function demoUpdateCase(id: string, values: CaseFormValues): ServiceCase {
  const banco = carregar();
  const item = banco.serviceCases.find((c) => c.id === id);
  if (!item) throw new Error('Caso não encontrado.');
  const antes = JSON.parse(JSON.stringify(item)) as ServiceCase;
  const antigoCidadao = banco.citizens.find((c) => c.id === item.citizen_id);
  const antigoEndereco = antigoCidadao ? enderecoAtual(banco, antigoCidadao.id) : null;

  const { citizen } = acharOuCriarCidadao(banco, {
    full_name: values.full_name,
    cpf: values.cpf,
    nis: values.nis,
    birth_date: values.birth_date,
    phone: values.phone,
    mobile: values.mobile,
  });
  if (citizen.id !== item.citizen_id) item.citizen_id = citizen.id;
  atualizarEndereco(banco, citizen.id, {
    street_type: values.street_type,
    street: values.street,
    number: values.number,
    complement: values.complement,
    neighborhood: values.neighborhood,
  });

  const novoEndereco = enderecoAtual(banco, citizen.id);
  const campos: string[] = [];
  const comparar = (campo: keyof ServiceCase, valor: unknown) => {
    if (JSON.stringify(item[campo] ?? null) !== JSON.stringify(valor ?? null)) {
      campos.push(campo);
      (item as unknown as Record<string, unknown>)[campo] = valor;
    }
  };
  comparar('case_type', values.case_type);
  comparar('reference_year_id', values.reference_year_id || proximoAnoRef(banco, values.appointment_date));
  comparar('appointment_date', values.appointment_date || null);
  comparar('appointment_time', values.appointment_time || null);
  comparar('situation', values.situation || null);
  comparar('visit_status', values.visit_status);
  comparar('observation', values.observation?.trim() || null);
  comparar('result', values.result || null);
  comparar('result_detail', values.result_detail?.trim() || null);
  comparar('assigned_to', values.assigned_to || null);
  comparar('reception_id', values.reception_id || null);
  if (JSON.stringify(antigoEndereco) !== JSON.stringify(novoEndereco)) campos.push('endereco');
  if (JSON.stringify(antigoCidadao) !== JSON.stringify(citizen)) campos.push('citizen');
  item.updated_at = agora();
  item.updated_by = USUARIO_DEMO.id;
  item.updated_by_name = USUARIO_DEMO.full_name;

  if (campos.length > 0) {
    const tipoEvento =
      campos.includes('visit_status') || campos.includes('result') || campos.includes('result_detail')
        ? 'visita'
        : campos.includes('appointment_date') || campos.includes('situation')
          ? 'reagendamento'
          : 'edicao';
    registrarEvento(banco, item.id, tipoEvento, false, antes, item, campos);
    registrarAuditoria(banco, 'service_cases', item.id, 'UPDATE', antes, item);

    // Reagendamento: preserva o compromisso anterior e cria novo.
    if (campos.includes('appointment_date') || campos.includes('appointment_time') || campos.includes('assigned_to')) {
      banco.appointments
        .filter((a) => a.case_id === item.id && a.status === 'agendado')
        .forEach((a) => {
          a.status = 'reagendado';
          a.updated_at = agora();
        });
      const appt: Appointment = {
        id: uid(),
        organization_id: ORG_PADRAO.id,
        case_id: item.id,
        scheduled_date: item.appointment_date,
        scheduled_time: item.appointment_time,
        assigned_to: item.assigned_to,
        status: statusFromVisit(item.visit_status),
        notes: null,
        created_by: USUARIO_DEMO.id,
        created_at: agora(),
        updated_at: agora(),
      };
      banco.appointments.push(appt);
      const visit: Visit = {
        id: uid(),
        organization_id: ORG_PADRAO.id,
        case_id: item.id,
        appointment_id: appt.id,
        interviewer_id: item.assigned_to,
        scheduled_date: item.appointment_date,
        scheduled_time: item.appointment_time,
        actual_date: item.visit_status === 'realizado' ? agora() : null,
        status: item.visit_status,
        notes: null,
        created_by: USUARIO_DEMO.id,
        created_at: agora(),
        updated_at: agora(),
      };
      banco.visits.push(visit);
      registrarEvento(banco, item.id, 'reagendamento', false, antes, item, ['appointment_date', 'appointment_time']);
    }

    // Atualiza o visit atual (último) e registra resultado se marcado como realizado.
    const visitAtual = banco.visits
      .filter((v) => v.case_id === item.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (visitAtual) {
      visitAtual.status = item.visit_status;
      visitAtual.interviewer_id = item.assigned_to;
      visitAtual.updated_at = agora();
      if (item.visit_status === 'realizado' && !visitAtual.actual_date) visitAtual.actual_date = agora();
      if (item.result) {
        let result = banco.visitResults.find((r) => r.visit_id === visitAtual.id);
        if (!result) {
          result = {
            id: uid(),
            visit_id: visitAtual.id,
            result: item.result,
            notes: item.result_detail,
            created_by: USUARIO_DEMO.id,
            created_by_name: USUARIO_DEMO.full_name,
            created_at: agora(),
          };
          banco.visitResults.push(result);
        } else {
          result.result = item.result;
          result.notes = item.result_detail ?? null;
        }
      }
    }
  }
  salvar(banco);
  return comRelacoes(banco, item);
}

export function demoDeleteCase(id: string, motivo: string | null): void {
  const banco = carregar();
  const item = banco.serviceCases.find((c) => c.id === id);
  if (!item || item.deleted_at) throw new Error('Caso não encontrado ou já excluído.');
  const antes = { ...item };
  item.deleted_at = agora();
  item.deleted_by = USUARIO_DEMO.id;
  item.deleted_reason = motivo;
  registrarEvento(banco, item.id, 'exclusao', false, antes, item, ['deleted_at', 'deleted_reason']);
  registrarAuditoria(banco, 'service_cases', item.id, 'DELETE', antes, item);
  salvar(banco);
}

export function demoRestoreCase(id: string): void {
  const banco = carregar();
  const item = banco.serviceCases.find((c) => c.id === id);
  if (!item) throw new Error('Caso não encontrado.');
  const antes = { ...item };
  item.deleted_at = null;
  item.deleted_by = null;
  item.deleted_reason = null;
  registrarEvento(banco, item.id, 'restauracao', false, antes, item, ['deleted_at']);
  salvar(banco);
}

/* ------------------------------------------------------------- cidadãos ---- */

export function demoListCitizens(search = '', page = 1, pageSize = 20): Paginated<Citizen> {
  const banco = carregar();
  const termo = normalizar(search);
  const digitos = somenteDigitos(search);
  let itens = banco.citizens.filter((c) => {
    if (!termo) return true;
    const texto = normalizar(`${c.full_name} ${c.cpf ?? ''} ${c.nis ?? ''} ${c.mobile ?? ''}`);
    return texto.includes(termo) || (digitos.length >= 3 && texto.includes(digitos));
  });
  itens = [...itens].sort((a, b) => a.full_name.localeCompare(b.full_name, 'pt-BR'));
  const total = itens.length;
  const inicio = (page - 1) * pageSize;
  return { items: itens.slice(inicio, inicio + pageSize), total, page, page_size: pageSize };
}

export function demoGetCitizen(id: string): Citizen {
  const c = carregar().citizens.find((ci) => ci.id === id);
  if (!c) throw new Error('Cidadão não encontrado.');
  return c;
}

export function demoGetCitizenCurrentAddress(id: string): CitizenAddress | null {
  const banco = carregar();
  return enderecoAtual(banco, id);
}

export function demoListNeighborhoods(): string[] {
  const banco = carregar();
  const encontrados = banco.citizenAddresses.filter((a) => a.is_current && Boolean(a.neighborhood?.trim()))
    .map((a) => (a.neighborhood ?? '').trim().toUpperCase());
  const catalogo = (banco.lookupOptions ?? []).filter((item) => item.category === 'neighborhood');
  const statusPorNome = new Map(catalogo.map((item) => [item.label.trim().toUpperCase(), item.active]));
  const ativosCatalogados = catalogo.filter((item) => item.active).map((item) => item.label.trim().toUpperCase());
  const bairros = new Set([
    ...encontrados.filter((nome) => statusPorNome.get(nome) !== false),
    ...ativosCatalogados,
  ].filter(Boolean));
  return Array.from(bairros).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function demoGetCitizen360(id: string) {
  const banco = carregar();
  const citizen = demoGetCitizen(id);
  const addresses = banco.citizenAddresses
    .filter((a) => a.citizen_id === id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const cases = banco.serviceCases
    .filter((c) => c.citizen_id === id)
    .sort((a, b) => (b.appointment_date ?? '').localeCompare(a.appointment_date ?? '') || b.created_at.localeCompare(a.created_at))
    .map((c) => comRelacoes(banco, c));
  const caseIds = new Set(cases.map((c) => c.id));
  const appointments = banco.appointments.filter((a) => caseIds.has(a.case_id));
  const visits = banco.visits.filter((v) => caseIds.has(v.case_id));
  const events = banco.caseEvents
    .filter((e) => caseIds.has(e.case_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { citizen, addresses, cases, appointments, visits, events };
}

export function demoCreateCitizen(values: CitizenFormValues): Citizen {
  const banco = carregar();
  const { citizen } = acharOuCriarCidadao(banco, {
    full_name: values.full_name,
    cpf: values.cpf,
    nis: values.nis,
    birth_date: values.birth_date,
    phone: values.phone,
    mobile: values.mobile,
    notes: values.notes,
  });
  atualizarEndereco(banco, citizen.id, {
    street_type: values.street_type,
    street: values.street,
    number: values.number,
    complement: values.complement,
    neighborhood: values.neighborhood,
  });
  salvar(banco);
  return citizen;
}

export function demoUpdateCitizen(id: string, values: CitizenFormValues): Citizen {
  const banco = carregar();
  const c = banco.citizens.find((ci) => ci.id === id);
  if (!c) throw new Error('Cidadão não encontrado.');
  const antes = { ...c };
  c.full_name = values.full_name.trim();
  c.cpf = values.cpf ? somenteDigitos(values.cpf) : null;
  c.nis = values.nis.trim() || null;
  c.birth_date = values.birth_date || null;
  c.phone = values.phone.trim() || null;
  c.mobile = values.mobile.trim() || null;
  c.notes = values.notes.trim() || null;
  c.updated_at = agora();
  atualizarEndereco(banco, id, {
    street_type: values.street_type,
    street: values.street,
    number: values.number,
    complement: values.complement,
    neighborhood: values.neighborhood,
  });
  registrarAuditoria(banco, 'citizens', id, 'UPDATE', antes, c);
  salvar(banco);
  return c;
}

/* ---------------------------------------------------------------- equipe --- */

export function demoListTeam(): TeamMember[] {
  return [...carregar().teamMembers].sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export function demoCreateTeamMember(dados: { full_name: string; role_title?: string  | undefined}): TeamMember {
  const banco = carregar();
  const item: TeamMember = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    profile_id: null,
    full_name: dados.full_name.trim().toUpperCase(),
    role_title: dados.role_title?.trim() || null,
    active: true,
    created_at: agora(),
  };
  banco.teamMembers.push(item);
  salvar(banco);
  return item;
}

export function demoUpdateTeamMember(id: string, dados: Partial<Pick<TeamMember, 'full_name' | 'role_title' | 'active' | 'profile_id'>>): void {
  const banco = carregar();
  const item = banco.teamMembers.find((m) => m.id === id);
  if (!item) throw new Error('Servidor não encontrado.');
  Object.assign(item, dados);
  salvar(banco);
}

/* ------------------------------------------------------------ agendamentos - */

export function demoListAppointments(filters: { date?: string | undefined; interviewer_id?: string | undefined; search?: string | undefined; abertos?: boolean | undefined; neighborhood?: string | undefined} = {}): Appointment[] {
  const banco = carregar();
  const termo = normalizar(filters.search ?? '');
  return banco.appointments
    .map((a) => {
      const caso = banco.serviceCases.find((c) => c.id === a.case_id);
      const cidadao = caso ? banco.citizens.find((c) => c.id === caso.citizen_id) : null;
      return {
        ...a,
        case_item: caso
          ? {
              id: caso.id,
              protocol: caso.protocol,
              case_type: caso.case_type,
              citizen_id: caso.citizen_id,
              result: caso.result,
              visit_status: caso.visit_status,
              citizen: cidadao ? { id: cidadao.id, full_name: cidadao.full_name, cpf: cidadao.cpf, nis: cidadao.nis, phone: cidadao.phone, mobile: cidadao.mobile, birth_date: cidadao.birth_date } : null,
              assigned_member: banco.teamMembers.find((m) => m.id === caso.assigned_to) ?? null,
              address: cidadao ? enderecoAtual(banco, cidadao.id) : null,
            }
          : null,
        member: banco.teamMembers.find((m) => m.id === a.assigned_to) ?? null,
      };
    })
    .filter((a) => {
      if (filters.date && a.scheduled_date !== filters.date) return false;
      if (filters.interviewer_id && filters.interviewer_id !== 'todos' && a.assigned_to !== filters.interviewer_id) return false;
      if (filters.abertos && a.status !== 'agendado' && a.status !== 'reagendado') return false;
      if (filters.neighborhood?.trim()) {
        const bairro = a.case_item?.address?.neighborhood ?? '';
        if (bairro.toLocaleLowerCase('pt-BR') !== filters.neighborhood.trim().toLocaleLowerCase('pt-BR')) return false;
      }
      if (termo) {
        const texto = normalizar(`${a.case_item?.citizen?.full_name ?? ''} ${a.case_item?.protocol ?? ''}`);
        if (!texto.includes(termo)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.scheduled_date ?? '').localeCompare(b.scheduled_date ?? '') || (a.scheduled_time ?? '').localeCompare(b.scheduled_time ?? ''));
}

export function demoAssignCase(id: string, memberId: string | null): void {
  const banco = carregar();
  const caso = banco.serviceCases.find((c) => c.id === id);
  if (!caso) throw new Error('Caso não encontrado.');
  const antes = { ...caso };
  caso.assigned_to = memberId;
  caso.updated_at = agora();
  banco.appointments
    .filter((a) => a.case_id === id && (a.status === 'agendado' || a.status === 'reagendado'))
    .forEach((a) => {
      a.assigned_to = memberId;
      a.updated_at = agora();
    });
  banco.visits
    .filter((v) => v.case_id === id && v.status !== 'realizado')
    .forEach((v) => {
      v.interviewer_id = memberId;
      v.updated_at = agora();
    });
  registrarEvento(banco, id, 'edicao', false, antes, caso, ['assigned_to']);
  salvar(banco);
}

export function demoCreateAppointment(dados: { case_id: string; scheduled_date: string; scheduled_time?: string | undefined; assigned_to?: string | undefined; notes?: string  | undefined}): Appointment {
  const banco = carregar();
  const caso = banco.serviceCases.find((c) => c.id === dados.case_id);
  if (!caso) throw new Error('Caso não encontrado.');
  const item: Appointment = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    case_id: dados.case_id,
    scheduled_date: dados.scheduled_date,
    scheduled_time: dados.scheduled_time || null,
    assigned_to: dados.assigned_to || caso.assigned_to,
    status: 'agendado',
    notes: dados.notes || null,
    created_by: USUARIO_DEMO.id,
    created_at: agora(),
    updated_at: agora(),
  };
  banco.appointments.push(item);
  const visit: Visit = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    case_id: caso.id,
    appointment_id: item.id,
    interviewer_id: item.assigned_to,
    scheduled_date: item.scheduled_date,
    scheduled_time: item.scheduled_time,
    actual_date: null,
    status: 'agendado',
    notes: null,
    created_by: USUARIO_DEMO.id,
    created_at: agora(),
    updated_at: agora(),
  };
  banco.visits.push(visit);
  caso.appointment_date = item.scheduled_date;
  caso.appointment_time = item.scheduled_time;
  caso.assigned_to = item.assigned_to;
  caso.visit_status = 'agendado';
  caso.updated_at = agora();
  registrarEvento(banco, caso.id, 'reagendamento', false, null, item, ['appointment_date', 'assigned_to']);
  salvar(banco);
  return item;
}

export function demoUpdateAppointment(id: string, dados: Partial<Pick<Appointment, 'scheduled_date' | 'scheduled_time' | 'assigned_to' | 'status' | 'notes'>>): void {
  const banco = carregar();
  const item = banco.appointments.find((a) => a.id === id);
  if (!item) throw new Error('Agendamento não encontrado.');
  Object.assign(item, dados, { updated_at: agora() });
  const caso = banco.serviceCases.find((c) => c.id === item.case_id);
  if (caso) {
    if (dados.scheduled_date) caso.appointment_date = dados.scheduled_date;
    if (dados.scheduled_time !== undefined) caso.appointment_time = dados.scheduled_time;
    if (dados.assigned_to) caso.assigned_to = dados.assigned_to;
    if (dados.status === 'realizado') caso.visit_status = 'realizado';
    if (dados.status === 'cancelado') caso.visit_status = 'cancelado';
    if (dados.status === 'reagendado') caso.visit_status = 'reagendado';
    caso.updated_at = agora();
  }
  const visit = banco.visits.find((v) => v.appointment_id === id);
  if (visit) {
    if (dados.scheduled_date) visit.scheduled_date = dados.scheduled_date;
    if (dados.scheduled_time !== undefined) visit.scheduled_time = dados.scheduled_time;
    if (dados.assigned_to) visit.interviewer_id = dados.assigned_to;
    if (dados.status === 'realizado') visit.status = 'realizado';
    if (dados.status === 'cancelado') visit.status = 'cancelado';
    visit.updated_at = agora();
  }
  salvar(banco);
}

/* ---------------------------------------------------------------- visitas -- */

export function demoListVisits(filters: {
  status?: VisitStatus | 'todos' | undefined;
  interviewer_id?: string | undefined;
  date?: string | undefined;
  date_from?: string | undefined;
  date_to?: string | undefined;
  neighborhood?: string | undefined;
  search?: string | undefined;
} = {}): Visit[] {
  const banco = carregar();
  const termo = normalizar(filters.search ?? '');
  return banco.visits
    .map((v) => {
      const caso = banco.serviceCases.find((c) => c.id === v.case_id);
      const cidadao = caso ? banco.citizens.find((c) => c.id === caso.citizen_id) : null;
      return {
        ...v,
        case_item: caso
          ? {
              id: caso.id,
              protocol: caso.protocol,
              case_type: caso.case_type,
              citizen_id: caso.citizen_id,
              result: caso.result,
              visit_status: caso.visit_status,
              citizen: cidadao ? { id: cidadao.id, full_name: cidadao.full_name, cpf: cidadao.cpf, nis: cidadao.nis, phone: cidadao.phone, mobile: cidadao.mobile, birth_date: cidadao.birth_date } : null,
              address: cidadao ? enderecoAtual(banco, cidadao.id) : null,
            }
          : null,
        member: banco.teamMembers.find((m) => m.id === v.interviewer_id) ?? null,
        result_item: banco.visitResults.filter((r) => r.visit_id === v.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null,
      };
    })
    .filter((v) => {
      if (filters.status && filters.status !== 'todos' && v.status !== filters.status) return false;
      if (filters.interviewer_id && filters.interviewer_id !== 'todos' && v.interviewer_id !== filters.interviewer_id) return false;
      if (filters.date && v.scheduled_date !== filters.date) return false;
      if (!filters.date && filters.date_from && (!v.scheduled_date || v.scheduled_date < filters.date_from)) return false;
      if (!filters.date && filters.date_to && (!v.scheduled_date || v.scheduled_date > filters.date_to)) return false;
      if (filters.neighborhood?.trim()) {
        const bairro = v.case_item?.address?.neighborhood?.trim() ?? '';
        if (bairro.toLocaleLowerCase('pt-BR') !== filters.neighborhood.trim().toLocaleLowerCase('pt-BR')) return false;
      }
      if (termo) {
        const texto = normalizar(`${v.case_item?.citizen?.full_name ?? ''} ${v.case_item?.citizen?.cpf ?? ''} ${v.case_item?.citizen?.mobile ?? ''} ${v.case_item?.protocol ?? ''}`);
        if (!texto.includes(termo)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.scheduled_date ?? '').localeCompare(a.scheduled_date ?? ''));
}

export function demoUpdateVisit(id: string, dados: Partial<Pick<Visit, 'status' | 'actual_date' | 'notes' | 'interviewer_id' | 'scheduled_date' | 'scheduled_time'>>): void {
  const banco = carregar();
  const item = banco.visits.find((v) => v.id === id);
  if (!item) throw new Error('Visita não encontrada.');
  Object.assign(item, dados, { updated_at: agora() });
  const caso = banco.serviceCases.find((c) => c.id === item.case_id);
  if (caso && dados.status) {
    caso.visit_status = dados.status;
    caso.updated_at = agora();
  }
  registrarEvento(banco, item.case_id, 'visita', false, null, item, ['status', 'actual_date']);
  salvar(banco);
}

export function demoRegisterVisitResult(visitId: string, result: string, notes: string | null): VisitResult {
  const banco = carregar();
  const visit = banco.visits.find((v) => v.id === visitId);
  if (!visit) throw new Error('Visita não encontrada.');
  const res: VisitResult = {
    id: uid(),
    visit_id: visitId,
    result,
    notes,
    created_by: USUARIO_DEMO.id,
    created_by_name: USUARIO_DEMO.full_name,
    created_at: agora(),
  };
  banco.visitResults.push(res);
  visit.status = 'realizado';
  visit.actual_date = visit.actual_date ?? agora();
  visit.updated_at = agora();
  const caso = banco.serviceCases.find((c) => c.id === visit.case_id);
  if (caso) {
    const antes = { ...caso };
    caso.result = result;
    caso.result_detail = notes;
    caso.visit_status = 'realizado';
    caso.updated_at = agora();
    registrarEvento(banco, caso.id, 'visita', false, antes, caso, ['result', 'visit_status']);
  }
  salvar(banco);
  return res;
}

export function demoListPending(): ServiceCase[] {
  const banco = carregar();
  return banco.serviceCases
    .filter((c) => !c.deleted_at && (['agendado', 'pendente', 'reagendado', 'nao_realizado'].includes(c.visit_status) || c.situation === 'urgente' || c.situation === 'prioridade'))
    .map((c) => comRelacoes(banco, c))
    .sort((a, b) => {
      const peso = (x: ServiceCase) => (x.situation === 'urgente' ? 0 : x.situation === 'prioridade' ? 1 : 2);
      return peso(a) - peso(b) || (a.appointment_date ?? '').localeCompare(b.appointment_date ?? '');
    });
}

/* -------------------------------------------------------------- histórico -- */

export function demoListCaseEvents(filters: { search?: string | undefined; case_id?: string | undefined; page?: number | undefined; page_size?: number  | undefined} = {}): Paginated<CaseEvent> {
  const banco = carregar();
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = filters.page_size ?? 30;
  const termo = normalizar(filters.search ?? '');
  let itens = banco.caseEvents
    .map((e) => {
      const caso = banco.serviceCases.find((c) => c.id === e.case_id);
      const cidadao = caso ? banco.citizens.find((c) => c.id === caso.citizen_id) : null;
      return {
        ...e,
        case_item: caso
          ? {
              id: caso.id,
              protocol: caso.protocol,
              case_type: caso.case_type,
              citizen_id: caso.citizen_id,
              citizen: cidadao ? { full_name: cidadao.full_name } : null,
            }
          : null,
      };
    })
    .filter((e) => {
      if (filters.case_id && e.case_id !== filters.case_id) return false;
      if (termo) {
        const texto = normalizar(`${e.case_item?.protocol ?? ''} ${e.case_item?.citizen?.full_name ?? ''} ${e.event_type} ${e.actor_name ?? ''}`);
        if (!texto.includes(termo)) return false;
      }
      return true;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const total = itens.length;
  const inicio = (page - 1) * pageSize;
  return { items: itens.slice(inicio, inicio + pageSize), total, page, page_size: pageSize };
}

export function demoListAuditLogs(): AuditLog[] {
  return [...carregar().auditLogs].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/* ---------------------------------------------------------------- buscas --- */

export function demoGlobalSearch(term: string) {
  const banco = carregar();
  const t = normalizar(term);
  const digitos = somenteDigitos(term);
  const citizens = banco.citizens
    .filter((c) => {
      if (!t) return false;
      const texto = normalizar(`${c.full_name} ${c.cpf ?? ''} ${c.nis ?? ''}`);
      return texto.includes(t) || (digitos.length >= 3 && texto.includes(digitos));
    })
    .slice(0, 5);
  const cases = banco.serviceCases
    .filter((c) => {
      if (c.deleted_at || !t) return false;
      const cidadao = banco.citizens.find((ci) => ci.id === c.citizen_id);
      const texto = normalizar(`${c.protocol} ${cidadao?.full_name ?? ''} ${cidadao?.cpf ?? ''}`);
      return texto.includes(t) || (digitos.length >= 3 && texto.includes(digitos));
    })
    .slice(0, 5)
    .map((c) => comRelacoes(banco, c));
  return { citizens, cases };
}

export function demoFindDuplicates(cpf: string, fullName: string, birthDate: string | null): DuplicateMatch[] {
  const banco = carregar();
  const digitos = somenteDigitos(cpf);
  const resultado: DuplicateMatch[] = [];
  if (digitos.length === 11) {
    banco.citizens
      .filter((c) => c.cpf === digitos)
      .forEach((c) => resultado.push({ kind: 'citizen_cpf', id: c.id, label: `${c.full_name} · CPF ${c.cpf}` }));
  }
  if (fullName && birthDate) {
    const nomeNorm = normalizar(fullName);
    banco.citizens
      .filter((c) => c.birth_date === birthDate && normalizar(c.full_name) === nomeNorm)
      .forEach((c) => {
        if (!resultado.some((r) => r.id === c.id)) {
          resultado.push({ kind: 'citizen_nome_nascimento', id: c.id, label: `${c.full_name} · nasc. ${c.birth_date}` });
        }
      });
  }
  return resultado;
}

/* -------------------------------------------------------- configurações ---- */

export function demoListLookups(category?: string | undefined, onlyActive = true): LookupOption[] {
  return carregar()
    .lookupOptions.filter((l) => (!category || l.category === category) && (!onlyActive || l.active))
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function demoCreateLookup(dados: { category: string; label: string; value?: string | undefined; sort_order?: number  | undefined}): LookupOption {
  const banco = carregar();
  const item: LookupOption = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    category: dados.category,
    label: dados.label.trim(),
    value: (dados.value || normalizar(dados.label)).replace(/\s+/g, '_'),
    sort_order: dados.sort_order ?? 99,
    active: true,
    color: null,
    created_at: agora(),
  };
  banco.lookupOptions.push(item);
  salvar(banco);
  return item;
}

export function demoUpdateLookup(id: string, dados: Partial<Pick<LookupOption, 'label' | 'value' | 'sort_order' | 'active'>>): void {
  const banco = carregar();
  const item = banco.lookupOptions.find((l) => l.id === id);
  if (!item) throw new Error('Opção não encontrada.');
  Object.assign(item, dados);
  salvar(banco);
}

export function demoSaveOrganizationSettings(
  category: string,
  settings: { key: string; value: string }[],
): void {
  const banco = carregar();
  for (const setting of settings) {
    const existente = banco.lookupOptions.find((item) => item.category === category && item.label === setting.key);
    if (existente) {
      existente.value = setting.value;
      existente.active = true;
    } else {
      banco.lookupOptions.push({
        id: uid(),
        organization_id: ORG_PADRAO.id,
        category,
        label: setting.key,
        value: setting.value,
        sort_order: 0,
        active: true,
        color: null,
        created_at: agora(),
      });
    }
  }
  salvar(banco);
}

export function demoSetLookupOptionActive(category: string, label: string, active: boolean): void {
  const banco = carregar();
  const nome = label.trim().toUpperCase();
  const existente = banco.lookupOptions.find((item) =>
    item.category === category && item.label.trim().toUpperCase() === nome
  );
  if (existente) {
    existente.active = active;
  } else {
    banco.lookupOptions.push({
      id: uid(),
      organization_id: ORG_PADRAO.id,
      category,
      label: nome,
      value: nome.replace(/\s+/g, '_'),
      sort_order: 99,
      active,
      color: null,
      created_at: agora(),
    });
  }
  salvar(banco);
}

export function demoListReferenceYears(): ReferenceYear[] {
  return [...carregar().referenceYears].sort((a, b) => b.year - a.year);
}

export function demoCreateReferenceYear(year: number, label?: string): ReferenceYear {
  const banco = carregar();
  if (banco.referenceYears.some((y) => y.year === year)) throw new Error('Ano já cadastrado.');
  const item: ReferenceYear = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    year,
    label: label || `Exercício ${year}`,
    active: true,
    created_at: agora(),
  };
  banco.referenceYears.push(item);
  salvar(banco);
  return item;
}

export function demoUpdateReferenceYear(id: string, dados: Partial<Pick<ReferenceYear, 'label' | 'active'>>): void {
  const banco = carregar();
  const item = banco.referenceYears.find((y) => y.id === id);
  if (!item) throw new Error('Ano não encontrado.');
  Object.assign(item, dados);
  salvar(banco);
}

export function demoGetOrganization(): Organization {
  return carregar().organizations[0] ?? {...ORG_PADRAO, created_at: "2026-01-01T00:00:00Z"};
}

export function demoUpdateOrganization(dados: Partial<Pick<Organization, 'name' | 'acronym' | 'city' | 'state'>>): Organization {
  const banco = carregar();
  const item = banco.organizations[0];
  if (!item) throw new Error("Organização não encontrada.");
  Object.assign(item, dados);
  salvar(banco);
  return item;
}

/* -------------------------------------------------------------- importação - */

export function demoListImportBatches(): ImportBatch[] {
  return [...carregar().importBatches].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function demoImportRows(linhas: ImportPreviewRow[], filename: string, importedBy: string): ImportBatch {
  const banco = carregar();
  let imported = 0;
  let duplicates = 0;
  let errors = 0;

  linhas.forEach((linha) => {
    if (!linha.valid) {
      errors += 1;
      return;
    }
    if (linha.legacy_id && banco.serviceCases.some((c) => c.legacy_id === linha.legacy_id && c.case_type === linha.case_type)) {
      duplicates += 1;
      return;
    }
    const { citizen } = acharOuCriarCidadao(banco, {
      full_name: linha.full_name,
      cpf: linha.cpf,
      birth_date: linha.birth_date,
      mobile: linha.mobile,
    });
    atualizarEndereco(banco, citizen.id, {
      street_type: linha.street_type,
      street: linha.street,
      number: linha.number,
      neighborhood: linha.neighborhood,
    });
    const item: ServiceCase = {
      id: uid(),
      organization_id: ORG_PADRAO.id,
      protocol: '',
      case_type: linha.case_type,
      citizen_id: citizen.id,
      reference_year_id: proximoAnoRef(banco, linha.appointment_date),
      appointment_date: linha.appointment_date || null,
      appointment_time: linha.appointment_time || null,
      situation: (linha.situation.toLowerCase() || null) as Situation | null,
      visit_status: linha.visit_status,
      observation: linha.observation || null,
      result: linha.result || null,
      result_detail: linha.result_detail || null,
      assigned_to: banco.teamMembers.find((m) => normalizar(m.full_name) === normalizar(linha.interviewer_name))?.id ?? null,
      reception_id: banco.teamMembers.find((m) => normalizar(m.full_name) === normalizar(linha.reception_name))?.id ?? null,
      legacy_id: linha.legacy_id || null,
      origin: 'importacao',
      created_by: USUARIO_DEMO.id,
      created_by_name: USUARIO_DEMO.full_name,
      created_at: agora(),
      updated_by: null,
      updated_by_name: null,
      updated_at: agora(),
      deleted_at: null,
      deleted_by: null,
      deleted_reason: null,
    };
    item.protocol = gerarProtocolo(banco, linha.case_type, linha.appointment_date);
    banco.serviceCases.push(item);
    const appt: Appointment = {
      id: uid(),
      organization_id: ORG_PADRAO.id,
      case_id: item.id,
      scheduled_date: item.appointment_date,
      scheduled_time: item.appointment_time,
      assigned_to: item.assigned_to,
      status: statusFromVisit(item.visit_status),
      notes: null,
      created_by: USUARIO_DEMO.id,
      created_at: agora(),
      updated_at: agora(),
    };
    banco.appointments.push(appt);
    const visit: Visit = {
      id: uid(),
      organization_id: ORG_PADRAO.id,
      case_id: item.id,
      appointment_id: appt.id,
      interviewer_id: item.assigned_to,
      scheduled_date: item.appointment_date,
      scheduled_time: item.appointment_time,
      actual_date: linha.visit_date || null,
      status: item.visit_status,
      notes: null,
      created_by: USUARIO_DEMO.id,
      created_at: agora(),
      updated_at: agora(),
    };
    banco.visits.push(visit);
    if (item.result) {
      banco.visitResults.push({
        id: uid(),
        visit_id: visit.id,
        result: item.result,
        notes: item.result_detail,
        created_by: USUARIO_DEMO.id,
        created_by_name: USUARIO_DEMO.full_name,
        created_at: agora(),
      });
    }
    registrarEvento(banco, item.id, 'importacao', false, null, item);
    imported += 1;
  });

  const batch: ImportBatch = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    filename,
    status: 'concluida',
    total_rows: linhas.length,
    imported_rows: imported,
    duplicate_rows: duplicates,
    error_rows: errors,
    summary: { importado_por: importedBy },
    created_by: USUARIO_DEMO.id,
    created_at: agora(),
    finished_at: agora(),
  };
  banco.importBatches.push(batch);
  registrarAuditoria(banco, 'import_batches', batch.id, 'INSERT', null, batch);
  salvar(banco);
  return batch;
}

/* -------------------------------------------------------------- usuários ---- */

export function demoListUsers(): UserWithRole[] {
  const banco = carregar();
  return banco.profiles.map((p) => {
    const role = banco.userRoles.find((r) => r.user_id === p.id);
    return { ...p, role: role?.role ?? 'consulta', user_role_id: role?.id };
  });
}

export function demoUpdateUser(id: string, dados: Partial<Pick<Profile, 'full_name' | 'phone' | 'active'>>): void {
  const banco = carregar();
  const p = banco.profiles.find((x) => x.id === id);
  if (!p) throw new Error('Usuário não encontrado.');
  Object.assign(p, dados, { updated_at: agora() });
  salvar(banco);
}

export function demoUpdateUserRole(userId: string, role: AppRole): void {
  const banco = carregar();
  const existente = banco.userRoles.find((r) => r.user_id === userId);
  if (existente) existente.role = role;
  else banco.userRoles.push({ id: uid(), user_id: userId, role, created_at: agora() });
  salvar(banco);
}

export function demoCreateUser(dados: { full_name: string; email: string; role: AppRole; phone?: string  | undefined}): UserWithRole {
  const banco = carregar();
  if (banco.profiles.some((p) => p.email.toLowerCase() === dados.email.toLowerCase())) {
    throw new Error('Já existe um usuário com este e-mail.');
  }
  const profile: Profile = {
    id: uid(),
    organization_id: ORG_PADRAO.id,
    full_name: dados.full_name.trim(),
    email: dados.email.trim().toLowerCase(),
    phone: dados.phone || null,
    active: true,
    created_at: agora(),
    updated_at: agora(),
    monthly_visit_goal: 60,
  };
  banco.profiles.push(profile);
  banco.userRoles.push({ id: uid(), user_id: profile.id, role: dados.role, created_at: agora() });
  salvar(banco);
  return { ...profile, role: dados.role };
}

/* ---------------------------------------------------------- notificações ---- */

export function demoListNotifications(): Notification[] {
  const banco = carregar();
  const hoje = dataHoje();
  const jaNotificados = new Set(
    banco.notifications.filter((n) => n.created_at.slice(0, 10) === hoje).map((n) => n.link ?? ''),
  );
  let mudou = false;
  banco.serviceCases
    .filter(
      (c) =>
        !c.deleted_at &&
        (c.situation === 'urgente' ||
          (['agendado', 'pendente', 'reagendado', 'nao_realizado'].includes(c.visit_status) &&
            c.appointment_date !== null &&
            c.appointment_date <= hoje)),
    )
    .forEach((c) => {
      const link = `/casos/${c.id}`;
      if (jaNotificados.has(link)) return;
      const cidadao = banco.citizens.find((ci) => ci.id === c.citizen_id);
      const atrasado = c.appointment_date !== null && c.appointment_date < hoje;
      const urgente = c.situation === 'urgente';
      banco.notifications.push({
        id: uid(),
        organization_id: ORG_PADRAO.id,
        user_id: null,
        title: urgente ? 'Caso urgente pendente' : atrasado ? 'Visita em atraso' : 'Visita pendente',
        message: `${c.protocol} — ${cidadao?.full_name ?? 'Cidadão'} · agendado para ${c.appointment_date ?? 'data não informada'}`,
        type: urgente ? 'urgente' : atrasado ? 'atraso' : 'pendente',
        link,
        read_at: null,
        created_at: agora(),
      });
      jaNotificados.add(link);
      mudou = true;
    });
  if (mudou) salvar(banco);
  return [...banco.notifications].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function demoMarkNotificationRead(id: string): void {
  const banco = carregar();
  const n = banco.notifications.find((x) => x.id === id);
  if (n) n.read_at = agora();
  salvar(banco);
}
