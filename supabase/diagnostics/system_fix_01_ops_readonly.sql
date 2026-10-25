-- SYSTEM FIX 01: read-only target diagnostics. Do not run until host/project
-- identity has been positively classified as a dedicated local/staging target.
-- This file contains SELECT/DO checks only; it does not install migrations,
-- cron jobs, flags, seed data, or payment/realtime events.

select current_database() as database_name,
       inet_server_addr() as server_address,
       current_user as executing_role,
       version() as postgres_version;

select extname, extversion
from pg_extension
where extname in ('pg_cron','pgcrypto')
order by extname;

select version
from supabase_migrations.schema_migrations
order by version;

select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' as function_name,
       p.prosecdef,
       coalesce(array_to_string(p.proconfig,','),'') as function_config
from pg_proc p
join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public'
  and (p.proname like 'ops_%' or p.proname like 'realtime_%' or p.proname like 'p4_%' or p.proname like 'p5_%' or p.proname like 'p6_%')
order by function_name;

-- The next two queries require the pg_cron extension. If the extension query
-- above returns no pg_cron row, record NOT_INSTALLED and stop before them.
select jobid, jobname, schedule, active, database, username, command
from cron.job
where jobname in ('qr-realtime-publish','qr-realtime-archive','qr-realtime-runlog-cleanup')
   or command ilike '%reconcile%'
order by jobname, jobid;

select j.jobname, j.jobid, r.runid, r.status, r.start_time, r.end_time,
       left(coalesce(r.return_message,''), 120) as redacted_status
from cron.job j
left join lateral (
  select runid, status, start_time, end_time, return_message
  from cron.job_run_details d
  where d.jobid=j.jobid
  order by runid desc
  limit 5
) r on true
where j.jobname in ('qr-realtime-publish','qr-realtime-archive','qr-realtime-runlog-cleanup')
order by j.jobname, r.runid desc;

select singleton, owner_enabled, installed_at
from public.realtime_delivery_config;

select p.oid::regprocedure as function_name,
       p.prosecdef as security_definer,
       p.proconfig,
       has_function_privilege(current_user,p.oid,'EXECUTE') as current_user_can_execute
from pg_proc p
where p.oid::regprocedure::text in (
  'public.realtime_publish_batch(integer)',
  'public.realtime_archive_batch(integer)',
  'public.realtime_delivery_health()',
  'public.p4_payment_execute(text,jsonb)'
)
order by function_name::text;

select c.relname as table_name, c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public'
  and c.relname in ('outbox_events','realtime_delivery_config','orders',
                    'payment_intents','payment_webhook_inbox','payments',
                    'session_receipts','session_receipt_access')
order by c.relname;

select count(*) filter (where published_at is null and skipped_at is null) as pending_outbox,
       count(*) filter (where published_at is null and skipped_at is null and publication_error='PUBLISH_FAILED') as failed_outbox,
       extract(epoch from clock_timestamp()-min(created_at) filter (where published_at is null and skipped_at is null)) as oldest_pending_seconds,
       count(*) filter (where published_at is not null) as published_outbox,
       count(*) filter (where skipped_at is not null) as skipped_outbox
from public.outbox_events;

select count(*) filter (where state in ('received','failed')) as inbox_retry_count,
       extract(epoch from clock_timestamp()-min(received_at) filter (where state in ('received','failed'))) as oldest_inbox_retry_seconds,
       count(*) filter (where state='processed' and processed_at>=clock_timestamp()-interval '1 hour') as processed_last_hour,
       count(*) filter (where state in ('exception','failed') and received_at>=clock_timestamp()-interval '1 hour') as errors_last_hour
from public.payment_webhook_inbox;

select count(*) filter (where status='pending') as pending_intents,
       extract(epoch from clock_timestamp()-min(created_at) filter (where status='pending')) as oldest_pending_intent_seconds,
       count(*) filter (where status='succeeded' and updated_at>=clock_timestamp()-interval '1 hour') as succeeded_last_hour,
       count(*) filter (where status='exception' and updated_at>=clock_timestamp()-interval '1 hour') as exception_last_hour
from public.payment_intents;
