alter table public.form_drafts
  add column if not exists revision uuid not null default gen_random_uuid();
