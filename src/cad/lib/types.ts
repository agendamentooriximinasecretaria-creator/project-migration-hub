/* ============================================================================
 * Modelo de domínio — CAD Visita
 * Espelha as tabelas propostas para o Supabase externo.
 * ========================================================================== */

export type AppRole =
  | 'super_admin'
  | 'admin'
  | 'coordenador'
  | 'recepcao'
  | 'entrevistador'
  | 'consulta'
  | 'auditor';

export type CaseType = 'inclusao' | 'atualizacao';
export type Situation = 'urgente' | 'prioridade' | 'normal' | 'reagendado';
export type VisitStatus =
  | 'agendado'
  | 'realizado'
  | 'reagendado'
  | 'pendente'
  | 'nao_realizado'
  | 'cancelado';
export type AppointmentStatus = 'agendado' | 'realizado' | 'reagendado' | 'cancelado';

export type BillingCycle = 'monthly' | 'annual' | 'exempt';
export type OrganizationType = 'public' | 'private';

export interface CadMasterPixSettings {
  id: 'platform';
  recipient_name: string | null;
  recipient_document: string | null;
  pix_key: string | null;
  bank_name: string | null;
  bank_branch: string | null;
  bank_account: string | null;
  billing_contact: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface OrganizationPlan {
  id: string;
  organization_type: OrganizationType;
  name: string;
  monthly_fee: number;
  billing_cycle: BillingCycle;
  due_day: number;
  max_users: number;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Organization {
  organization_type?: OrganizationType;
  plan_id?: string | null;
  plan_name?: string;
  monthly_fee?: number;
  billing_cycle?: BillingCycle;
  due_day?: number | null;
  max_users?: number;
  contract_notes?: string | null;
  module_igd_pbf?: boolean;
  module_field_gps?: boolean;
  module_cecad_import?: boolean;
  id: string;
  name: string;
  acronym: string | null;
  city: string | null;
  state: string | null;
  slug?: string | null;
  status?: 'active' | 'suspended' | null;
  is_template?: boolean;
  logo_url?: string | null;
  prefeitura_cnpj?: string | null;
  social_assistance_fund_name?: string | null;
  cadunico_total_families?: number | null;
  cadunico_manager_name?: string | null;
  social_assistance_secretary_name?: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  organization_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
  monthly_visit_goal?: number;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: AppRole;
  created_at: string;
}

export interface UserWithRole extends Profile {
  role: AppRole;
  user_role_id?: string | undefined;
  organization?: Organization | null;
}

export interface TeamOperationalMetric {
  team_member_id: string;
  pending_cases: number;
  completed_visits: number;
  success_visits: number;
  difficulty_visits: number;
}

export interface TeamMember {
  id: string;
  organization_id: string;
  profile_id: string | null;
  full_name: string;
  role_title: string | null;
  active: boolean;
  created_at: string;
  monthly_visit_goal?: number | null;
}

export interface Citizen {
  id: string;
  organization_id: string;
  full_name: string;
  cpf: string | null;
  nis: string | null;
  birth_date: string | null;
  phone: string | null;
  mobile: string | null;
  notes: string | null;
  active: boolean;
  social_benefits?: string[];
  cadunico_last_updated_at?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  deleted_by?: string | null;
  deleted_reason?: string | null;
}

export interface CitizenDependent {
  id: string; organization_id: string; citizen_id: string; full_name: string; kinship: string;
  cpf: string | null; nis: string | null; birth_date: string | null; is_pcd: boolean; is_pregnant: boolean;
  created_at: string; updated_at: string;
}

export interface CitizenAddress {
  id: string;
  citizen_id: string;
  neighborhood: string | null;
  street_type: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  city: string | null;
  state: string | null;
  is_current: boolean;
  created_at: string;
  created_by: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  deleted_reason?: string | null;
}

export interface ReferenceYear {
  id: string;
  organization_id: string;
  year: number;
  label: string | null;
  active: boolean;
  created_at: string;
}

export interface LookupOption {
  id: string;
  organization_id: string;
  category: string;
  label: string;
  value: string;
  sort_order: number;
  active: boolean;
  color: string | null;
  created_at: string;
}

export interface ServiceCase {
  id: string;
  organization_id: string;
  protocol: string;
  case_type: CaseType;
  citizen_id: string;
  reference_year_id: string | null;
  appointment_date: string | null;
  appointment_time: string | null;
  situation: Situation | null;
  visit_status: VisitStatus;
  observation: string | null;
  result: string | null;
  result_detail: string | null;
  assigned_to: string | null;
  reception_id: string | null;
  legacy_id: string | null;
  origin: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_by: string | null;
  updated_by_name: string | null;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  deleted_reason: string | null;

  // joins (apenas leitura)
  citizen?: Citizen | null | undefined;
  address?: CitizenAddress | null | undefined;
  assigned_member?: Pick<TeamMember, 'id' | 'full_name'> | null;
  reception_member?: Pick<TeamMember, 'id' | 'full_name'> | null;
  reference_year?: Pick<ReferenceYear, 'id' | 'year'> | null;
}

export interface Appointment {
  id: string;
  organization_id: string;
  case_id: string;
  scheduled_date: string | null;
  scheduled_time: string | null;
  assigned_to: string | null;
  status: AppointmentStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  case_item?: Pick<ServiceCase, 'id' | 'protocol' | 'case_type' | 'citizen_id' | 'result' | 'visit_status'> & {
    citizen?: Pick<Citizen, 'id' | 'full_name' | 'cpf' | 'mobile' | 'phone' | 'birth_date'> | null;
    address?: Pick<CitizenAddress, 'neighborhood' | 'street' | 'number' | 'street_type' | 'complement' | 'city' | 'state'> | null;
  } | null;
  member?: Pick<TeamMember, 'id' | 'full_name'> | null;
}

export interface Visit {
  id: string;
  organization_id: string;
  case_id: string;
  appointment_id: string | null;
  interviewer_id: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  actual_date: string | null;
  status: VisitStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  case_item?: Pick<ServiceCase, 'id' | 'protocol' | 'case_type' | 'citizen_id' | 'result' | 'visit_status'> & {
    citizen?: (Pick<Citizen, 'id' | 'full_name' | 'cpf' | 'phone' | 'mobile' | 'birth_date'> & { nis?: string | null }) | null;
    address?: Pick<CitizenAddress, 'neighborhood' | 'street' | 'number' | 'street_type' | 'complement' | 'city' | 'state'> | null;
  } | null;
  member?: Pick<TeamMember, 'id' | 'full_name'> | null;
  result_item?: VisitResult | null | undefined;
}

export interface VisitResult {
  id: string;
  visit_id: string;
  result: string;
  notes: string | null;
  created_by: string | null;
  created_by_name: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  captured_at?: string | null;
  signature_base64?: string | null;
  signed_by_name?: string | null;
  signed_by_cpf?: string | null;
  created_at: string;
}

export interface CaseEvent {
  id: number;
  case_id: string;
  event_type: string;
  changed_fields: string[] | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: string;
  case_item?: Pick<ServiceCase, 'id' | 'protocol' | 'case_type' | 'citizen_id'> & {
    citizen?: Pick<Citizen, 'full_name'> | null;
  } | null;
}

export interface ImportBatch {
  id: string;
  organization_id: string;
  filename: string;
  status: 'processando' | 'aguardando_revisao' | 'concluida' | 'erro';
  total_rows: number;
  imported_rows: number;
  duplicate_rows: number;
  error_rows: number;
  summary: Record<string, unknown> | null;
  created_by: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface AuditLog {
  id: number;
  organization_id: string | null;
  table_name: string;
  record_id: string | null;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  actor_id: string | null;
  actor_name: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  organization_id: string;
  user_id: string | null;
  title: string;
  message: string | null;
  type: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

/* ------------------------------------------------------------- filtros ---- */

export interface CaseFilters {
  search?: string | undefined;
  case_type?: CaseType | 'todos' | undefined;
  visit_status?: VisitStatus | 'todos' | undefined;
  visit_statuses?: VisitStatus[] | undefined;
  appointment_date_before?: string | undefined;
  situation?: Situation | 'todos' | undefined;
  result?: string | 'todos' | undefined;
  interviewer_id?: string | 'todos' | undefined;
  neighborhood?: string | 'todos' | undefined;
  year?: number | 'todos' | undefined;
  month?: number | 'todos' | undefined;
  include_deleted?: boolean | undefined;
  page?: number | undefined;
  page_size?: number | undefined;
}

export interface DashboardFilters {
  year?: number | 'todos' | undefined;
  month?: number | 'todos' | undefined;
  neighborhood?: string | 'todos' | undefined;
  interviewer_id?: string | 'todos' | undefined;
  situation?: Situation | 'todos' | undefined;
  case_type?: CaseType | 'todos' | undefined;
}

export interface DashboardMetrics {
  citizens: number;
  inclusions: number;
  updates: number;
  visits_done: number;
  visits_pending: number;
  urgent: number;
  visit_status: { status: VisitStatus; total: number }[];
  monthly: { month: string; inclusions: number; updates: number }[];
  by_interviewer: { name: string; total: number }[];
  by_result: { result: string; total: number }[];
  by_neighborhood: { neighborhood: string; total: number }[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/* ------------------------------------------------------- formulários ------ */

export interface CaseFormValues {
  citizen_id?: string | undefined;
  case_type: CaseType;
  reference_year_id?: string | undefined;
  full_name: string;
  cpf: string;
  nis: string;
  birth_date: string;
  mobile: string;
  phone: string;
  street_type: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  appointment_date: string;
  appointment_time: string;
  situation: Situation | '';
  visit_status: VisitStatus;
  observation: string;
  result: string;
  result_detail: string;
  assigned_to: string;
  reception_id: string;
}

export interface CitizenFormValues {
  full_name: string;
  cpf: string;
  nis: string;
  birth_date: string;
  phone: string;
  mobile: string;
  notes: string;
  street_type: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  social_benefits?: string[] | undefined;
  cadunico_last_updated_at?: string | undefined;
}

export interface ImportPreviewRow {
  row: number;
  case_type: CaseType;
  full_name: string;
  cpf: string;
  nis: string;
  birth_date: string;
  mobile: string;
  neighborhood: string;
  street_type: string;
  street: string;
  number: string;
  appointment_date: string;
  appointment_time: string;
  visit_date?: string | undefined;
  situation: string;
  visit_status: VisitStatus;
  observation: string;
  result: string;
  result_detail: string;
  interviewer_name: string;
  reception_name: string;
  legacy_id: string;
  issue: string | null;
  duplicate: boolean;
  valid: boolean;
}

export interface DuplicateMatch {
  kind: 'citizen_cpf' | 'citizen_nome_nascimento' | 'case_legacy' | 'case_batch';
  id: string;
  label: string;
}

export type FormularioAgendamento = CaseFormValues;
export type Agendamento = ServiceCase;
export type Usuario = UserWithRole;
export type Pessoa = Citizen;
