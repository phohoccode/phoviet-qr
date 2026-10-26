-- TET QR QUICK + EXCLUSIVE TABLE SESSION I02. Forward-only; no deployment.
begin;
set local lock_timeout='3s';
do $preflight$
declare expected record;
begin
 for expected in select * from (values
 ('public.p3_order_execute(text,jsonb)','8da8390407dc1a23c04f5040c2bd6bcc'),
 ('public.p5_session_execute(text,jsonb)','772d72cd02c08634db8e1630ea5a7a14'),
 ('public.p5_ordering_session_execute(text,jsonb)','32699e88b97d7620ef3e93e960ba0f0d'),
 ('public.p6_ordering_execute(text,jsonb)','165cbbfd1ece191664803ea922193ee4'),
 ('public.p5_receipt_guard()','07937cd5e6f04fb1c4b447c8921ff517'),
 ('public.p5_settlement_guard()','208ee18de36a6341f5788ea883703793')
 ) x(signature,digest) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(expected.signature)
   and md5(replace(prosrc,chr(13),''))=expected.digest and not prosecdef
   and proconfig @> array['search_path=pg_catalog']) then
   raise exception 'I02 unsupported function drift: %',expected.signature;
  end if;
 end loop;
end; $preflight$;

create function public.i02_valid_location_policy(p jsonb) returns boolean language plpgsql immutable set search_path=pg_catalog as $$
begin
 return coalesce(jsonb_typeof(p)='object' and (select count(*)=4 from jsonb_object_keys(p))
  and jsonb_typeof(p->'latitude')='number' and jsonb_typeof(p->'longitude')='number'
  and jsonb_typeof(p->'radiusMeters')='number' and jsonb_typeof(p->'maxAccuracyMeters')='number'
  and (p->>'latitude')::numeric between -90 and 90 and (p->>'longitude')::numeric between -180 and 180
  and (p->>'radiusMeters')::numeric between 10 and 1000 and (p->>'maxAccuracyMeters')::numeric between 1 and 200,false);
 exception when others then return false;
end; $$;
alter table public.stores add column table_entry_mode text not null default 'PIN_REQUIRED', add column table_entry_location_policy jsonb;
alter table public.stores add constraint stores_table_entry_mode_check check(table_entry_mode in('PIN_REQUIRED','QR_QUICK','QR_QUICK_WITH_LOCATION'));
alter table public.stores add constraint stores_location_policy_shape_check check(
 (table_entry_location_policy is null or public.i02_valid_location_policy(table_entry_location_policy))
 and (table_entry_mode<>'QR_QUICK_WITH_LOCATION' or public.i02_valid_location_policy(table_entry_location_policy)));
grant update(table_entry_mode,table_entry_location_policy) on public.stores to service_role;
alter table public.table_sessions add column effective_table_entry_mode text not null default 'PIN_REQUIRED', add column entry_location_policy jsonb;
alter table public.table_sessions add constraint table_sessions_effective_mode_check check(effective_table_entry_mode in('PIN_REQUIRED','QR_QUICK','QR_QUICK_WITH_LOCATION'));
create table public.table_entry_mode_audit(
 id uuid primary key default gen_random_uuid(),store_id uuid not null references public.stores(id),actor_id uuid not null references auth.users(id),request_id uuid not null,
 old_mode text not null,new_mode text not null,old_location_policy jsonb,new_location_policy jsonb,reason text not null check(char_length(btrim(reason)) between 5 and 500),
 acknowledged_remote_qr_risk boolean not null default false,created_at timestamptz not null default clock_timestamp(),unique(store_id,request_id));
alter table public.table_entry_mode_audit enable row level security;
revoke all on public.table_entry_mode_audit from public,anon,authenticated,service_role; grant select,insert on public.table_entry_mode_audit to service_role;

create function public.i02_session_policy_snapshot() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='INSERT' then
  select table_entry_mode,table_entry_location_policy into new.effective_table_entry_mode,new.entry_location_policy
   from public.stores where id=new.store_id;
  new.effective_table_entry_mode:=coalesce(new.effective_table_entry_mode,'PIN_REQUIRED');
 elsif (old.effective_table_entry_mode,old.entry_location_policy) is distinct from (new.effective_table_entry_mode,new.entry_location_policy) then
  raise check_violation using message='Session entry policy is immutable';
 end if;
 return new;
end; $$;
create trigger i02_session_policy_snapshot before insert or update on public.table_sessions for each row execute function public.i02_session_policy_snapshot();

create function public.i02_location_allowed(policy jsonb,latitude numeric,longitude numeric,accuracy numeric) returns boolean language plpgsql immutable set search_path=pg_catalog as $$
declare a double precision;
begin
 if not public.i02_valid_location_policy(policy) or latitude is null or longitude is null or accuracy is null
  or latitude not between -90 and 90 or longitude not between -180 and 180 or accuracy not between 0 and (policy->>'maxAccuracyMeters')::numeric then return false; end if;
 a:=sin(radians((latitude-(policy->>'latitude')::numeric)::double precision)/2)^2
  +cos(radians(latitude::double precision))*cos(radians((policy->>'latitude')::double precision))
  *sin(radians((longitude-(policy->>'longitude')::numeric)::double precision)/2)^2;
 return 6371000*2*asin(sqrt(least(1,greatest(0,a))))<=(policy->>'radiusMeters')::numeric;
end; $$;

-- Canonical lock order: store -> table -> QR -> session -> grant -> rate.
-- Issuance never updates ownership and never renews expired/revoked grants.
create function public.i02_entry_resolve(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare q public.qr_codes;t public.dining_tables;s public.table_sessions;st public.stores;g public.guest_access;
 b text:=input->>'browserHash';p text:=input->>'grantProof';loc jsonb:=input->'location';mode text;state text;
 authorized boolean:=false;holder boolean:=false;attempt boolean:=false;live boolean;retry integer;n integer;result jsonb;
begin
 if action not in('resolve','authorize') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if b is null or b !~ '^[a-f0-9]{64}$' or p is null or p !~ '^[a-f0-9]{64}$' then return public.p2_fail('UNAUTHORIZED'); end if;
 select * into q from public.qr_codes where public_code=input->>'qrCode';
 if not found then return public.p2_fail('INVALID_QR'); end if;
 if q.type='takeaway' then
  if action='authorize' then return public.p2_fail('INVALID_QR'); end if;
  return public.i01_entry_execute('resolve',input);
 end if;
 select * into st from public.stores where id=q.store_id for key share;
 select * into t from public.dining_tables where id=q.table_id and store_id=q.store_id and active for share;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 select * into q from public.qr_codes where id=q.id and active and retired_at is null for share;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 select * into s from public.table_sessions where table_id=t.id and store_id=st.id and status in('open','checkout_pending') for share;
 mode:=coalesce(s.effective_table_entry_mode,st.table_entry_mode,'PIN_REQUIRED');
 live:=s.id is not null and s.code_expires_at>clock_timestamp();
 if coalesce((input->>'newBrowser')::boolean,false) then
  insert into public.guest_browser_contexts(token_hash) values(b) on conflict do nothing;
 end if;
 if not exists(select 1 from public.guest_browser_contexts where token_hash=b and expires_at>clock_timestamp()) then return public.p2_fail('UNAUTHORIZED'); end if;
 select * into g from public.guest_access where scope_id=s.id and store_id=st.id and browser_context_hash=b
  and token_hash=encode(extensions.digest(p||':'||s.id::text,'sha256'),'hex') for share;
 authorized:=live and g.id is not null and g.revoked_at is null and g.expires_at>clock_timestamp();
 holder:=authorized and g.id=s.claimed_by_guest_access_id and not s.claim_recovery_required;
 -- Device limits are primary. Coarse per-QR/IP ceilings are deliberately high
 -- for shared Wi-Fi, and the IP key always includes the table/store scope.
 retry:=public.p2_rate('read:'||b||':'||q.id,60);
 n:=public.p2_rate('quick-resolve-table:'||q.id,1200);retry:=greatest(retry,n);
 if input->>'ipHash' ~ '^[a-f0-9]{64}$' then n:=public.p2_rate('quick-resolve-ip:'||(input->>'ipHash')||':'||q.id,600);retry:=greatest(retry,n); end if;
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if action='authorize' then
  if not live then return public.p2_fail('SESSION_EXPIRED'); end if;
  if s.status<>'open' then return public.p2_fail('SESSION_CHECKOUT_PENDING'); end if;
  if not(st.accepting_orders and st.accept_dine_in) then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
  if mode='PIN_REQUIRED' then return public.p2_fail('SESSION_REQUIRED'); end if;
 end if;
 if live and s.status='open' and st.accepting_orders and st.accept_dine_in and mode<>'PIN_REQUIRED' and not authorized then
  if g.id is not null then
   if action='authorize' then return public.p2_fail('GUEST_GRANT_EXPIRED'); end if;
  elsif mode='QR_QUICK' or action='authorize' then
   retry:=public.p2_rate('quick-authorize:'||b||':'||q.id,10);
   n:=public.p2_rate('quick-issue-table:'||q.id,300);retry:=greatest(retry,n);
   if input->>'ipHash' ~ '^[a-f0-9]{64}$' then n:=public.p2_rate('quick-issue-ip:'||(input->>'ipHash')||':'||q.id,200);retry:=greatest(retry,n); end if;
   if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
   if mode='QR_QUICK_WITH_LOCATION' then
    if loc is null then return public.p2_fail('LOCATION_REQUIRED'); end if;
    if jsonb_typeof(loc)<>'object' or jsonb_typeof(loc->'latitude') is distinct from 'number'
     or jsonb_typeof(loc->'longitude') is distinct from 'number' or jsonb_typeof(loc->'accuracyMeters') is distinct from 'number'
     or (loc->>'latitude')::numeric not between -90 and 90 or (loc->>'longitude')::numeric not between -180 and 180
     or (loc->>'accuracyMeters')::numeric not between 0 and 10000 then return public.p2_fail('VALIDATION_ERROR'); end if;
    if (loc->>'accuracyMeters')::numeric>(s.entry_location_policy->>'maxAccuracyMeters')::numeric then return public.p2_fail('LOCATION_ACCURACY_INSUFFICIENT'); end if;
    if not public.i02_location_allowed(s.entry_location_policy,(loc->>'latitude')::numeric,(loc->>'longitude')::numeric,(loc->>'accuracyMeters')::numeric) then return public.p2_fail('LOCATION_OUTSIDE_ALLOWED_AREA'); end if;
   end if;
   insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at)
    values(st.id,s.id,encode(extensions.digest(p||':'||s.id::text,'sha256'),'hex'),b,least(s.code_expires_at,clock_timestamp()+interval '12 hours'))
    on conflict(browser_context_hash,scope_id) do nothing;
   select * into g from public.guest_access where scope_id=s.id and store_id=st.id and browser_context_hash=b
    and token_hash=encode(extensions.digest(p||':'||s.id::text,'sha256'),'hex');
   authorized:=g.id is not null and g.revoked_at is null and g.expires_at>clock_timestamp();
  end if;
 end if;
 if not live then state:='session_closed';
 elsif s.status='checkout_pending' then state:='checkout_pending';
 elsif s.claim_recovery_required or(s.claimed_by_guest_access_id is not null and s.claimed_by_guest_access_id is distinct from g.id) then state:='table_in_use';
 elsif g.id is not null and not authorized then state:='grant_expired';
 elsif not(st.accepting_orders and st.accept_dine_in) then state:='admission_disabled';
 elsif holder then state:='claimed_by_me';
 elsif authorized then state:='eligible_unclaimed';
 else state:='verification_required'; end if;
 attempt:=state in('eligible_unclaimed','claimed_by_me');
 result:=jsonb_build_object('type','table','mode','dine_in','store',jsonb_build_object('id',st.id,'name',st.name,'timezone',st.timezone,'acceptingOrders',st.accepting_orders and st.accept_dine_in),
  'table',jsonb_build_object('id',t.id,'label',t.label),'requiresSessionCode',mode='PIN_REQUIRED' and not authorized,
  'session',case when authorized and (s.claimed_by_guest_access_id is null or holder) then jsonb_build_object('id',s.id,'status',s.status) else null end,
  'effectiveTableEntryMode',mode,'entryAuthorized',authorized,'canAttemptFirstOrder',attempt and s.claimed_by_guest_access_id is null,
  'canPlaceOrder',attempt,'canReadOwnOrders',coalesce(holder,false),'isSessionHolder',coalesce(holder,false),'orderingAccess',state,
  'locationRequired',live and mode='QR_QUICK_WITH_LOCATION' and not authorized and state='verification_required');
 return jsonb_build_object('data',result);
end; $$;

-- Preserve the I01 entry/claim transaction and only add the mode projection.
-- Rename rather than bypass the I01 wrapper: owner_claims and guest checks stay intact.
alter function public.p2_execute(text,jsonb) rename to i02_entry_base;
create function public.p2_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog as $$
begin
 if action in('resolve','authorize') then return public.i02_entry_resolve(action,input); end if;
 return public.i02_entry_base(action,input);
end; $$;

-- Owner settings: legacy P6 fields remain unchanged; mode changes are owner-only, audited and idempotent.
create or replace function public.p6_ordering_view(st public.stores) returns jsonb language sql stable set search_path=pg_catalog as $$ select jsonb_build_object('storeId',st.id,'version',st.version,'acceptingOrders',st.accepting_orders,'acceptDineIn',st.accept_dine_in,'acceptTakeaway',st.accept_takeaway,'pausedAt',st.ordering_paused_at,'availability',jsonb_build_array(public.p6_availability(st,'dine_in'),public.p6_availability(st,'takeaway')),'tableEntryMode',st.table_entry_mode,'locationPolicy',st.table_entry_location_policy,'policyAppliesTo','new_sessions'); $$;
create or replace function public.p6_ordering_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare sid uuid:=(input->>'storeId')::uuid;actor uuid:=(input->>'ownerId')::uuid;cmd uuid:=(input->>'requestId')::uuid;
 st public.stores;op public.operation_requests;new_mode text;new_policy jsonb;reason text;fp text;result jsonb;retry integer;mode_change boolean;event_uuid uuid;
begin
 if action not in('get','patch') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if actor is null or not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='patch' then
  if cmd is null or input->>'expectedVersion' is null or not(input ?| array['acceptingOrders','acceptDineIn','acceptTakeaway','tableEntryMode','locationPolicy'])
   or exists(select 1 from jsonb_each(input) x where x.key in('acceptingOrders','acceptDineIn','acceptTakeaway') and jsonb_typeof(x.value)<>'boolean') then return public.p2_fail('VALIDATION_ERROR'); end if;
  fp:=encode(extensions.digest((input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||cmd,0));
  select * into op from public.operation_requests where store_id=sid and request_id=cmd;
  if found then
   if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
   if op.operation<>'ordering.patch' or op.request_fingerprint<>fp then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
   return jsonb_build_object('data',op.result_json);
  end if;
 end if;
 retry:=public.p2_rate('owner:'||actor||':'||case action when 'get' then 'read' else 'write' end,case action when 'get' then 120 else 30 end);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 select * into st from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='get' then return jsonb_build_object('data',public.p6_ordering_view(st)); end if;
 if st.version is distinct from (input->>'expectedVersion')::bigint then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 new_mode:=case when input ? 'tableEntryMode' then input->>'tableEntryMode' else st.table_entry_mode end;
 new_policy:=case when input ? 'locationPolicy' then nullif(input->'locationPolicy','null'::jsonb) else st.table_entry_location_policy end;
 if new_mode is null or new_mode not in('PIN_REQUIRED','QR_QUICK','QR_QUICK_WITH_LOCATION')
  or(new_policy is not null and not public.i02_valid_location_policy(new_policy))
  or(new_mode='QR_QUICK_WITH_LOCATION' and not public.i02_valid_location_policy(new_policy)) then return public.p2_fail('VALIDATION_ERROR'); end if;
 mode_change:=(st.table_entry_mode,st.table_entry_location_policy) is distinct from (new_mode,new_policy);
 reason:=btrim(coalesce(input->>'reason',''));
 if (input ? 'tableEntryMode' or input ? 'locationPolicy') and (length(reason)<5 or length(reason)>500) then return public.p2_fail('VALIDATION_ERROR'); end if;
 if mode_change and new_mode<>'PIN_REQUIRED' and input->'acknowledgeRemoteQrRisk' is distinct from 'true'::jsonb then return public.p2_fail('VALIDATION_ERROR'); end if;
 if mode_change then
  insert into public.table_entry_mode_audit(store_id,actor_id,request_id,old_mode,new_mode,old_location_policy,new_location_policy,reason,acknowledged_remote_qr_risk)
   values(sid,actor,cmd,st.table_entry_mode,new_mode,st.table_entry_location_policy,new_policy,reason,input->'acknowledgeRemoteQrRisk' is not distinct from 'true'::jsonb);
 end if;
 update public.stores set table_entry_mode=new_mode,table_entry_location_policy=new_policy,
  accepting_orders=coalesce((input->>'acceptingOrders')::boolean,accepting_orders),accept_dine_in=coalesce((input->>'acceptDineIn')::boolean,accept_dine_in),accept_takeaway=coalesce((input->>'acceptTakeaway')::boolean,accept_takeaway),
  ordering_paused_at=case when coalesce((input->>'acceptingOrders')::boolean,accepting_orders) and coalesce((input->>'acceptDineIn')::boolean,accept_dine_in) and coalesce((input->>'acceptTakeaway')::boolean,accept_takeaway) then null else clock_timestamp() end
  where id=sid returning * into st;
 result:=public.p6_ordering_view(st);
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json) values(sid,cmd,actor,'ordering.patch',fp,result);
 event_uuid:=gen_random_uuid();insert into public.outbox_events(id,topic,aggregate_id,version,payload) values(event_uuid,'store.updated',sid,st.version,jsonb_build_object('eventId',event_uuid,'aggregateId',sid,'version',st.version,'type','store.updated'));
 return jsonb_build_object('data',result);
end; $$;

-- Explicit payment and release are separate state transitions. Exact source
-- preflight above prevents overwriting unknown billing/receipt hotfixes.
do $billing$
declare def text;before_def text;
begin
 before_def:=replace(pg_get_functiondef('public.p5_ordering_session_execute(text,jsonb)'::regprocedure),chr(13),'');
 def:=replace(before_def,'update public.table_sessions set status=''closed'' where id=s.id returning * into s;',
  'update public.table_sessions set version=version+1 where id=s.id returning * into s;');
 def:=replace(def,'topic:=case when action=''confirm_received'' then ''table_session.closed'' else ''table_session.updated'' end;',
  'topic:=''table_session.updated'';');
 if def=before_def or strpos(def,'set status=''closed'' where id=s.id')>0 then raise exception 'I02 billing source markers missing'; end if;
 execute def;
 before_def:=replace(pg_get_functiondef('public.p5_settlement_guard()'::regprocedure),chr(13),'');
 def:=replace(before_def,'if s.status<>''closed'' or c.table_session_id is distinct from s.id or c.session_version<>s.version-1',
  'if s.status not in(''checkout_pending'',''closed'') or c.table_session_id is distinct from s.id or (s.status=''checkout_pending'' and c.session_version<>s.version-1) or (s.status=''closed'' and c.session_version not in(s.version-1,s.version-2))');
 if def=before_def then raise exception 'I02 settlement guard source marker missing'; end if;
 execute def;
 -- A paid, still occupied table has no FINAL receipt yet. It must be frozen,
 -- match the immutable settlement, and cannot contain a premature receipt.
 before_def:=replace(pg_get_functiondef('public.p5_receipt_guard()'::regprocedure),chr(13),'');
 def:=replace(before_def,' if r.id is distinct from p.id', $guard$
 if s.status='checkout_pending' and r.id is null and tg_table_name='session_settlements' then return null; end if;
 if r.id is distinct from p.id$guard$);
 if def=before_def then raise exception 'I02 receipt guard source marker missing'; end if;
 execute def;
end; $billing$;

alter table public.session_settlement_audit_log drop constraint session_settlement_audit_log_action_check;
alter table public.session_settlement_audit_log add constraint session_settlement_audit_log_action_check check(action in('begin_checkout','cancel_checkout','confirm_received','close'));

create function public.i02_paid_session_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if public.p5_session_paid(new.id) and new.status not in('checkout_pending','closed') then
  raise check_violation using message='Paid session cannot reopen';
 end if;
 return null;
end; $$;
create constraint trigger i02_paid_session_guard after update on public.table_sessions deferrable initially deferred for each row execute function public.i02_paid_session_guard();

create function public.i02_close_session(input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare sid uuid:=(input->>'storeId')::uuid;actor uuid:=(input->>'ownerId')::uuid;cmd uuid:=(input->>'requestId')::uuid;
 target uuid:=(input->>'sessionId')::uuid;s public.table_sessions;op public.operation_requests;p public.session_settlements;
 fp text;bill jsonb;result jsonb;retry integer;event_uuid uuid;
begin
 if actor is null or not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if cmd is null or target is null or input->>'expectedVersion' is null or input->'confirm' is distinct from 'true'::jsonb then return public.p2_fail('VALIDATION_ERROR'); end if;
 fp:=encode(extensions.digest((input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||cmd,0));
 select * into op from public.operation_requests where store_id=sid and request_id=cmd;
 if found then
  if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
  if op.operation<>'session.close' or op.request_fingerprint<>fp then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',op.result_json);
 end if;
 retry:=public.p2_rate('owner:'||actor||':write',30);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 perform 1 from public.stores where id=sid for no key update;
 select * into s from public.table_sessions where id=target and store_id=sid for update;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if s.status<>'checkout_pending' or s.version is distinct from (input->>'expectedVersion')::bigint then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 select * into p from public.session_settlements where table_session_id=s.id and store_id=sid and status='succeeded';
 if not found then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 perform 1 from public.orders where table_session_id=s.id order by id for update;
 bill:=public.p5_session_bill(s.id);
 if (bill->>'outstandingOrders')::bigint<>0 or bill->>'billVersion' is distinct from p.bill_version or (bill->>'totalVnd')::bigint<>p.total_vnd then return public.p2_fail('BILL_CHANGED'); end if;
 update public.table_sessions set status='closed' where id=s.id returning * into s;
 select receipt.bill into bill from public.session_receipts receipt where table_session_id=s.id and store_id=sid;
 if bill is null then raise check_violation using message='Close requires final receipt'; end if;
 insert into public.session_settlement_audit_log(store_id,table_session_id,actor_id,action,request_id,before_status,after_status,session_version,bill_version,total_vnd)
  values(sid,s.id,actor,'close',cmd,'checkout_pending','closed',s.version,p.bill_version,p.total_vnd);
 event_uuid:=gen_random_uuid();insert into public.outbox_events(id,topic,aggregate_id,version,payload)
  values(event_uuid,'table_session.closed',s.id,s.version,jsonb_build_object('eventId',event_uuid,'aggregateId',s.id,'version',s.version,'type','table_session.closed'));
 result:=jsonb_build_object('detail',jsonb_build_object('table',bill->'table','session',bill->'session','orders',
  coalesce((select jsonb_agg(value-'lines'-'payment'-'note') from jsonb_array_elements(bill->'orders')),'[]'::jsonb)),
  'bill',bill,'settlement',jsonb_build_object('id',p.id,'tableSessionId',s.id,'totalVnd',p.total_vnd,'paymentMethod',p.payment_method,'status','succeeded','settledAt',p.settled_at));
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json) values(sid,cmd,actor,'session.close',fp,result);
 return jsonb_build_object('data',result);
end; $$;

alter function public.p5_session_execute(text,jsonb) rename to i02_receipt_base;
create function public.p5_session_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
begin
 if action='close' then return public.i02_close_session(input); end if;
 -- An attempt-only grant cannot read even an empty private bill. Final receipt
 -- proofs continue through the existing independently scoped receipt executor.
 if action='guest_bill' and not exists(
  select 1 from public.table_sessions s join public.qr_codes q on q.table_id=s.table_id and q.store_id=s.store_id
   join public.guest_access g on g.id=s.claimed_by_guest_access_id and g.store_id=s.store_id and g.scope_id=s.id
  where q.public_code=input->>'qrCode' and (input->>'sessionId' is null or s.id=(input->>'sessionId')::uuid)
   and g.browser_context_hash=input->>'browserHash' and g.token_hash=encode(extensions.digest((input->>'grantProof')||':'||s.id::text,'sha256'),'hex')
 ) and not exists(
  select 1 from public.session_receipt_access r join public.table_sessions s on s.id=r.table_session_id and s.store_id=r.store_id
   join public.qr_codes q on q.table_id=s.table_id and q.store_id=s.store_id
  where q.public_code=input->>'qrCode' and (input->>'sessionId' is null or s.id=(input->>'sessionId')::uuid)
   and r.browser_context_hash=input->>'browserHash' and r.token_hash=encode(extensions.digest((input->>'grantProof')||':'||s.id::text,'sha256'),'hex')
 ) then return public.p2_fail('SESSION_REQUIRED'); end if;
 return public.i02_receipt_base(action,input);
end; $$;

revoke all on function public.i02_paid_session_guard(),public.i02_close_session(jsonb),public.p5_session_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.i02_paid_session_guard(),public.i02_close_session(jsonb),public.p5_session_execute(text,jsonb) to service_role;

revoke all on function public.i02_session_policy_snapshot(),public.i02_valid_location_policy(jsonb),public.i02_location_allowed(jsonb,numeric,numeric,numeric),public.i02_entry_resolve(text,jsonb),public.p2_execute(text,jsonb),public.p6_ordering_view(public.stores),public.p6_ordering_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.i02_session_policy_snapshot(),public.i02_valid_location_policy(jsonb),public.i02_location_allowed(jsonb,numeric,numeric,numeric),public.i02_entry_resolve(text,jsonb),public.p2_execute(text,jsonb),public.p6_ordering_view(public.stores),public.p6_ordering_execute(text,jsonb) to service_role;
notify pgrst,'reload schema';commit;
