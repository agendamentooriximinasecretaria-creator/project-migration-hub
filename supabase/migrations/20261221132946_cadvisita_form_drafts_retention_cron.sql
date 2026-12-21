create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

do $$
declare
  existing_job_id bigint;
begin
  select jobid
    into existing_job_id
    from cron.job
   where jobname = 'cadvisita-cleanup-expired-form-drafts';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'cadvisita-cleanup-expired-form-drafts',
    '17 7 * * *',
    'delete from public.form_drafts where expires_at <= now();'
  );
end;
$$;
