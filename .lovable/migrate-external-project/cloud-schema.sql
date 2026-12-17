-- ============================================================================
-- CAD Visita — Sistema Integrado de Gestão de Visitas Domiciliares
-- Migration 01: esquema relacional completo
-- ----------------------------------------------------------------------------
-- IMPORTANTE: execute este arquivo em um projeto Supabase NOVO/dedicado ao CAD
-- Visita. Não reutilize o banco do Plantão Inteligente (ele já tem tabelas
-- "profiles" e "user_roles" com outra estrutura).
-- ============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";
create extension if not exists "unaccent";

-- ------------------------------------------------------------- enums --------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum (
      'admin', 'coordenador', 'recepcao', 'entrevistador', 'consulta', 'auditor'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'case_type') then
    create type public.case_type as enum ('inclusao', 'atualizacao');
  end if;
  if not exists (select 1 from pg_type where typname = 'situation') then
    create type public.situation as enum ('urgente', 'prioridade', 'normal', 'reagendado');
  end if;
  if not exists (select 1 from pg_type where typname = 'visit_status') then
    create type public.visit_status as enum (
      'agendado', 'realizado', 'reagendado', 'pendente', 'nao_realizado', 'cancelado'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'appointment_status') then
    create type public.appointment_status as enum ('agendado', 'realizado', 'reagendado', 'cancelado');
  end if;
  if not exists (select 1 from pg_type where typname = 'import_status') then
    create type public.import_status as enum ('processando', 'aguardando_revisao', 'concluida', 'erro');
  end if;
end
$$;

-- ----------------------------------------------------- organizações ---------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  acronym text,
  city text,
  state text,
  created_at timestamptz not null default now()
);

insert into public.organizations (id, name, acronym, city, state)
values (
  '00000000-0000-4000-8000-000000000001',
  'Secretaria Municipal de Assistência Social · Terra Santa',
  'SEMAS', 'Terra Santa', 'PA'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------- perfis ----------
-- profiles.id = auth.users.id (1:1). O papel principal fica em user_roles.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  full_name text not null,
  email text not null unique,
  phone text,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- Cria/atualiza perfil e papel padrão quando um usuário nasce no Auth.
create or replace function public.fn_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.app_role;
begin
  v_role := 'consulta'::public.app_role;

  insert into public.profiles (id, organization_id, full_name, email, phone)
  values (
    new.id,
    '00000000-0000-4000-8000-000000000001',
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do update
    set full_name = coalesce(nullif(trim(excluded.full_name), ''), public.profiles.full_name),
        email = excluded.email;

  insert into public.user_roles (user_id, role)
  values (new.id, v_role)
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_handle_new_user on auth.users;
create trigger trg_handle_new_user
  after insert on auth.users
  for each row execute function public.fn_handle_new_user();

-- Backfill de usuários já existentes (entram como consulta; admin ajusta depois).
insert into public.profiles (id, organization_id, full_name, email)
select u.id,
       '00000000-0000-4000-8000-000000000001',
       coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1)),
       u.email
  from auth.users u
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
select p.id, 'consulta'::public.app_role
  from public.profiles p
 where not exists (select 1 from public.user_roles r where r.user_id = p.id)
on conflict (user_id, role) do nothing;

-- ------------------------------------------------------ equipe/servidores -----
create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  full_name text not null,
  role_title text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists ix_team_members_org on public.team_members (organization_id);
create unique index if not exists ux_team_members_nome on public.team_members (organization_id, upper(btrim(full_name)));

-- ------------------------------------------------------------- cidadãos ------
create table if not exists public.citizens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  full_name text not null,
  cpf text,
  nis text,
  birth_date date,
  phone text,
  mobile text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ux_citizens_cpf on public.citizens (organization_id, cpf) where cpf is not null;
create index if not exists ix_citizens_nome on public.citizens using gin (full_name gin_trgm_ops);
create index if not exists ix_citizens_nis on public.citizens (nis);
create index if not exists ix_citizens_org on public.citizens (organization_id);

create table if not exists public.citizen_addresses (
  id uuid primary key default gen_random_uuid(),
  citizen_id uuid not null references public.citizens (id) on delete cascade,
  neighborhood text,
  street_type text,
  street text,
  number text,
  complement text,
  city text,
  state text,
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index if not exists ix_addresses_citizen on public.citizen_addresses (citizen_id, created_at desc);
create index if not exists ix_addresses_bairro on public.citizen_addresses (neighborhood);

create or replace function public.fn_endereco_atual()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_current then
    update public.citizen_addresses
       set is_current = false
     where citizen_id = new.citizen_id
       and id <> new.id
       and is_current;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_endereco_atual on public.citizen_addresses;
create trigger trg_endereco_atual
  after insert or update of is_current on public.citizen_addresses
  for each row execute function public.fn_endereco_atual();

-- ----------------------------------------------------- anos de referência ----
create table if not exists public.reference_years (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  label text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, year)
);

-- ----------------------------------------------------- opções configuráveis --
create table if not exists public.lookup_options (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  category text not null,
  label text not null,
  value text not null,
  sort_order int not null default 0,
  active boolean not null default true,
  color text,
  created_at timestamptz not null default now(),
  unique (organization_id, category, value)
);

-- ------------------------------------------------- casos (inclusão/atualiz.) -
create sequence if not exists public.seq_protocolo;

create table if not exists public.service_cases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  protocol text not null unique,
  case_type public.case_type not null,
  citizen_id uuid not null references public.citizens (id) on delete restrict,
  reference_year_id uuid references public.reference_years (id) on delete set null,
  appointment_date date,
  appointment_time text,
  situation public.situation,
  visit_status public.visit_status not null default 'agendado',
  observation text,
  result text,
  result_detail text,
  assigned_to uuid references public.team_members (id) on delete set null,
  reception_id uuid references public.team_members (id) on delete set null,
  legacy_id text,
  origin text not null default 'app',
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_by_name text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles (id) on delete set null,
  deleted_reason text
);

create unique index if not exists ux_cases_legado on public.service_cases (case_type, legacy_id) where legacy_id is not null;
create index if not exists ix_cases_org on public.service_cases (organization_id);
create index if not exists ix_cases_citizen on public.service_cases (citizen_id);
create index if not exists ix_cases_data on public.service_cases (appointment_date desc);
create index if not exists ix_cases_status on public.service_cases (visit_status);
create index if not exists ix_cases_situacao on public.service_cases (situation);
create index if not exists ix_cases_entrevistador on public.service_cases (assigned_to);
create index if not exists ix_cases_ativos on public.service_cases (organization_id) where deleted_at is null;

create or replace function public.fn_gera_protocolo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ano text := to_char(coalesce(new.appointment_date, current_date), 'YYYY');
  v_seq bigint;
  v_prefixo text;
begin
  if new.protocol is not null and btrim(new.protocol) <> '' then
    return new;
  end if;
  v_prefixo := case new.case_type when 'inclusao' then 'INC' else 'ATU' end;
  v_seq := nextval('public.seq_protocolo');
  new.protocol := v_prefixo || '-' || v_ano || '-' || lpad(v_seq::text, 6, '0');
  return new;
end;
$$;

drop trigger if exists trg_gera_protocolo on public.service_cases;
create trigger trg_gera_protocolo
  before insert on public.service_cases
  for each row execute function public.fn_gera_protocolo();

create or replace function public.fn_touch_caso()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    new.updated_by_name := (select full_name from public.profiles where id = auth.uid());
  end if;
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.updated_at := new.created_at;
    if auth.uid() is not null then
      new.created_by := coalesce(new.created_by, auth.uid());
      new.created_by_name := coalesce(new.created_by_name, (select full_name from public.profiles where id = auth.uid()));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_touch_caso on public.service_cases;
create trigger trg_touch_caso
  before insert or update on public.service_cases
  for each row execute function public.fn_touch_caso();

-- ------------------------------------------------------ agendamentos --------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  case_id uuid not null references public.service_cases (id) on delete cascade,
  scheduled_date date,
  scheduled_time text,
  assigned_to uuid references public.team_members (id) on delete set null,
  status public.appointment_status not null default 'agendado',
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ix_appointments_case on public.appointments (case_id);
create index if not exists ix_appointments_data on public.appointments (scheduled_date, scheduled_time);
create index if not exists ix_appointments_assigned on public.appointments (assigned_to);

-- ------------------------------------------------------------- visitas ------
create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  case_id uuid not null references public.service_cases (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  interviewer_id uuid references public.team_members (id) on delete set null,
  scheduled_date date,
  scheduled_time text,
  actual_date timestamptz,
  status public.visit_status not null default 'agendado',
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ix_visits_case on public.visits (case_id);
create index if not exists ix_visits_entrevistador on public.visits (interviewer_id, scheduled_date);

create table if not exists public.visit_results (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits (id) on delete cascade,
  result text not null,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists ix_visit_results_visit on public.visit_results (visit_id);

-- ----------------------------------------------------- eventos do caso -------
create table if not exists public.case_events (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.service_cases (id) on delete cascade,
  event_type text not null,
  changed_fields text[],
  old_data jsonb,
  new_data jsonb,
  actor_id uuid,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists ix_case_events_case on public.case_events (case_id, created_at);

create or replace function public.fn_case_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campos text[];
  v_tipo text;
  v_caso_id uuid;
  v_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_autor text := coalesce((select full_name from public.profiles where id = auth.uid()), 'Sistema');
begin
  if tg_table_name = 'service_cases' then
    v_caso_id := coalesce(new.id, old.id);
  elsif tg_table_name in ('appointments', 'visits') then
    v_caso_id := coalesce(new.case_id, old.case_id);
  elsif tg_table_name = 'visit_results' then
    select case_id into v_caso_id from public.visits where id = coalesce(new.visit_id, old.visit_id);
  end if;

  if tg_table_name = 'service_cases' then
    if tg_op = 'INSERT' then
      v_tipo := case when new.origin = 'importacao' then 'importacao' else 'criacao' end;
      insert into public.case_events (case_id, event_type, new_data, actor_id, actor_name)
      values (new.id, v_tipo, to_jsonb(new), auth.uid(), v_autor);
      return new;
    end if;
    select array_agg(key order by key) into v_campos
      from jsonb_each(v_new) d
     where d.value is distinct from (v_old -> d.key)
       and key not in ('updated_at', 'updated_by', 'updated_by_name');
    if v_campos is null then return new; end if;
    v_tipo := case
      when (old.deleted_at is null) <> (new.deleted_at is null) then
        case when new.deleted_at is null then 'restauracao' else 'exclusao' end
      when 'visit_status' = any(v_campos) or 'result' = any(v_campos) then 'visita'
      when 'appointment_date' = any(v_campos) or 'situation' = any(v_campos) then 'reagendamento'
      else 'edicao' end;
    insert into public.case_events (case_id, event_type, changed_fields, old_data, new_data, actor_id, actor_name)
    values (new.id, v_tipo, v_campos, v_old, v_new, auth.uid(), v_autor);
    return new;
  end if;

  if tg_table_name = 'appointments' then
    insert into public.case_events (case_id, event_type, new_data, actor_id, actor_name)
    values (v_caso_id, 'reagendamento', v_new, auth.uid(), v_autor);
  elsif tg_table_name = 'visits' then
    insert into public.case_events (case_id, event_type, new_data, actor_id, actor_name)
    values (v_caso_id, 'visita', v_new, auth.uid(), v_autor);
  elsif tg_table_name = 'visit_results' then
    insert into public.case_events (case_id, event_type, new_data, actor_id, actor_name)
    values (v_caso_id, 'visita', v_new, auth.uid(), v_autor);
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_case_events on public.service_cases;
create trigger trg_case_events
  after insert or update on public.service_cases
  for each row execute function public.fn_case_event();

drop trigger if exists trg_case_events_appt on public.appointments;
create trigger trg_case_events_appt
  after insert or update on public.appointments
  for each row execute function public.fn_case_event();

drop trigger if exists trg_case_events_visit on public.visits;
create trigger trg_case_events_visit
  after insert or update on public.visits
  for each row execute function public.fn_case_event();

drop trigger if exists trg_case_events_result on public.visit_results;
create trigger trg_case_events_result
  after insert or update on public.visit_results
  for each row execute function public.fn_case_event();

-- ------------------------------------------------- importações --------------
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  filename text not null,
  status public.import_status not null default 'processando',
  total_rows int not null default 0,
  imported_rows int not null default 0,
  duplicate_rows int not null default 0,
  error_rows int not null default 0,
  summary jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- ------------------------------------------------- auditoria ---------------
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid,
  table_name text not null,
  record_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  actor_id uuid,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists ix_audit_created on public.audit_logs (created_at desc);

create or replace function public.fn_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_record text;
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
begin
  if tg_table_name = 'organizations' then
    v_org := coalesce((v_new ->> 'id')::uuid, (v_old ->> 'id')::uuid);
  elsif tg_table_name = 'user_roles' then
    v_org := (select organization_id from public.profiles where id = coalesce((v_new ->> 'user_id')::uuid, (v_old ->> 'user_id')::uuid));
  else
    v_org := coalesce((v_new ->> 'organization_id')::uuid, (v_old ->> 'organization_id')::uuid);
  end if;
  v_record := coalesce(v_new ->> 'id', v_old ->> 'id');

  insert into public.audit_logs (organization_id, table_name, record_id, action, old_data, new_data, actor_id, actor_name)
  values (
    v_org, tg_table_name, v_record, lower(tg_op),
    v_old,
    v_new,
    auth.uid(),
    coalesce((select full_name from public.profiles where id = auth.uid()), 'Sistema')
  );
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'organizations', 'profiles', 'user_roles', 'team_members', 'citizens',
    'citizen_addresses', 'reference_years', 'lookup_options', 'service_cases',
    'appointments', 'visits', 'visit_results', 'import_batches'
  ]
  loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function public.fn_audit()', t);
  end loop;
end
$$;

-- ------------------------------------------------- notificações -------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  title text not null,
  message text,
  type text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ix_notifications_user on public.notifications (user_id, read_at);

-- ------------------------------------------------- dados iniciais -----------
insert into public.reference_years (organization_id, year, label, active)
values
  ('00000000-0000-4000-8000-000000000001', 2025, 'Exercício 2025', false),
  ('00000000-0000-4000-8000-000000000001', 2026, 'Exercício 2026', true),
  ('00000000-0000-4000-8000-000000000001', 2027, 'Exercício 2027', true)
on conflict (organization_id, year) do nothing;

insert into public.lookup_options (organization_id, category, label, value, sort_order)
values
  ('00000000-0000-4000-8000-000000000001', 'situation', 'Urgente', 'urgente', 1),
  ('00000000-0000-4000-8000-000000000001', 'situation', 'Prioridade', 'prioridade', 2),
  ('00000000-0000-4000-8000-000000000001', 'situation', 'Normal', 'normal', 3),
  ('00000000-0000-4000-8000-000000000001', 'situation', 'Reagendado', 'reagendado', 4),
  ('00000000-0000-4000-8000-000000000001', 'visit_status', 'Agendado', 'agendado', 1),
  ('00000000-0000-4000-8000-000000000001', 'visit_status', 'Pendente', 'pendente', 2),
  ('00000000-0000-4000-8000-000000000001', 'visit_status', 'Realizado', 'realizado', 3),
  ('00000000-0000-4000-8000-000000000001', 'visit_status', 'Reagendado', 'reagendado', 4),
  ('00000000-0000-4000-8000-000000000001', 'visit_status', 'Não realizado', 'nao_realizado', 5),
  ('00000000-0000-4000-8000-000000000001', 'visit_status', 'Cancelado', 'cancelado', 6),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Rua', 'RUA', 1),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Travessa', 'TRAVESSA', 2),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Avenida', 'AVENIDA', 3),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Beco', 'BECO', 4),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Ramal', 'RAMAL', 5),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Estrada', 'ESTRADA', 6),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Conjunto', 'CONJUNTO', 7),
  ('00000000-0000-4000-8000-000000000001', 'street_type', 'Outro', 'OUTRO', 8),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Agendado ao CAD', 'AGENDADO_AO_CAD', 1),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Cadastro feito na visita', 'CADASTRO_FEITO_NA_VISITA', 2),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Cadastro realizado no CAD', 'CADASTRO_REALIZADO_NO_CAD', 3),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Cadastro já feito', 'CADASTRO_JA_FEITO', 4),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Atualização feita na visita', 'ATUALIZACAO_FEITA_NA_VISITA', 5),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Atualização realizada no CAD', 'ATUALIZACAO_REALIZADA_NO_CAD', 6),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Casa fechada', 'CASA_FECHADA', 7),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Endereço não encontrado', 'ENDERECO_NAO_ENCONTRADO', 8),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Viajando', 'VIAJANDO', 9),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Mudou de endereço', 'MUDOU_DE_ENDERECO', 10),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Não se enquadra nos requisitos', 'NAO_SE_ENQUADRA', 11),
  ('00000000-0000-4000-8000-000000000001', 'result', 'Outro (descrever)', 'OUTRO', 12),
  ('00000000-0000-4000-8000-000000000001', 'appointment_time', '08:00', '08:00', 1),
  ('00000000-0000-4000-8000-000000000001', 'appointment_time', '09:00', '09:00', 2),
  ('00000000-0000-4000-8000-000000000001', 'appointment_time', '10:00', '10:00', 3),
  ('00000000-0000-4000-8000-000000000001', 'appointment_time', '14:00', '14:00', 4),
  ('00000000-0000-4000-8000-000000000001', 'appointment_time', '15:00', '15:00', 5)
on conflict (organization_id, category, value) do nothing;

-- ============================================================================
-- CAD Visita — Migration 02: RLS, permissões e funções de negócio
-- Papéis: admin, coordenador, recepcao, entrevistador, consulta, auditor
-- ============================================================================

create or replace function public.fn_current_org()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id from public.profiles where id = auth.uid() and active;
$$;

create or replace function public.fn_has_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
     where ur.user_id = auth.uid()
       and ur.role = any (p_roles)
       and p.active
  );
$$;

create or replace function public.fn_can_write()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fn_has_role(array['admin','coordenador','recepcao','entrevistador']::public.app_role[]);
$$;

create or replace function public.fn_can_manage()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fn_has_role(array['admin','coordenador']::public.app_role[]);
$$;

create or replace function public.fn_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fn_has_role(array['admin']::public.app_role[]);
$$;

create or replace function public.fn_can_audit()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.fn_has_role(array['admin','auditor']::public.app_role[]);
$$;

-- ------------------------------------------------------------ RLS on ---------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.team_members enable row level security;
alter table public.citizens enable row level security;
alter table public.citizen_addresses enable row level security;
alter table public.reference_years enable row level security;
alter table public.lookup_options enable row level security;
alter table public.service_cases enable row level security;
alter table public.appointments enable row level security;
alter table public.visits enable row level security;
alter table public.visit_results enable row level security;
alter table public.case_events enable row level security;
alter table public.import_batches enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

-- ------------------------------------------------------------ policies ------

-- organizations
drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations
  for select to authenticated using (id = public.fn_current_org());

drop policy if exists organizations_admin on public.organizations;
create policy organizations_admin on public.organizations
  for update to authenticated
  using (public.fn_is_admin() and id = public.fn_current_org())
  with check (public.fn_is_admin() and id = public.fn_current_org());

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (id = (select auth.uid()) or organization_id = (select public.fn_current_org()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.fn_is_admin())
  with check (id = auth.uid() or public.fn_is_admin());

-- user_roles (somente admin altera)
drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()) or exists (select 1 from public.profiles p where p.id = user_id and p.organization_id = (select public.fn_current_org())));

drop policy if exists user_roles_admin on public.user_roles;
create policy user_roles_admin on public.user_roles
  for all to authenticated
  using (public.fn_is_admin())
  with check (public.fn_is_admin());

-- team_members
drop policy if exists team_members_select on public.team_members;
create policy team_members_select on public.team_members
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists team_members_manage on public.team_members;
create policy team_members_manage on public.team_members
  for all to authenticated
  using (public.fn_can_manage() and organization_id = public.fn_current_org())
  with check (public.fn_can_manage() and organization_id = public.fn_current_org());

-- citizens
drop policy if exists citizens_select on public.citizens;
create policy citizens_select on public.citizens
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists citizens_insert on public.citizens;
create policy citizens_insert on public.citizens
  for insert to authenticated
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

drop policy if exists citizens_update on public.citizens;
create policy citizens_update on public.citizens
  for update to authenticated
  using (public.fn_can_write() and organization_id = public.fn_current_org())
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

-- citizen_addresses
drop policy if exists citizen_addresses_select on public.citizen_addresses;
create policy citizen_addresses_select on public.citizen_addresses
  for select to authenticated
  using (exists (select 1 from public.citizens c where c.id = citizen_id and c.organization_id = public.fn_current_org()));

drop policy if exists citizen_addresses_insert on public.citizen_addresses;
create policy citizen_addresses_insert on public.citizen_addresses
  for insert to authenticated
  with check (
    public.fn_can_write()
    and exists (select 1 from public.citizens c where c.id = citizen_id and c.organization_id = public.fn_current_org())
  );

drop policy if exists citizen_addresses_update on public.citizen_addresses;
create policy citizen_addresses_update on public.citizen_addresses
  for update to authenticated
  using (
    public.fn_can_write()
    and exists (select 1 from public.citizens c where c.id = citizen_id and c.organization_id = public.fn_current_org())
  )
  with check (
    public.fn_can_write()
    and exists (select 1 from public.citizens c where c.id = citizen_id and c.organization_id = public.fn_current_org())
  );

-- reference_years
drop policy if exists reference_years_select on public.reference_years;
create policy reference_years_select on public.reference_years
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists reference_years_manage on public.reference_years;
create policy reference_years_manage on public.reference_years
  for all to authenticated
  using (public.fn_can_manage() and organization_id = public.fn_current_org())
  with check (public.fn_can_manage() and organization_id = public.fn_current_org());

-- lookup_options
drop policy if exists lookup_options_select on public.lookup_options;
create policy lookup_options_select on public.lookup_options
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists lookup_options_manage on public.lookup_options;
create policy lookup_options_manage on public.lookup_options
  for all to authenticated
  using (public.fn_can_manage() and organization_id = public.fn_current_org())
  with check (public.fn_can_manage() and organization_id = public.fn_current_org());

-- service_cases (sem DELETE físico: exclusão é lógica via RPC)
drop policy if exists service_cases_select on public.service_cases;
create policy service_cases_select on public.service_cases
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists service_cases_insert on public.service_cases;
create policy service_cases_insert on public.service_cases
  for insert to authenticated
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

drop policy if exists service_cases_update on public.service_cases;
create policy service_cases_update on public.service_cases
  for update to authenticated
  using (public.fn_can_write() and organization_id = public.fn_current_org())
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

-- appointments
drop policy if exists appointments_select on public.appointments;
create policy appointments_select on public.appointments
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists appointments_insert on public.appointments;
create policy appointments_insert on public.appointments
  for insert to authenticated
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments
  for update to authenticated
  using (public.fn_can_write() and organization_id = public.fn_current_org())
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

-- visits
drop policy if exists visits_select on public.visits;
create policy visits_select on public.visits
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists visits_insert on public.visits;
create policy visits_insert on public.visits
  for insert to authenticated
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

drop policy if exists visits_update on public.visits;
create policy visits_update on public.visits
  for update to authenticated
  using (public.fn_can_write() and organization_id = public.fn_current_org())
  with check (public.fn_can_write() and organization_id = public.fn_current_org());

-- visit_results
drop policy if exists visit_results_select on public.visit_results;
create policy visit_results_select on public.visit_results
  for select to authenticated
  using (exists (select 1 from public.visits v where v.id = visit_id and v.organization_id = public.fn_current_org()));

drop policy if exists visit_results_insert on public.visit_results;
create policy visit_results_insert on public.visit_results
  for insert to authenticated
  with check (
    public.fn_can_write()
    and exists (select 1 from public.visits v where v.id = visit_id and v.organization_id = public.fn_current_org())
  );

drop policy if exists visit_results_update on public.visit_results;
create policy visit_results_update on public.visit_results
  for update to authenticated
  using (
    public.fn_can_write()
    and exists (select 1 from public.visits v where v.id = visit_id and v.organization_id = public.fn_current_org())
  )
  with check (
    public.fn_can_write()
    and exists (select 1 from public.visits v where v.id = visit_id and v.organization_id = public.fn_current_org())
  );

-- case_events (somente leitura; escritos por triggers)
drop policy if exists case_events_select on public.case_events;
create policy case_events_select on public.case_events
  for select to authenticated
  using (exists (select 1 from public.service_cases c where c.id = case_id and c.organization_id = public.fn_current_org()));

-- import_batches
drop policy if exists import_batches_select on public.import_batches;
create policy import_batches_select on public.import_batches
  for select to authenticated using (organization_id = public.fn_current_org());

drop policy if exists import_batches_manage on public.import_batches;
create policy import_batches_manage on public.import_batches
  for all to authenticated
  using (public.fn_can_manage() and organization_id = public.fn_current_org())
  with check (public.fn_can_manage() and organization_id = public.fn_current_org());

-- audit_logs (admin e auditor)
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (public.fn_can_audit() and (organization_id is null or organization_id = public.fn_current_org()));

-- notifications
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (organization_id = public.fn_current_org() and (user_id is null or user_id = auth.uid() or public.fn_can_manage()));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (organization_id = public.fn_current_org() and (user_id = auth.uid() or public.fn_can_manage()))
  with check (organization_id = public.fn_current_org());

drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
  for insert to authenticated
  with check (public.fn_can_manage() and organization_id = public.fn_current_org());

-- ------------------------------------------------------ grants ---------------
grant usage on schema public to authenticated;
grant select on public.organizations, public.profiles, public.user_roles, public.team_members,
  public.citizens, public.citizen_addresses, public.reference_years, public.lookup_options,
  public.service_cases, public.appointments, public.visits, public.visit_results,
  public.case_events, public.import_batches, public.audit_logs, public.notifications
  to authenticated;
grant insert, update on public.citizens, public.citizen_addresses, public.service_cases,
  public.appointments, public.visits, public.visit_results, public.team_members,
  public.reference_years, public.lookup_options, public.import_batches, public.notifications
  to authenticated;
grant insert, update, delete on public.user_roles to authenticated;
grant update on public.profiles, public.organizations to authenticated;

-- ============================================================ funções ======

create or replace function public.fn_excluir_caso(p_id uuid, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.fn_can_manage() then
    raise exception 'Somente administrador ou coordenador pode excluir casos.';
  end if;
  update public.service_cases
     set deleted_at = now(), deleted_by = auth.uid(), deleted_reason = p_motivo
   where id = p_id and deleted_at is null and organization_id = public.fn_current_org();
  if not found then
    raise exception 'Caso não encontrado ou já excluído.';
  end if;
end;
$$;

create or replace function public.fn_restaurar_caso(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.fn_can_manage() then
    raise exception 'Somente administrador ou coordenador pode restaurar casos.';
  end if;
  update public.service_cases
     set deleted_at = null, deleted_by = null, deleted_reason = null
   where id = p_id and organization_id = public.fn_current_org();
  if not found then
    raise exception 'Caso não encontrado.';
  end if;
end;
$$;

create or replace function public.fn_find_duplicates(p_cpf text, p_full_name text, p_birth date)
returns table (kind text, id uuid, label text)
language sql
stable
security definer
set search_path = public
as $$
  select 'citizen_cpf'::text, c.id, c.full_name
    from public.citizens c
   where c.organization_id = public.fn_current_org()
     and p_cpf is not null
     and c.cpf = regexp_replace(p_cpf, '[^0-9]', '', 'g')
  union all
  select 'citizen_nome_nascimento'::text, c.id, c.full_name
    from public.citizens c
   where c.organization_id = public.fn_current_org()
     and p_birth is not null
     and c.birth_date = p_birth
     and upper(unaccent(c.full_name)) = upper(unaccent(coalesce(p_full_name, '')))
  limit 20;
$$;

-- Garante a extensão unaccent (usada só em comparação de duplicidade).
-- create extension if not exists "unaccent";

create or replace function public.fn_dashboard(p_filters jsonb default '{}'::jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with filtros as (
    select
      nullif(p_filters ->> 'year', '')::int as ano,
      nullif(p_filters ->> 'month', '')::int as mes,
      nullif(p_filters ->> 'interviewer_id', '') as entrevistador,
      nullif(p_filters ->> 'situation', '') as situacao,
      nullif(p_filters ->> 'case_type', '') as tipo,
      nullif(p_filters ->> 'neighborhood', '') as bairro
  ),
  base as (
    select c.*, a.neighborhood
      from public.service_cases c
      left join lateral (
        select ca.neighborhood
          from public.citizen_addresses ca
         where ca.citizen_id = c.citizen_id and ca.is_current
         order by ca.created_at desc
         limit 1
      ) a on true
      cross join filtros f
     where c.organization_id = public.fn_current_org()
       and c.deleted_at is null
       and (f.ano is null or extract(year from c.appointment_date) = f.ano)
       and (f.mes is null or extract(month from c.appointment_date) = f.mes)
       and (f.entrevistador is null or c.assigned_to::text = f.entrevistador)
       and (f.situacao is null or c.situation::text = f.situacao)
       and (f.tipo is null or c.case_type::text = f.tipo)
       and (f.bairro is null or a.neighborhood = f.bairro)
  )
  select jsonb_build_object(
    'citizens', (select count(*) from public.citizens where organization_id = public.fn_current_org() and active),
    'inclusions', (select count(*) from base where case_type = 'inclusao'),
    'updates', (select count(*) from base where case_type = 'atualizacao'),
    'visits_done', (select count(*) from base where visit_status = 'realizado'),
    'visits_pending', (select count(*) from base where visit_status in ('agendado','pendente','reagendado')),
    'urgent', (select count(*) from base where situation = 'urgente'),
    'visit_status', coalesce((
      select jsonb_agg(jsonb_build_object('status', x.status, 'total', x.total) order by x.status)
        from (select visit_status::text as status, count(*) as total from base group by 1) x
    ), '[]'::jsonb),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object('month', x.mes, 'inclusions', x.inclusoes, 'updates', x.atualizacoes) order by x.mes)
        from (
          select to_char(date_trunc('month', appointment_date), 'YYYY-MM') as mes,
                 count(*) filter (where case_type = 'inclusao') as inclusoes,
                 count(*) filter (where case_type = 'atualizacao') as atualizacoes
            from base
           where appointment_date is not null
           group by 1
        ) x
    ), '[]'::jsonb),
    'by_interviewer', coalesce((
      select jsonb_agg(jsonb_build_object('name', x.nome, 'total', x.total) order by x.total desc)
        from (
          select coalesce(t.full_name, 'Não identificado') as nome, count(*) as total
            from base b
            left join public.team_members t on t.id = b.assigned_to
           group by 1
        ) x
    ), '[]'::jsonb),
    'by_result', coalesce((
      select jsonb_agg(jsonb_build_object('result', x.res, 'total', x.total) order by x.total desc)
        from (
          select coalesce(b.result, 'EM_ABERTO') as res, count(*) as total
            from base b group by 1
        ) x
    ), '[]'::jsonb),
    'by_neighborhood', coalesce((
      select jsonb_agg(jsonb_build_object('neighborhood', x.bairro, 'total', x.total) order by x.total desc)
        from (
          select coalesce(b.neighborhood, 'Sem bairro') as bairro, count(*) as total
            from base b group by 1
        ) x
    ), '[]'::jsonb)
  );
$$;

create or replace function public.fn_relatorio_mensal(p_case_type public.case_type, p_year int)
returns table (month date, interviewer text, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  select date_trunc('month', c.appointment_date)::date as month,
         coalesce(t.full_name, 'Não identificado') as interviewer,
         count(*) as total
    from public.service_cases c
    left join public.team_members t on t.id = c.assigned_to
   where c.organization_id = public.fn_current_org()
     and c.deleted_at is null
     and c.case_type = p_case_type
     and extract(year from c.appointment_date) = p_year
   group by 1, 2
   order by 1, 3 desc;
$$;

create or replace function public.fn_historico_cidadao(p_citizen_id uuid)
returns setof public.service_cases
language sql
stable
security definer
set search_path = public
as $$
  select * from public.service_cases
   where citizen_id = p_citizen_id
     and organization_id = public.fn_current_org()
   order by appointment_date desc nulls last, created_at desc;
$$;

create or replace function public.fn_anos()
returns table (year int)
language sql
stable
security definer
set search_path = public
as $$
  select distinct extract(year from appointment_date)::int as year
    from public.service_cases
   where organization_id = public.fn_current_org()
     and deleted_at is null
     and appointment_date is not null
   order by 1 desc;
$$;

-- Sincroniza o caso quando um resultado de visita é registrado.
create or replace function public.fn_aplicar_resultado_visita()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case_id uuid;
begin
  select case_id into v_case_id from public.visits where id = new.visit_id;
  if v_case_id is not null then
    update public.service_cases
       set result = new.result,
           result_detail = coalesce(new.notes, result_detail),
           visit_status = 'realizado'
     where id = v_case_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_aplicar_resultado on public.visit_results;
create trigger trg_aplicar_resultado
  after insert on public.visit_results
  for each row execute function public.fn_aplicar_resultado_visita();

grant execute on function public.fn_current_org() to authenticated;
grant execute on function public.fn_can_write() to authenticated;
grant execute on function public.fn_can_manage() to authenticated;
grant execute on function public.fn_is_admin() to authenticated;
grant execute on function public.fn_can_audit() to authenticated;
grant execute on function public.fn_excluir_caso(uuid, text) to authenticated;
grant execute on function public.fn_restaurar_caso(uuid) to authenticated;
grant execute on function public.fn_find_duplicates(text, text, date) to authenticated;
grant execute on function public.fn_dashboard(jsonb) to authenticated;
grant execute on function public.fn_relatorio_mensal(public.case_type, int) to authenticated;
grant execute on function public.fn_historico_cidadao(uuid) to authenticated;
grant execute on function public.fn_anos() to authenticated;

-- ============================================================================
-- CAD Visita — Migration 03: notificações automáticas de visitas pendentes
-- Execute DEPOIS das migrações 01 (schema) e 02 (RLS).
-- ============================================================================

create or replace function public.fn_gerar_notificacoes_pendencias()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total int := 0;
begin
  insert into public.notifications (organization_id, user_id, title, message, type, link)
  select
    c.organization_id,
    null,
    case
      when c.situation = 'urgente' then 'Caso urgente pendente'
      when c.appointment_date < current_date then 'Visita em atraso'
      else 'Visita pendente'
    end,
    c.protocol || ' — ' || coalesce(ci.full_name, 'Cidadão') ||
      ' · agendado para ' || coalesce(to_char(c.appointment_date, 'DD/MM/YYYY'), 'data não informada'),
    case
      when c.situation = 'urgente' then 'urgente'
      when c.appointment_date < current_date then 'atraso'
      else 'pendente'
    end,
    '/casos/' || c.id
  from public.service_cases c
  join public.citizens ci on ci.id = c.citizen_id
  where c.organization_id = public.fn_current_org()
    and c.deleted_at is null
    and (c.visit_status in ('agendado', 'pendente', 'reagendado', 'nao_realizado') or c.situation = 'urgente')
    and c.appointment_date is not null
    and c.appointment_date <= current_date
    and not exists (
      select 1
        from public.notifications n
       where n.organization_id = c.organization_id
         and n.link = '/casos/' || c.id
         and n.created_at::date = current_date
    )
  order by (c.situation = 'urgente') desc, c.appointment_date
  limit 150;

  get diagnostics v_total = row_count;

  -- Opcional: limpar notificações de casos já concluídos (não lidas).
  delete from public.notifications n
   using public.service_cases c
   where n.organization_id = c.organization_id
     and n.link = '/casos/' || c.id
     and n.type in ('pendente', 'atraso', 'urgente')
     and n.read_at is null
     and (c.deleted_at is not null or c.visit_status = 'realizado');

  return v_total;
end;
$$;

grant execute on function public.fn_gerar_notificacoes_pendencias() to authenticated;

-- Cloud access hardening: imported roles never come from user-editable metadata.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
create or replace function public.fn_protect_profile_access() returns trigger language plpgsql set search_path = public as $$
begin
 if auth.uid() is not null and not public.fn_is_admin() and (new.organization_id is distinct from old.organization_id or new.active is distinct from old.active or new.email is distinct from old.email) then
  raise exception 'Somente administrador pode alterar acesso e organização.';
 end if;
 return new;
end $$;
create trigger protect_profile_access before update on public.profiles for each row execute function public.fn_protect_profile_access();
create table public.migration_identities (
 original_user_id uuid primary key,
 email text not null unique,
 auth_user_id uuid unique references public.profiles(id),
 full_name text not null,
 organization_id uuid references public.organizations(id),
 role public.app_role not null default 'consulta',
 active boolean not null default true,
 phone text
);
grant all on public.migration_identities to service_role;
alter table public.migration_identities enable row level security;
create index migration_identities_org_idx on public.migration_identities(organization_id);
create or replace function public.fn_link_verified_import() returns trigger language plpgsql security definer set search_path = public as $$
declare v_import public.migration_identities;
begin
 if new.email_confirmed_at is null then return new; end if;
 select * into v_import from public.migration_identities where lower(email)=lower(new.email) and (auth_user_id is null or auth_user_id=new.id) for update;
 if not found then return new; end if;
 update public.profiles set full_name=v_import.full_name, organization_id=v_import.organization_id, phone=v_import.phone, active=v_import.active where id=new.id;
 delete from public.user_roles where user_id=new.id;
 insert into public.user_roles(user_id,role) values(new.id,v_import.role);
 update public.migration_identities set auth_user_id=new.id where original_user_id=v_import.original_user_id;
 return new;
end $$;
create trigger link_verified_import after update of email_confirmed_at on auth.users for each row execute function public.fn_link_verified_import();
-- Prevent anonymous execution of application RPCs.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'fn_%' loop
 execute format('revoke execute on function %s from public, anon',f.signature);
 execute format('grant execute on function %s to authenticated, service_role',f.signature);
 end loop;
end $$;
