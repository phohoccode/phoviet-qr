-- REALTIME-I01. Additive and rerunnable. No business writer/financial row changes.
-- Publication is ASYNCHRONOUS: cron reads committed outbox rows; business
-- transactions never call Realtime or acquire a publisher/config lock.
begin;
set local lock_timeout='3s';
do $preflight$
begin
 if to_regclass('realtime.messages') is null or not exists (
  select 1 from pg_class where oid='realtime.messages'::regclass and relrowsecurity
 ) then raise exception 'REALTIME-I01: managed realtime.messages with RLS required'; end if;
end; $preflight$;

create table if not exists public.realtime_delivery_config (
 singleton boolean primary key default true check(singleton),
 owner_enabled boolean not null default false,
 installed_at timestamptz not null default clock_timestamp()
);
insert into public.realtime_delivery_config(singleton) values(true) on conflict do nothing;
alter table public.realtime_delivery_config enable row level security;
revoke all on public.realtime_delivery_config from public,anon,authenticated;
grant select on public.realtime_delivery_config to service_role;

alter table public.outbox_events add column if not exists next_attempt_at timestamptz not null default clock_timestamp(),
 add column if not exists publication_error text,
 add column if not exists skipped_at timestamptz;
create index if not exists realtime_outbox_pending on public.outbox_events(next_attempt_at,created_at,id)
 where published_at is null and skipped_at is null;
create index if not exists realtime_outbox_archivable on public.outbox_events((coalesce(published_at,skipped_at)),created_at,id)
 where published_at is not null or skipped_at is not null;

-- Cold evidence is retained, including the original payload. Only the hot
-- outbox is compacted; no financial/order/pickup/event evidence is erased.
create table if not exists public.realtime_outbox_archive (like public.outbox_events including defaults including constraints);
create unique index if not exists realtime_outbox_archive_id on public.realtime_outbox_archive(id);
alter table public.realtime_outbox_archive enable row level security;
revoke all on public.realtime_outbox_archive from public,anon,authenticated,service_role;

create or replace function public.realtime_publish_batch(batch_size integer default 100) returns jsonb
language plpgsql security definer set search_path=pg_catalog set lock_timeout='200ms' as $$
declare e public.outbox_events; sid uuid; kind text; envelope jsonb;
 sent integer:=0; failed integer:=0; skipped integer:=0; configured public.realtime_delivery_config;
begin
 if batch_size not between 1 and 500 then raise invalid_parameter_value; end if;
 select * into configured from public.realtime_delivery_config where singleton;
 if not configured.owner_enabled then return jsonb_build_object('enabled',false,'published',0); end if;
 for e in select * from public.outbox_events where published_at is null and skipped_at is null
  and next_attempt_at<=clock_timestamp() order by next_attempt_at,created_at,id
  limit batch_size for update skip locked loop
  begin
   sid:=null; kind:=null;
   if e.topic in('order.created','order.accepted','order.preparing','order.ready','order.completed',
    'order.payment_updated','payment.exception','payment.review_required','payment.expired','payment.instructions','pickup.issued') then
    kind:='order'; select store_id into sid from public.orders where id=e.aggregate_id;
   elsif e.topic='payment.updated' then
    kind:='payment_intent'; select store_id into sid from public.payment_intents where id=e.aggregate_id;
   elsif e.topic in('table_session.opened','table_session.updated','table_session.closed','table_session.receipt_ready') then
    kind:='table_session'; select store_id into sid from public.table_sessions where id=e.aggregate_id;
   elsif e.topic in('menu.updated','store.updated','qr.updated') then
    kind:=case when e.topic='menu.updated' then 'menu' else 'store' end;
    select id into sid from public.stores where id=e.aggregate_id;
   end if;
   -- Unknown topics/removed relations cannot be routed by untrusted payload.
   -- Pre-installation events are retained as evidence, never replayed as live.
   if sid is null or e.created_at<configured.installed_at then
    update public.outbox_events set skipped_at=clock_timestamp(),publication_error=
     case when e.created_at<configured.installed_at then 'HISTORICAL' else 'UNROUTABLE' end where id=e.id;
    skipped:=skipped+1; continue;
   end if;
   envelope:=jsonb_build_object('eventId',e.id,'type',e.topic,'aggregateId',e.aggregate_id,
    'aggregateType',kind,'version',e.version,'occurredAt',e.created_at);
   -- Same managed DB Broadcast path as realtime.send, without its swallowed
   -- exceptions. Own subtransaction means published_at cannot lie on failure.
   -- Logical replication delivers only after this transaction COMMITs.
   insert into realtime.messages(id,topic,extension,event,private,payload)
    values(gen_random_uuid(),'owner:'||sid,'broadcast','invalidation',true,envelope);
   update public.outbox_events set published_at=clock_timestamp(),attempt_count=attempt_count+1,
    publication_error=null where id=e.id;
   sent:=sent+1;
  exception when others then
   update public.outbox_events set attempt_count=least(attempt_count+1,1000000),publication_error='PUBLISH_FAILED',
    next_attempt_at=clock_timestamp()+make_interval(secs=>least(300,power(2,least(e.attempt_count,8))::integer)) where id=e.id;
   failed:=failed+1;
  end;
 end loop;
 return jsonb_build_object('enabled',true,'published',sent,'failed',failed,'skipped',skipped);
end; $$;

create or replace function public.realtime_archive_batch(batch_size integer default 1000) returns integer
language plpgsql security definer set search_path=pg_catalog set lock_timeout='200ms' as $$
declare n integer;
begin
 if batch_size not between 1 and 5000 then raise invalid_parameter_value; end if;
 with candidates as materialized (
  select * from public.outbox_events where coalesce(published_at,skipped_at)<clock_timestamp()-interval '30 days'
   order by created_at,id limit batch_size for update skip locked
 ), archived as (
  insert into public.realtime_outbox_archive select * from candidates on conflict(id) do nothing returning id
 ) delete from public.outbox_events o using archived a where o.id=a.id;
 get diagnostics n=row_count; return n;
end; $$;

create or replace function public.realtime_delivery_health() returns jsonb
language sql security definer set search_path=pg_catalog as $$
 select jsonb_build_object('ownerEnabled',(select owner_enabled from public.realtime_delivery_config where singleton),
  'pending',count(*) filter(where published_at is null and skipped_at is null),
  'failed',count(*) filter(where published_at is null and skipped_at is null and publication_error='PUBLISH_FAILED'),
  'oldestPendingSeconds',extract(epoch from clock_timestamp()-min(created_at) filter(where published_at is null and skipped_at is null)),
  'attempts',coalesce(sum(attempt_count),0),'published',count(*) filter(where published_at is not null),
  'skipped',count(*) filter(where skipped_at is not null),
  'archiveReady',count(*) filter(where coalesce(published_at,skipped_at)<clock_timestamp()-interval '30 days'),
  'archived',(select count(*) from public.realtime_outbox_archive)) from public.outbox_events;
$$;
revoke all on function public.realtime_publish_batch(integer),public.realtime_archive_batch(integer),public.realtime_delivery_health() from public,anon,authenticated;
grant execute on function public.realtime_publish_batch(integer),public.realtime_archive_batch(integer),public.realtime_delivery_health() to service_role;

-- Read-only owner channels. A restrictive guard also protects against other
-- permissive SELECT policies. Guests have no Realtime grant or JWT endpoint.
-- Managed defaults may grant INSERT from another grantor, which postgres
-- cannot revoke on hosted. A restrictive false policy denies it regardless.
revoke insert,update,delete on realtime.messages from anon,authenticated;
grant select on realtime.messages to authenticated;
drop policy if exists qr_owner_broadcast_read on realtime.messages;
drop policy if exists qr_owner_broadcast_scope on realtime.messages;
drop policy if exists qr_broadcast_no_client_send on realtime.messages;
drop policy if exists qr_broadcast_no_anon_read on realtime.messages;
drop policy if exists qr_broadcast_no_client_update on realtime.messages;
drop policy if exists qr_broadcast_no_client_delete on realtime.messages;
create policy qr_broadcast_no_client_send on realtime.messages as restrictive for insert to anon,authenticated with check(false);
create policy qr_broadcast_no_client_update on realtime.messages as restrictive for update to anon,authenticated using(false) with check(false);
create policy qr_broadcast_no_client_delete on realtime.messages as restrictive for delete to anon,authenticated using(false);
create policy qr_broadcast_no_anon_read on realtime.messages as restrictive for select to anon using(false);
create policy qr_owner_broadcast_read on realtime.messages for select to authenticated using (
 -- Managed authorization probes do not populate private; channel config and
 -- publisher enforce private delivery. Check extension/topic/membership here.
 extension='broadcast' and topic=realtime.topic() and exists(select 1 from public.owner_members m
  where m.auth_user_id=(select auth.uid()) and m.role='owner' and realtime.topic()='owner:'||m.store_id::text)
);
create policy qr_owner_broadcast_scope on realtime.messages as restrictive for select to authenticated using (
 extension='broadcast' and topic=realtime.topic() and exists(select 1 from public.owner_members m
  where m.auth_user_id=(select auth.uid()) and m.role='owner' and realtime.topic()='owner:'||m.store_id::text)
);
notify pgrst,'reload schema';
commit;
