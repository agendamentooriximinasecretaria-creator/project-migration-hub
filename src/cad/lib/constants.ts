import type {
  AppRole,
  CaseType,
  Situation,
  VisitStatus,
  AppointmentStatus,
} from './types';

export const ORG_PADRAO = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Organização de demonstração',
  acronym: 'DEMO',
  city: null,
  state: null,
};

export const ROLES: { value: AppRole; label: string; description: string }[] = [
  { value: 'super_admin', label: 'Super administrador', description: 'Gestão global da plataforma e das organizações.' },
  { value: 'admin', label: 'Administrador', description: 'Gestão completa do sistema.' },
  { value: 'coordenador', label: 'Coordenador', description: 'Equipe, distribuição e acompanhamento.' },
  { value: 'recepcao', label: 'Recepção', description: 'Cadastro e agendamento.' },
  { value: 'entrevistador', label: 'Entrevistador', description: 'Visitas e registros de resultados.' },
  { value: 'consulta', label: 'Consulta', description: 'Visualização autorizada.' },
  { value: 'auditor', label: 'Auditor', description: 'Histórico e auditoria.' },
];

export const ROLE_LABEL: Record<AppRole, string> = ROLES.reduce(
  (acc, item) => ({ ...acc, [item.value]: item.label }),
  {} as Record<AppRole, string>,
);

export const ROLE_TONE: Record<AppRole, string> = {
  super_admin: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
  admin: 'bg-brand-50 text-brand-700 ring-brand-200',
  coordenador: 'bg-violet-50 text-violet-700 ring-violet-200',
  recepcao: 'bg-sky-50 text-sky-700 ring-sky-200',
  entrevistador: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  consulta: 'bg-slate-100 text-slate-700 ring-slate-200',
  auditor: 'bg-amber-50 text-amber-700 ring-amber-200',
};

export const CASE_TYPES: { value: CaseType; label: string }[] = [
  { value: 'inclusao', label: 'Inclusão técnica' },
  { value: 'atualizacao', label: 'Atualização cadastral' },
];

export const CASE_TYPE_LABEL: Record<CaseType, string> = {
  inclusao: 'Inclusão técnica',
  atualizacao: 'Atualização cadastral',
};

export const SITUATIONS: { value: Situation; label: string }[] = [
  { value: 'urgente', label: 'Urgente' },
  { value: 'prioridade', label: 'Prioridade' },
  { value: 'normal', label: 'Normal' },
  { value: 'reagendado', label: 'Reagendado' },
];

export const SITUATION_LABEL: Record<Situation, string> = {
  urgente: 'Urgente',
  prioridade: 'Prioridade',
  normal: 'Normal',
  reagendado: 'Reagendado',
};

export const SITUATION_TONE: Record<Situation, string> = {
  urgente: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-900',
  prioridade: 'bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:ring-orange-900',
  normal: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700',
  reagendado: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:ring-sky-900',
};

export const SITUATION_INDICATOR_TONE: Record<Situation, string> = {
  urgente: 'bg-rose-500 dark:bg-rose-400',
  prioridade: 'bg-orange-500 dark:bg-orange-400',
  normal: 'bg-slate-500 dark:bg-slate-400',
  reagendado: 'bg-sky-500 dark:bg-sky-400',
};

export const VISIT_STATUSES: { value: VisitStatus; label: string }[] = [
  { value: 'agendado', label: 'Agendado' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'realizado', label: 'Realizado' },
  { value: 'reagendado', label: 'Reagendado' },
  { value: 'nao_realizado', label: 'Não realizado' },
  { value: 'cancelado', label: 'Cancelado' },
];

export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  agendado: 'Agendado',
  pendente: 'Pendente',
  realizado: 'Realizado',
  reagendado: 'Reagendado',
  nao_realizado: 'Não realizado',
  cancelado: 'Cancelado',
};

export const VISIT_STATUS_TONE: Record<VisitStatus, string> = {
  agendado: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:ring-sky-900',
  pendente: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900',
  realizado: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900',
  reagendado: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950/40 dark:text-violet-200 dark:ring-violet-900',
  nao_realizado: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:ring-rose-900',
  cancelado: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700',
};

export const VISIT_STATUS_INDICATOR_TONE: Record<VisitStatus, string> = {
  agendado: 'bg-sky-500 dark:bg-sky-400',
  pendente: 'bg-amber-500 dark:bg-amber-400',
  realizado: 'bg-emerald-500 dark:bg-emerald-400',
  reagendado: 'bg-violet-500 dark:bg-violet-400',
  nao_realizado: 'bg-rose-500 dark:bg-rose-400',
  cancelado: 'bg-slate-500 dark:bg-slate-400',
};

type StatusSelectPresentation = { tone?: string; indicatorClassName?: string };

export function getVisitStatusSelectPresentation(value: string): StatusSelectPresentation {
  const tone = VISIT_STATUS_TONE[value as VisitStatus];
  const indicatorClassName = VISIT_STATUS_INDICATOR_TONE[value as VisitStatus];
  return tone && indicatorClassName ? { tone, indicatorClassName } : {};
}

export function getSituationSelectPresentation(value: string): StatusSelectPresentation {
  const tone = SITUATION_TONE[value as Situation];
  const indicatorClassName = SITUATION_INDICATOR_TONE[value as Situation];
  return tone && indicatorClassName ? { tone, indicatorClassName } : {};
}

export const APPOINTMENT_STATUS_TONE: Record<AppointmentStatus, string> = {
  agendado: VISIT_STATUS_TONE.agendado,
  realizado: VISIT_STATUS_TONE.realizado,
  reagendado: VISIT_STATUS_TONE.reagendado,
  cancelado: VISIT_STATUS_TONE.cancelado,
};

export const VISIT_STATUS_CHART_COLOR: Record<VisitStatus, string> = {
  agendado: '#0ea5e9',
  pendente: '#f59e0b',
  realizado: '#10b981',
  reagendado: '#8b5cf6',
  nao_realizado: '#f43f5e',
  cancelado: '#64748b',
};

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  agendado: 'Agendado',
  realizado: 'Realizado',
  reagendado: 'Reagendado',
  cancelado: 'Cancelado',
};

export const STREET_TYPES = ['RUA', 'TRAVESSA', 'AVENIDA', 'BECO', 'RAMAL', 'ESTRADA', 'CONJUNTO', 'OUTRO'];

export const BENEFITS: { value: string; label: string }[] = [
  { value: 'BOLSA_FAMILIA', label: 'Bolsa Família' },
  { value: 'BPC_87', label: 'BPC 87' },
  { value: 'BPC_88', label: 'BPC 88' },
  { value: 'APOSENTADORIA', label: 'Aposentadoria' },
  { value: 'PENSAO_POS_MORTE', label: 'Pensão pós-morte' },
  { value: 'APOSENTADORIA_E_PENSAO', label: 'Aposentadoria & Pensão' },
];

export const RESULTS: { value: string; label: string }[] = [
  { value: 'AGENDADO_AO_CAD', label: 'Agendado ao CAD' },
  { value: 'CADASTRO_FEITO_NA_VISITA', label: 'Cadastro feito na visita' },
  { value: 'CADASTRO_REALIZADO_NO_CAD', label: 'Cadastro realizado no CAD' },
  { value: 'CADASTRO_JA_FEITO', label: 'Cadastro já feito' },
  { value: 'ATUALIZACAO_FEITA_NA_VISITA', label: 'Atualização feita na visita' },
  { value: 'ATUALIZACAO_REALIZADA_NO_CAD', label: 'Atualização realizada no CAD' },
  { value: 'CASA_FECHADA', label: 'Casa fechada' },
  { value: 'ENDERECO_NAO_ENCONTRADO', label: 'Endereço não encontrado' },
  { value: 'VIAJANDO', label: 'Viajando' },
  { value: 'MUDOU_DE_ENDERECO', label: 'Mudou de endereço' },
  { value: 'NAO_SE_ENQUADRA', label: 'Não se enquadra nos requisitos' },
  { value: 'OUTRO', label: 'Outro (descrever)' },
];

export const RESULT_LABEL: Record<string, string> = Object.fromEntries(
  RESULTS.map((r) => [r.value, r.label]),
);

export const CASE_EVENT_LABEL: Record<string, string> = {
  criacao: 'Caso criado',
  importacao: 'Importado da planilha',
  edicao: 'Dados editados',
  visita: 'Visita atualizada',
  reagendamento: 'Reagendado',
  exclusao: 'Caso excluído',
  restauracao: 'Caso restaurado',
  anexo: 'Documento anexado',
};

export const FIELD_LABEL: Record<string, string> = {
  protocol: 'Protocolo',
  case_type: 'Tipo de atendimento',
  citizen_id: 'Cidadão',
  reference_year_id: 'Ano de referência',
  appointment_date: 'Data do agendamento',
  appointment_time: 'Horário',
  situation: 'Situação',
  visit_status: 'Status da visita',
  observation: 'Observação',
  result: 'Resultado',
  result_detail: 'Detalhe do resultado',
  assigned_to: 'Responsável',
  reception_id: 'Recepção',
  full_name: 'Nome',
  cpf: 'CPF',
  nis: 'NIS',
  birth_date: 'Nascimento',
  mobile: 'Celular',
  phone: 'Telefone',
  street_type: 'Tipo de logradouro',
  street: 'Endereço',
  number: 'Número',
  complement: 'Complemento',
  neighborhood: 'Bairro',
  deleted_at: 'Excluído em',
  deleted_reason: 'Motivo da exclusão',
  status: 'Status',
  actual_date: 'Data da visita',
};

export const LOOKUP_CATEGORIES: { value: string; label: string }[] = [
  { value: 'situation', label: 'Situação / Prioridade' },
  { value: 'visit_status', label: 'Status da visita' },
  { value: 'result', label: 'Resultado da visita' },
  { value: 'street_type', label: 'Tipo de logradouro' },
  { value: 'benefit', label: 'Benefício' },
  { value: 'appointment_time', label: 'Horários de atendimento' },
  { value: 'neighborhood', label: 'Bairros cadastrados' },
];

/* Compatibilidade com nomes antigos usados em telas herdadas */
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const PAPEIS = ROLES;
export const PAPEL_ROTULO = ROLE_LABEL;
export const TIPO_REGISTRO_ROTULO = CASE_TYPE_LABEL;
