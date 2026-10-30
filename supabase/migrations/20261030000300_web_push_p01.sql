-- P01: additive channel consumption/delivery records for the EXISTING outbox.
-- No business writer, payment, FIFO, Realtime marker or financial data changes.
-- Rollback: disable worker/routes; retain evidence and use forward fixes.
begin;
set local lock_timeout='3s';
do $$begin
 if to_regclass('auth.sessions') is null or to_regclass('public.takeaway_cash_requests') is null then
  raise exception 'P01 requires managed Auth sessions and B02 migration'; end if;
end$$;
create table public.owner_push_subscriptions (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 store_id uuid not null references public.stores(id), session_id uuid references auth.sessions(id) on delete set null,
 device_hash text not null check(device_hash ~ '^[a-f0-9]{64}$'), endpoint_hash text not null check(endpoint_hash ~ '^[a-f0-9]{64}$'),
 subscription_ciphertext jsonb check(jsonb_typeof(subscription_ciphertext)='object'), encryption_key_id text not null,
 vapid_key_id text not null check(vapid_key_id ~ '^[A-Za-z0-9_-]{1,40}$'), expiration_at timestamptz,
 status text not null default 'active' check(status in('active','revoked','expired','resubscribe_required')),
 preferences jsonb not null default '{"orders":true,"cashRequests":true,"paymentAlerts":true,"kitchenUpdates":false}'::jsonb,
 created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 last_verified_at timestamptz not null default clock_timestamp(), last_success_at timestamptz, last_failure_at timestamptz,
 last_error text check(last_error is null or last_error in('EXPIRED','REVOKED','PROVIDER_404','PROVIDER_410','RATE_LIMITED','TEMPORARY','KEY_ROTATION','AUTH_REVOKED')),
 unique(owner_id,device_hash),
 check(preferences ?& array['orders','cashRequests','paymentAlerts','kitchenUpdates'] and
  jsonb_typeof(preferences->'orders')='boolean' and jsonb_typeof(preferences->'cashRequests')='boolean' and
  jsonb_typeof(preferences->'paymentAlerts')='boolean' and jsonb_typeof(preferences->'kitchenUpdates')='boolean')
);
create unique index push_active_endpoint on public.owner_push_subscriptions(endpoint_hash) where status='active';
create index push_store_devices on public.owner_push_subscriptions(store_id,owner_id,status);
alter table public.owner_push_subscriptions enable row level security;
create table public.push_delivery_config (
 singleton boolean primary key default true check(singleton), installed_at timestamptz not null default clock_timestamp()
);
insert into public.push_delivery_config default values;
alter table public.push_delivery_config enable row level security;
create table public.push_event_consumptions (
 event_id uuid primary key, consumed_at timestamptz not null default clock_timestamp()
);
alter table public.push_event_consumptions enable row level security;
create table public.push_events (
 event_id uuid primary key, event_type text not null check(event_type in('dine_in_order','takeaway_paid','cash_requested','payment_review','kitchen_ready','test')),
 store_id uuid not null references public.stores(id), aggregate_id uuid, version bigint not null default 0,
 created_at timestamptz not null, expires_at timestamptz not null
);
alter table public.push_events enable row level security;
create table public.push_notification_deliveries (
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.push_events(event_id),
 subscription_id uuid not null references public.owner_push_subscriptions(id) on delete cascade, channel text not null default 'web_push' check(channel='web_push'),
 status text not null default 'pending' check(status in('pending','inflight','sent','retry','dead','revoked')),
 attempt_count integer not null default 0 check(attempt_count between 0 and 6), next_attempt_at timestamptz not null default clock_timestamp(),
 lease_token uuid, lease_until timestamptz, provider_status integer,
 last_error text check(last_error is null or last_error in('EXPIRED','REVOKED','PROVIDER_404','PROVIDER_410','RATE_LIMITED','TEMPORARY','KEY_ROTATION','AUTH_REVOKED')),
 created_at timestamptz not null default clock_timestamp(), sent_at timestamptz,
 unique(event_id,subscription_id,channel)
);
create index push_delivery_claim on public.push_notification_deliveries(next_attempt_at,created_at,id) where status in('pending','retry','inflight');
create index push_event_retention on public.push_events(expires_at);
create index push_consumption_retention on public.push_event_consumptions(consumed_at);
create index push_source_scan on public.outbox_events(created_at,id) where topic in('order.accepted','payment.instructions','payment.exception','payment.review_required','order.ready');
alter table public.push_notification_deliveries enable row level security;
revoke all on public.owner_push_subscriptions,public.push_delivery_config,public.push_event_consumptions,public.push_events,public.push_notification_deliveries from public,anon,authenticated,service_role;
-- Tables have no client policies. All access goes through the scoped server RPC.

create function public.push_session_valid(actor uuid,session_uuid uuid) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.id=session_uuid and s.user_id=actor and (s.not_after is null or s.not_after>clock_timestamp())
   and u.deleted_at is null and (u.banned_until is null or u.banned_until<=clock_timestamp()));
$$;
create function public.push_preference_allows(prefs jsonb,kind text) returns boolean
language sql immutable set search_path=pg_catalog as $$
 select coalesce((prefs->>case when kind in('dine_in_order','takeaway_paid') then 'orders' when kind='cash_requested' then 'cashRequests'
  when kind='payment_review' then 'paymentAlerts' when kind='kitchen_ready' then 'kitchenUpdates' end)::boolean,kind='test');
$$;
create function public.push_subscription_valid(s public.owner_push_subscriptions,key_id text) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select s.status='active' and s.subscription_ciphertext is not null and s.vapid_key_id=key_id
  and (s.expiration_at is null or s.expiration_at>clock_timestamp()) and s.last_verified_at>clock_timestamp()-interval '30 days'
  and public.push_session_valid(s.owner_id,s.session_id)
  and exists(select 1 from public.owner_members m where m.store_id=s.store_id and m.auth_user_id=s.owner_id and m.role='owner');
$$;
create function public.push_device_view(s public.owner_push_subscriptions,current_key text,current_session uuid) returns jsonb
language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('status',case when s.id is null then 'unregistered'
  when s.status='active' and (s.session_id is distinct from current_session or not public.push_session_valid(s.owner_id,s.session_id)) then 'revoked'
  when s.status='active' and s.vapid_key_id<>current_key then 'resubscribe_required'
  when s.status='active' and ((s.expiration_at is not null and s.expiration_at<=clock_timestamp()) or s.last_verified_at<=clock_timestamp()-interval '30 days') then 'expired'
  else s.status end,
  'preferences',coalesce(s.preferences,'{"orders":true,"cashRequests":true,"paymentAlerts":true,"kitchenUpdates":false}'::jsonb),
  'lastVerifiedAt',s.last_verified_at,'lastSuccessAt',s.last_success_at,'lastFailureAt',s.last_failure_at,'lastError',s.last_error,'keyId',s.vapid_key_id);
$$;

create function public.push_owner_execute(action text,input jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog set lock_timeout='3s' as $$
declare sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid; ses uuid:=(input->>'sessionId')::uuid;
 dh text:=input->>'deviceHash'; eh text:=input->>'endpointHash'; kid text:=input->>'vapidKeyId';
 sub public.owner_push_subscriptions; event_uuid uuid:=(input->>'eventId')::uuid; retry integer; existing public.push_events;
begin
 if action not in('get','upsert','remove','preferences','test') or dh !~ '^[a-f0-9]{64}$' or dh is null or kid is null then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if not public.push_session_valid(actor,ses) then return public.p2_fail('UNAUTHORIZED'); end if;
 -- Independent push quota mutex, never a store/order lock or business dependency.
 perform pg_advisory_xact_lock(hashtextextended('push-store:'||sid::text,0));
 select * into sub from public.owner_push_subscriptions where owner_id=actor and store_id=sid and device_hash=dh for update;
 if action='test' and event_uuid is not null then
  select * into existing from public.push_events where event_id=event_uuid;
  if found then
   if existing.event_type<>'test' or existing.store_id<>sid or not exists(select 1 from public.push_notification_deliveries where event_id=event_uuid and subscription_id=sub.id) then return public.p2_fail('SUBSCRIPTION_CONFLICT'); end if;
   return jsonb_build_object('data',jsonb_build_object('queued',true,'eventId',event_uuid));
  end if;
 end if;
 retry:=public.p2_rate('push:'||actor||':'||action,case when action='get' then 120 when action='test' then 3 else 30 end);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED'); end if;
 if action='get' then return jsonb_build_object('data',public.push_device_view(sub,kid,ses)); end if;
 if action='remove' then
  update public.owner_push_subscriptions set status='revoked',subscription_ciphertext=null,updated_at=clock_timestamp(),last_error='REVOKED' where id=sub.id;
  update public.push_notification_deliveries set status='revoked',last_error='REVOKED',lease_token=null,lease_until=null where subscription_id=sub.id and status in('pending','retry','inflight');
  return jsonb_build_object('data',jsonb_build_object('removed',true));
 end if;
 if action='upsert' then
  if eh !~ '^[a-f0-9]{64}$' or eh is null or jsonb_typeof(input->'subscriptionCiphertext')<>'object' then return public.p2_fail('SUBSCRIPTION_INVALID'); end if;
  if exists(select 1 from public.owner_push_subscriptions where endpoint_hash=eh and status='active' and (owner_id<>actor or device_hash<>dh)) then return public.p2_fail('SUBSCRIPTION_CONFLICT'); end if;
  if (sub.id is null or sub.status<>'active') and
    ((select count(*) from public.owner_push_subscriptions where owner_id=actor and status='active')>=10 or
     (select count(*) from public.owner_push_subscriptions where store_id=sid and status='active')>=100) then return public.p2_fail('DEVICE_LIMIT_REACHED'); end if;
  insert into public.owner_push_subscriptions(owner_id,store_id,session_id,device_hash,endpoint_hash,subscription_ciphertext,encryption_key_id,vapid_key_id,expiration_at)
   values(actor,sid,ses,dh,eh,input->'subscriptionCiphertext',input->>'encryptionKeyId',kid,(input->>'expirationAt')::timestamptz)
   on conflict(owner_id,device_hash) do update set session_id=excluded.session_id,endpoint_hash=excluded.endpoint_hash,
    subscription_ciphertext=excluded.subscription_ciphertext,encryption_key_id=excluded.encryption_key_id,vapid_key_id=kid,
    expiration_at=excluded.expiration_at,status='active',last_verified_at=clock_timestamp(),updated_at=clock_timestamp(),last_error=null
   returning * into sub;
 elsif action='preferences' then
  if sub.id is null or sub.session_id is distinct from ses then return public.p2_fail('SUBSCRIPTION_REQUIRED'); end if;
  if jsonb_typeof(input->'preferences')<>'object' or exists(select 1 from jsonb_each(input->'preferences') p where p.key not in('orders','cashRequests','paymentAlerts','kitchenUpdates') or jsonb_typeof(p.value)<>'boolean') then return public.p2_fail('VALIDATION_ERROR'); end if;
  update public.owner_push_subscriptions set preferences=preferences||(input->'preferences'),updated_at=clock_timestamp() where id=sub.id returning * into sub;
 elsif action='test' then
  if sub.id is null or sub.session_id is distinct from ses or not public.push_subscription_valid(sub,kid) then return public.p2_fail('SUBSCRIPTION_REQUIRED'); end if;
  if event_uuid is null then return public.p2_fail('VALIDATION_ERROR'); end if;
  insert into public.push_events(event_id,event_type,store_id,created_at,expires_at) values(event_uuid,'test',sid,clock_timestamp(),clock_timestamp()+interval '1 hour');
  insert into public.push_notification_deliveries(event_id,subscription_id) values(event_uuid,sub.id);
  return jsonb_build_object('data',jsonb_build_object('queued',true,'eventId',event_uuid));
 end if;
 return jsonb_build_object('data',public.push_device_view(sub,kid,ses));
end; $$;

-- Re-evaluate event relevance just before send; delayed cash-request notifications
-- must never tell owners to collect a second time after the order has settled.
create function public.push_event_relevant(e public.push_events) returns boolean
language sql stable security definer set search_path=pg_catalog as $$
 select e.event_type='test' or exists(select 1 from public.orders o where o.id=e.aggregate_id and o.store_id=e.store_id and
  case e.event_type when 'cash_requested' then o.status='pending_payment' and o.ticket_no is null
   and exists(select 1 from public.payment_intents i where i.order_id=o.id and i.status='pending' and i.expires_at>clock_timestamp())
  when 'payment_review' then o.status='payment_exception' or public.p4_order_payment_held(o)
  when 'kitchen_ready' then o.status='ready'
  else o.status in('accepted','preparing','ready') and not public.p4_order_payment_held(o) end);
$$;

create function public.push_dispatch_execute(action text,input jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog set lock_timeout='3s' as $$
declare kid text:=input->>'vapidKeyId'; ev public.outbox_events; o public.orders; typ text; e public.push_events;
 d public.push_notification_deliveries; s public.owner_push_subscriptions; token uuid; rows jsonb:='[]'; consumed integer:=0;
 did uuid:=(input->>'deliveryId')::uuid; expected uuid:=(input->>'leaseToken')::uuid; ok boolean; n integer;
 fault text:=input->>'error'; terminal boolean; delay_seconds integer;
begin
 if action='health' then
  return jsonb_build_object('data',(select jsonb_build_object('pending',count(*) filter(where status in('pending','retry','inflight')),
   'dead',count(*) filter(where status='dead'),'revoked',count(*) filter(where status='revoked'),'providerAccepted',count(*) filter(where status='sent'),
   'oldestPendingSeconds',coalesce(extract(epoch from clock_timestamp()-min(created_at) filter(where status in('pending','retry','inflight'))),0),
   'expiredLeases',count(*) filter(where status='inflight' and lease_until<clock_timestamp())) from public.push_notification_deliveries));
 end if;
 if kid is null then return public.p2_fail('VALIDATION_ERROR'); end if;
 if action='materialize' then
  -- One small fanout scan at a time; no business locks and no network.
  if not pg_try_advisory_xact_lock(hashtextextended('push-materialize',0)) then return jsonb_build_object('data',jsonb_build_object('consumed',0)); end if;
  for ev in select x.* from public.outbox_events x
   where x.created_at>=(select installed_at from public.push_delivery_config where singleton)
    and x.topic in('order.accepted','payment.instructions','payment.exception','payment.review_required','order.ready')
    and not exists(select 1 from public.push_event_consumptions c where c.event_id=x.id)
   order by x.created_at,x.id limit 100 loop
   insert into public.push_event_consumptions(event_id) values(ev.id) on conflict do nothing;
   consumed:=consumed+1; typ:=null;
   select * into o from public.orders where id=ev.aggregate_id;
   if o.id is null or ev.created_at<clock_timestamp()-interval '1 hour' then continue; end if;
   if ev.topic='order.accepted' and o.type='dine_in' and o.order_source='guest_qr' then typ:='dine_in_order';
   elsif ev.topic='order.accepted' and o.type='takeaway' and o.order_source='guest_qr'
    and not exists(select 1 from public.cash_receipts c where c.order_id=o.id)
    and exists(select 1 from public.payments p join public.payment_intents i on i.id=p.intent_id and i.store_id=p.store_id
     where i.order_id=o.id and i.status='succeeded' and p.amount_vnd=o.total_vnd and p.currency='VND') then typ:='takeaway_paid';
   elsif ev.topic='payment.instructions' and o.type='takeaway' and exists(select 1 from public.takeaway_cash_requests c where c.order_id=o.id)
    and exists(select 1 from public.order_events a where a.order_id=o.id and a.event_type='payment.cash_requested' and a.version=ev.version) then typ:='cash_requested';
   elsif ev.topic in('payment.exception','payment.review_required') and (o.status='payment_exception' or public.p4_order_payment_held(o)) then typ:='payment_review';
   elsif ev.topic='order.ready' then typ:='kitchen_ready';
   end if;
   if typ is null then continue; end if;
   insert into public.push_events(event_id,event_type,store_id,aggregate_id,version,created_at,expires_at)
    values(ev.id,typ,o.store_id,o.id,ev.version,ev.created_at,ev.created_at+interval '1 hour') on conflict do nothing returning * into e;
   if not found then continue; end if;
   insert into public.push_notification_deliveries(event_id,subscription_id)
    select e.event_id,sub.id from public.owner_push_subscriptions sub where sub.store_id=e.store_id and sub.created_at<=e.created_at
     and public.push_subscription_valid(sub,kid) and public.push_preference_allows(sub.preferences,typ) on conflict do nothing;
  end loop;
  return jsonb_build_object('data',jsonb_build_object('consumed',consumed));
 elsif action='claim' then
  for d in select * from public.push_notification_deliveries where
    (status in('pending','retry') and next_attempt_at<=clock_timestamp()) or (status='inflight' and lease_until<=clock_timestamp())
    order by next_attempt_at,created_at,id limit 5 for update skip locked loop
   select * into s from public.owner_push_subscriptions where id=d.subscription_id;
   select * into e from public.push_events where event_id=d.event_id;
   if d.attempt_count>=6 or e.expires_at<=clock_timestamp() or not public.push_event_relevant(e) then
    update public.push_notification_deliveries set status='dead',last_error='EXPIRED',lease_token=null,lease_until=null where id=d.id; continue;
   end if;
   if not public.push_subscription_valid(s,kid) or not public.push_preference_allows(s.preferences,e.event_type) then
    update public.push_notification_deliveries set status='revoked',last_error='AUTH_REVOKED',lease_token=null,lease_until=null where id=d.id; continue;
   end if;
   token:=gen_random_uuid();
   update public.push_notification_deliveries set status='inflight',lease_token=token,lease_until=clock_timestamp()+interval '120 seconds',attempt_count=attempt_count+1 where id=d.id;
   rows:=rows||jsonb_build_array(jsonb_build_object('deliveryId',d.id,'leaseToken',token,'eventId',e.event_id,'eventType',e.event_type,
    'storeId',e.store_id,'subscriptionId',s.id,'ownerId',s.owner_id,'deviceHash',s.device_hash,'endpointHash',s.endpoint_hash,
    'subscriptionCiphertext',s.subscription_ciphertext,'encryptionKeyId',s.encryption_key_id,'subscriptionUpdatedAt',s.updated_at,
    'createdAt',e.created_at,'attempt',d.attempt_count+1));
  end loop;
  return jsonb_build_object('data',rows);
 elsif action='authorize' then
  select * into d from public.push_notification_deliveries where id=did;
  select * into s from public.owner_push_subscriptions where id=d.subscription_id;
  select * into e from public.push_events where event_id=d.event_id;
  ok:=coalesce(d.status='inflight' and d.lease_token=expected and d.lease_until>clock_timestamp() and e.expires_at>clock_timestamp()
   and s.updated_at=(input->>'subscriptionUpdatedAt')::timestamptz and public.push_subscription_valid(s,kid)
   and public.push_preference_allows(s.preferences,e.event_type) and public.push_event_relevant(e),false);
  return jsonb_build_object('data',ok);
 elsif action in('success','failure') then
  select * into d from public.push_notification_deliveries where id=did and lease_token=expected and status='inflight' for update;
  if not found then return jsonb_build_object('data',false); end if;
  if action='success' then
   update public.push_notification_deliveries set status='sent',sent_at=clock_timestamp(),lease_token=null,lease_until=null,provider_status=(input->>'providerStatus')::integer,last_error=null where id=did;
   update public.owner_push_subscriptions set last_success_at=clock_timestamp(),last_error=null where id=d.subscription_id;
  else
   if fault not in('EXPIRED','REVOKED','PROVIDER_404','PROVIDER_410','RATE_LIMITED','TEMPORARY','KEY_ROTATION','AUTH_REVOKED') or fault is null then return public.p2_fail('VALIDATION_ERROR'); end if;
   terminal:=coalesce((input->>'terminal')::boolean,false) or d.attempt_count>=6;
   delay_seconds:=least(3600,greatest(15,coalesce((input->>'retryAfter')::integer,0),round(15*power(2,least(d.attempt_count-1,6))*(0.8+random()*0.4))::integer));
   update public.push_notification_deliveries set status=case when terminal then case when fault in('REVOKED','PROVIDER_404','PROVIDER_410','AUTH_REVOKED') then 'revoked' else 'dead' end else 'retry' end,
    lease_token=null,lease_until=null,provider_status=(input->>'providerStatus')::integer,last_error=fault,next_attempt_at=clock_timestamp()+make_interval(secs=>delay_seconds) where id=did;
   update public.owner_push_subscriptions set status=case when fault in('PROVIDER_404','PROVIDER_410') then 'revoked' when fault='KEY_ROTATION' and status='active' then 'resubscribe_required' else status end,
    subscription_ciphertext=case when fault in('PROVIDER_404','PROVIDER_410') then null else subscription_ciphertext end,last_failure_at=clock_timestamp(),last_error=fault where id=d.subscription_id;
  end if;
  return jsonb_build_object('data',true);
 elsif action='cleanup' then
  -- Transport metadata only. Never deletes business/financial outbox evidence.
  update public.owner_push_subscriptions subrow set status='revoked',subscription_ciphertext=null,last_error='AUTH_REVOKED'
   where status='active' and (not public.push_session_valid(subrow.owner_id,subrow.session_id) or not exists(select 1 from public.owner_members m where m.auth_user_id=subrow.owner_id and m.store_id=subrow.store_id and m.role='owner'));
  update public.owner_push_subscriptions set status='resubscribe_required',last_error='KEY_ROTATION' where status='active' and vapid_key_id<>kid;
  update public.owner_push_subscriptions set status='expired',subscription_ciphertext=null,last_error='EXPIRED' where status='active'
   and (last_verified_at<clock_timestamp()-interval '30 days' or expiration_at<=clock_timestamp());
  delete from public.push_notification_deliveries where event_id in(select event_id from public.push_events where expires_at<clock_timestamp()-interval '30 days') and (lease_until is null or lease_until<clock_timestamp());
  delete from public.push_events erow where expires_at<clock_timestamp()-interval '30 days' and not exists(select 1 from public.push_notification_deliveries drow where drow.event_id=erow.event_id);
  delete from public.owner_push_subscriptions subrow where status<>'active' and updated_at<clock_timestamp()-interval '30 days' and not exists(select 1 from public.push_notification_deliveries drow where drow.subscription_id=subrow.id);
  -- Keep consumed IDs while their hot outbox row exists, avoiding historical replay.
  delete from public.push_event_consumptions c where consumed_at<clock_timestamp()-interval '31 days' and not exists(select 1 from public.outbox_events x where x.id=c.event_id);
  get diagnostics n=row_count;
  return jsonb_build_object('data',jsonb_build_object('consumptionsPruned',n));
 end if;
 return public.p2_fail('VALIDATION_ERROR');
end; $$;
revoke all on function public.push_session_valid(uuid,uuid),public.push_preference_allows(jsonb,text),public.push_subscription_valid(public.owner_push_subscriptions,text),
 public.push_device_view(public.owner_push_subscriptions,text,uuid),public.push_owner_execute(text,jsonb),public.push_event_relevant(public.push_events),public.push_dispatch_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.push_owner_execute(text,jsonb),public.push_dispatch_execute(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
