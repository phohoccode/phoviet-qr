-- Fix pg_cron log bloat (cron.job_run_details + Log Ingestion):
-- 1. Slows the fallback realtime outbox sweeper from 1 second (86,400 runs/day)
--    to 1 minute (* * * * *, 1,440 runs/day). Immediate Realtime delivery is handled
--    by Next.js API mutation routes via scheduleRealtimeOutboxFlush().
-- 2. Disables duplicate legacy 1-second publisher (qr-realtime-publish) if present
--    so only one fallback sweeper runs.
-- 3. Installs an hourly bounded cleanup job (pv-cron-runlog-cleanup) retaining
--    only the last 24 hours of cron.job_run_details across all jobs.
-- 4. Safe, idempotent, no-op when pg_cron is not installed; never drops extensions
--    and never modifies business tables.

begin;

do $cron_fix$
begin
  if to_regnamespace('cron') is null or not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'cron' and p.proname = 'schedule'
  ) then
    return;
  end if;

  -- 1. Keep a single 1-minute fallback sweeper for retries / missed flushes.
  perform cron.schedule(
    'pv-realtime-outbox-sweep',
    '* * * * *',
    $job$select public.realtime_publish_batch(250);$job$
  );

  perform cron.alter_job(jobid, active := true)
  from cron.job
  where jobname = 'pv-realtime-outbox-sweep';

  -- 2. Prevent duplicate 1-second publisher if realtime_scheduler.sql was also applied.
  if exists (select 1 from cron.job where jobname = 'qr-realtime-publish') then
    perform cron.schedule(
      'qr-realtime-publish',
      '* * * * *',
      $job$select public.realtime_publish_batch(100);$job$
    );
    perform cron.alter_job(jobid, active := false)
    from cron.job
    where jobname = 'qr-realtime-publish';
  end if;

  -- 3. Hourly bounded cleanup of cron.job_run_details, retaining only 24 hours.
  perform cron.schedule(
    'pv-cron-runlog-cleanup',
    '15 * * * *',
    $job$
      delete from cron.job_run_details
      where runid in (
        select r.runid
        from cron.job_run_details r
        where r.end_time < clock_timestamp() - interval '24 hours'
        order by r.runid
        limit 10000
      );
    $job$
  );

  perform cron.alter_job(jobid, active := true)
  from cron.job
  where jobname = 'pv-cron-runlog-cleanup';

  -- 4. Supersede legacy 7-day cleanup job if present to avoid redundant runs.
  if exists (select 1 from cron.job where jobname = 'qr-realtime-runlog-cleanup') then
    perform cron.alter_job(jobid, active := false)
    from cron.job
    where jobname = 'qr-realtime-runlog-cleanup';
  end if;
exception when others then
  -- Do not block schema migrations if hosted role lacks cron permissions in a
  -- non-standard environment; operators can run the standalone ops SQL script.
  raise notice 'Skipping pg_cron schedule update: %', sqlerrm;
end;
$cron_fix$;

commit;
