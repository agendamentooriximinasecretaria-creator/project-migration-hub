create table public.form_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  form_type text not null,
  draft_key text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  constraint form_drafts_form_type_check
    check (form_type in ('case-create', 'citizen-create')),
  constraint form_drafts_key_check
    check (draft_key ~ '^[a-z0-9:-]{1,120}$'),
  constraint form_drafts_payload_object_check
    check (jsonb_typeof(payload) = 'object'),
  constraint form_drafts_payload_size_check
    check (octet_length(payload::text) <= 131072),
  constraint form_drafts_user_key_unique
    unique (organization_id, user_id, draft_key)
);

create index form_drafts_expires_at_idx
  on public.form_drafts (expires_at);

alter table public.form_drafts enable row level security;

revoke all on table public.form_drafts from public, anon;
grant select, insert, update, delete on table public.form_drafts to authenticated;

create policy form_drafts_select_own
  on public.form_drafts
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and organization_id = (select public.fn_current_org())
  );

create policy form_drafts_insert_own
  on public.form_drafts
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and organization_id = (select public.fn_current_org())
    and (select public.fn_can_write())
  );

create policy form_drafts_update_own
  on public.form_drafts
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and organization_id = (select public.fn_current_org())
    and (select public.fn_can_write())
  )
  with check (
    user_id = (select auth.uid())
    and organization_id = (select public.fn_current_org())
    and (select public.fn_can_write())
  );

create policy form_drafts_delete_own
  on public.form_drafts
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and organization_id = (select public.fn_current_org())
    and (select public.fn_can_write())
  );
