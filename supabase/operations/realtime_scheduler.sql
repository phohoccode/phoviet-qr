-- Run on the MAIN Supabase database after migration 020. Rerunnable.
-- Requires pg_cron >=1.5 for second-based schedules; fails visibly otherwise.
-- No loop/worker is hosted in Next.js/Vercel. Keep owner_enabled=false until
-- private-channel smoke tests pass. Cron sees only committed outbox entries.
begin;
create extension if not exists pg_cron;
-- Named schedule updates preserve job IDs. Recreating them would orphan old
-- run logs from the cleanup query's join to cron.job.
select cron.schedule('qr-realtime-publish','1 second',$job$select public.realtime_publish_batch(100);$job$);
select cron.schedule('qr-realtime-archive','* * * * *',$job$select public.realtime_archive_batch(1000);$job$);
-- Second-based jobs generate many diagnostics: keep seven days in bounded
-- hourly batches. Other applications' cron logs are never touched.
select cron.schedule('qr-realtime-runlog-cleanup','15 * * * *',$job$
 delete from cron.job_run_details where runid in (
  select r.runid from cron.job_run_details r join cron.job j using(jobid)
   where j.jobname in('qr-realtime-publish','qr-realtime-archive','qr-realtime-runlog-cleanup')
    and r.end_time<clock_timestamp()-interval '7 days' order by r.runid limit 10000
 );$job$);
-- schedule(name,...) preserves an existing job's disabled state.
select cron.alter_job(jobid,active:=true) from cron.job
 where jobname in('qr-realtime-publish','qr-realtime-archive','qr-realtime-runlog-cleanup');
-- Fail closed if an older/manual scheduler left duplicate or altered jobs.
-- Reconcile the target with the read-only diagnostics before retrying; this
-- script never deletes an unknown job owned by another application.
do $verify$
declare missing_or_duplicate integer;
begin
 select (select count(*) from cron.job where jobname='qr-realtime-publish')
      +(select count(*) from cron.job where jobname='qr-realtime-archive')
      +(select count(*) from cron.job where jobname='qr-realtime-runlog-cleanup')
  into missing_or_duplicate;
 if missing_or_duplicate<>3 or
    (select count(*) from cron.job where jobname='qr-realtime-publish')<>1 or
    (select count(*) from cron.job where jobname='qr-realtime-archive')<>1 or
    (select count(*) from cron.job where jobname='qr-realtime-runlog-cleanup')<>1 or exists(
   select 1 from cron.job where jobname='qr-realtime-publish'
    and (not active or schedule<>'1 second' or command<>'select public.realtime_publish_batch(100);')
  ) or exists(
   select 1 from cron.job where jobname='qr-realtime-archive'
    and (not active or schedule<>'* * * * *' or command<>'select public.realtime_archive_batch(1000);')
  ) or exists(
   select 1 from cron.job where jobname='qr-realtime-runlog-cleanup'
    and not active
  ) then
   raise exception 'SYSTEM_FIX_01 realtime scheduler ownership/configuration check failed';
 end if;
end $verify$;
commit;
