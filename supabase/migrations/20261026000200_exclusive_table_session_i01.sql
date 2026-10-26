-- I01: forward-only, service-role invoker RPCs; no production execution.
begin;
set local lock_timeout='3s';
-- Canonical source baseline only. Ops/deployed drift must be reconciled, never overwritten.
do $preflight$
declare expected record;
begin
 for expected in select * from (values ('public.p3_order_execute(text,jsonb)','fce260cef7073eb04703b22738d5f6fb'),('public.p5_session_execute(text,jsonb)','24c009c20401bf9c36f03fbf34c23afd'),('public.p3_session_access(public.table_sessions,text,text)','d70c71a9ce2175d54bbb5dae61503882'),('public.p2_session_guard()','16ca894fbcdee6939cc8a8e3b882ce78')) x(signature,digest) loop
  if not exists(select 1 from pg_proc where oid=to_regprocedure(expected.signature)
   and md5(replace(prosrc,chr(13),''))=expected.digest and not prosecdef
   and proconfig @> array['search_path=pg_catalog']) then
   raise exception 'I01 unsupported function drift: %',expected.signature;
  end if;
 end loop;
end; $preflight$;

alter table public.guest_access add constraint guest_access_claim_scope unique(store_id,scope_id,id);
alter table public.table_sessions
 add column claimed_by_guest_access_id uuid,
 add column claimed_at timestamptz,
 add column claim_version bigint not null default 0 check(claim_version>=0),
 add column claim_recovery_required boolean not null default false,
 add constraint table_session_claim_scope foreign key(store_id,id,claimed_by_guest_access_id)
  references public.guest_access(store_id,scope_id,id) on delete restrict,
 add constraint table_session_claim_shape check((claimed_by_guest_access_id is null)=(claimed_at is null));
-- Never let a new PIN visitor inherit existing orders. Quarantine ambiguous
-- linkage; single secure issuer backfill is possible only for live sessions.
update public.table_sessions s set claim_recovery_required=true
 where s.status<>'closed' and exists(select 1 from public.orders o where o.table_session_id=s.id);
with proven as (
 select o.table_session_id,(array_agg(distinct r.guest_access_id))[1] as grant_id,min(o.accepted_at) as accepted
 from public.orders o left join public.order_requests r on r.order_id=o.id and r.store_id=o.store_id
 where o.type='dine_in' group by o.table_session_id
 having count(*)=count(r.order_id) and count(distinct r.guest_access_id)=1
)
update public.table_sessions s set claimed_by_guest_access_id=p.grant_id,
 claimed_at=p.accepted,claim_version=1,claim_recovery_required=false
 from proven p where s.id=p.table_session_id and s.status<>'closed';

create table public.table_session_recovery_challenges(
 challenge_hash text primary key check(challenge_hash ~ '^[a-f0-9]{64}$'),
 store_id uuid not null,session_id uuid not null,receiver_id uuid not null,
 expires_at timestamptz not null,consumed_at timestamptz,
 foreign key(store_id,session_id,receiver_id) references public.guest_access(store_id,scope_id,id)
);
create table public.table_session_recovery_audit(
 id uuid primary key default gen_random_uuid(),store_id uuid not null,session_id uuid not null,
 owner_id uuid not null references auth.users(id),request_id uuid not null,
 old_grant_id uuid,new_grant_id uuid not null,reason text not null,
 claim_version bigint not null,created_at timestamptz not null default clock_timestamp(),
 unique(store_id,request_id),foreign key(store_id,session_id) references public.table_sessions(store_id,id)
);
alter table public.table_session_recovery_challenges enable row level security;
alter table public.table_session_recovery_audit enable row level security;
revoke all on public.table_session_recovery_challenges,public.table_session_recovery_audit from public,anon,authenticated,service_role;
grant select,insert,update on public.table_session_recovery_challenges to service_role;
grant select,insert on public.table_session_recovery_audit to service_role;

create function public.i01_claim_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.claimed_by_guest_access_id is distinct from old.claimed_by_guest_access_id then
  if new.claimed_by_guest_access_id is null or new.claimed_at is null or new.claim_version<>old.claim_version+1
   or not exists(select 1 from public.guest_access as claim_grant where claim_grant.id=new.claimed_by_guest_access_id
      and claim_grant.store_id=new.store_id and claim_grant.scope_id=new.id
      and claim_grant.revoked_at is null and claim_grant.expires_at>clock_timestamp()) then
   raise check_violation using message='Invalid table session ownership claim';
  end if;
  if old.claimed_by_guest_access_id is not null and not exists(
   select 1 from public.table_session_recovery_audit as recovery
    where recovery.session_id=new.id and recovery.new_grant_id=new.claimed_by_guest_access_id
      and recovery.claim_version=new.claim_version) then
   raise check_violation using message='Ownership transfer requires audited owner recovery';
  end if;
 end if;
 return new;
end; $$;
create trigger i01_claim_guard before update on public.table_sessions for each row execute function public.i01_claim_guard();

create or replace function public.p3_session_access(s public.table_sessions,browser_hash text,proof text) returns jsonb
language plpgsql set search_path=pg_catalog as $$
declare verified_grant public.guest_access; retry integer;
begin
 if s.id is null or s.status='closed' or s.code_expires_at<=clock_timestamp() then return public.p2_fail('SESSION_EXPIRED'); end if;
 perform 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp() for share;
 if not found then return public.p2_fail('UNAUTHORIZED'); end if;
 select * into verified_grant from public.guest_access where store_id=s.store_id and scope_id=s.id and browser_context_hash=browser_hash
  and token_hash=encode(extensions.digest(proof||':'||s.id::text,'sha256'),'hex') for share;
 if not found then return public.p2_fail('SESSION_REQUIRED'); end if;
 if verified_grant.revoked_at is not null or verified_grant.expires_at<=clock_timestamp() then return public.p2_fail('GUEST_GRANT_EXPIRED'); end if;
 if s.claim_recovery_required or (s.claimed_by_guest_access_id is not null and s.claimed_by_guest_access_id<>verified_grant.id) then
  retry:=public.p2_rate('exclusive-denied:'||browser_hash||':'||s.id,20);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  return public.p2_fail('TABLE_IN_USE');
 end if;
 return jsonb_build_object('accessId',verified_grant.id);
end; $$;

create or replace function public.p3_order_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare
 browser_hash text:=input->>'browserHash'; proof text:=input->>'grantProof'; cmd jsonb:=input->'command';
 q public.qr_codes; t public.dining_tables; st public.stores; s public.table_sessions; o public.orders; r public.order_requests;
 item public.menu_items; opt public.menu_item_options; variant public.menu_item_variants; line jsonb; oid jsonb; opts jsonb; snapshots jsonb:='[]';
 access_result jsonb; result jsonb; fingerprint text; retry integer; qty integer; line_ordinal integer:=0;
 unit numeric; base numeric; line_total numeric; total numeric:=0; quantity integer:=0; accepted timestamptz; day date; ticket bigint;
begin
 cmd:=public.p3_normalize_command(cmd);
 if action not in('create','get') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if browser_hash is null or browser_hash !~ '^[a-f0-9]{64}$' or proof is null or proof !~ '^[a-f0-9]{64}$'
  or not exists(select 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp()) then return public.p2_fail('UNAUTHORIZED'); end if;
 if action='get' then
  select * into o from public.orders where id=(input->>'orderId')::uuid;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  -- Check membership before exposing expired/current session state to outsiders.
  if not exists(select 1 from public.table_sessions private_session join public.guest_access holder_cap on holder_cap.id=private_session.claimed_by_guest_access_id
    where private_session.id=o.table_session_id and holder_cap.scope_id=o.table_session_id and holder_cap.store_id=o.store_id and holder_cap.browser_context_hash=browser_hash
    and holder_cap.token_hash=encode(extensions.digest(proof||':'||o.table_session_id::text,'sha256'),'hex')) then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  select * into s from public.table_sessions where id=o.table_session_id and store_id=o.store_id for share;
  access_result:=public.p3_session_access(s,browser_hash,proof);
  if access_result ? 'error' then return access_result; end if;
  retry:=public.p2_rate('order-read:'||browser_hash||':'||o.id,60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  -- Lock order after session, then fetch a fresh projection for future transitions.
  select * into o from public.orders where id=o.id for share;
  result:=public.p3_order_view(o);
  if coalesce((input->>'includePickup')::boolean,false) then
   result:=jsonb_build_object('order',result,'pickup',null);
  end if;
  return jsonb_build_object('data',result);
 end if;
 -- Locator is not a permission. Keep retired rows locatable for authenticated replay.
 select * into q from public.qr_codes where public_code=cmd->>'qrCode';
 if not found then return public.p2_fail('INVALID_QR'); end if;
 fingerprint:=encode(extensions.digest(jsonb_build_object('operation','create_order','command',cmd-'clientRequestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended('order:'||q.store_id::text||':'||(cmd->>'clientRequestId'),0));
 select * into r from public.order_requests where store_id=q.store_id and client_request_id=(cmd->>'clientRequestId')::uuid;
 if found then
  if r.browser_context_hash<>browser_hash then return public.p2_fail('FORBIDDEN'); end if;
  select * into o from public.orders where id=r.order_id;
  select * into s from public.table_sessions where id=o.table_session_id and store_id=o.store_id for share;
  access_result:=public.p3_session_access(s,browser_hash,proof);
  if access_result ? 'error' then return access_result; end if;
  if r.guest_access_id<>(access_result->>'accessId')::uuid then return public.p2_fail('FORBIDDEN'); end if;
  if r.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',r.result_json);
 end if;
 -- Uniform order: command advisory -> store -> table -> QR -> session -> grant -> rate -> counter/order.
 -- Serialize menu/settings writes without blocking FK KEY SHARE checks during
 -- a concurrent session close. FOR UPDATE here creates a store/session FK cycle.
 select * into st from public.stores where id=q.store_id for no key update;
 if q.type='table' then
  select * into t from public.dining_tables where id=q.table_id and store_id=q.store_id and active for share;
  if not found then return public.p2_fail('INVALID_QR'); end if;
 end if;
 select * into q from public.qr_codes where id=q.id and store_id=st.id and active and retired_at is null for share;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 if q.type<>'table' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 select * into s from public.table_sessions where table_id=t.id and store_id=st.id and status in('open','checkout_pending') for update;
 access_result:=public.p3_session_access(s,browser_hash,proof);
 if access_result ? 'error' then return access_result; end if;
 if s.status<>'open' then return public.p2_fail('SESSION_CHECKOUT_PENDING'); end if;
 retry:=public.p2_rate('order-create:'||browser_hash||':'||st.id,10);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if not (st.accepting_orders and st.accept_dine_in) then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
 -- All validation happens before any counter/order/resource writes. Options are optional/additive.
 for line in select value from jsonb_array_elements(cmd->'items') loop
  select i.* into item from public.menu_items i join public.menu_categories c on c.store_id=i.store_id and c.id=i.category_id
   where i.id=(line->>'menuItemId')::uuid and i.store_id=st.id and i.active and i.available and c.active and i.archived_at is null and c.archived_at is null;
  if not found then return public.p2_fail('OUT_OF_STOCK'); end if;
  opts:='[]';
  if item.price_mode='variants' then
   if not (line ? 'variantId') or line->>'variantId' is null then return public.p2_fail('VARIANT_REQUIRED'); end if;
   select * into variant from public.menu_item_variants where id=(line->>'variantId')::uuid and menu_item_id=item.id and store_id=st.id and is_active;
   if not found then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=variant.price_vnd; unit:=base;
  else
   if line ? 'variantId' and line->>'variantId' is not null then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=item.price_vnd; unit:=base;
  end if;
  qty:=(line->>'quantity')::integer;
  if qty not between 1 and 99 or jsonb_array_length(line->'optionIds')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
  for oid in select value from jsonb_array_elements(line->'optionIds') loop
   select * into opt from public.menu_item_options where id=(oid#>>'{}')::uuid and item_id=item.id and store_id=st.id and active;
   if not found or exists(select 1 from jsonb_array_elements(opts) x where x->>'menu_option_id'=opt.id::text) then return public.p2_fail('VALIDATION_ERROR'); end if;
   opts:=opts||jsonb_build_array(jsonb_build_object('menu_option_id',opt.id,'name',opt.name,'price_delta_vnd',opt.price_delta_vnd));
   unit:=unit+opt.price_delta_vnd;
  end loop;
  line_total:=unit*qty; total:=total+line_total; quantity:=quantity+qty; line_ordinal:=line_ordinal+1;
  if unit>9007199254740991 or line_total>9007199254740991 or total>9007199254740991 or line_ordinal>100 then return public.p2_fail('VALIDATION_ERROR'); end if;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('item_id',item.id,'name',item.name,'variant_id',case when item.price_mode='variants' then variant.id else null end,'variant_name',case when item.price_mode='variants' then variant.name else null end,'base',base,'options',opts,'unit',unit,'qty',qty,'total',line_total,'note',line->'note','ordinal',line_ordinal));
 end loop;
 if line_ordinal=0 then return public.p2_fail('VALIDATION_ERROR'); end if;
 -- Availability/option errors precede stale revision, per R04. Zero VND dine-in is valid; no provider involved.
 if cmd->>'menuRevision'<>st.menu_revision::text then return public.p2_fail('PRICE_CHANGED'); end if;
 if s.claimed_by_guest_access_id is null then
  update public.table_sessions set claimed_by_guest_access_id=(access_result->>'accessId')::uuid,
   claimed_at=clock_timestamp(),claim_version=claim_version+1,version=version+1 where id=s.id returning * into s;
  insert into public.outbox_events(topic,aggregate_id,version,payload) values('table_session.updated',s.id,s.version,
   jsonb_build_object('aggregateId',s.id,'version',s.version,'type','table_session.updated'));
 end if;
 accepted:=clock_timestamp(); day:=public.p3_service_date(accepted,st.timezone);
 ticket:=public.p3_next_ticket(st.id,day);
 insert into public.orders(store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note,created_at,updated_at)
 values(st.id,'dine_in',s.id,t.id,t.label,'accepted',(cmd->>'clientRequestId')::uuid,ticket,day,accepted,total::bigint,quantity,cmd->>'note',accepted,accepted) returning * into o;
 insert into public.order_items(store_id,order_id,ordinal,item_id,variant_id,variant_name_snapshot,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
 select st.id,o.id,(x->>'ordinal')::integer,(x->>'item_id')::uuid,(x->>'variant_id')::uuid,x->>'variant_name',x->>'name',(x->>'base')::bigint,x->'options',(x->>'unit')::bigint,(x->>'qty')::integer,(x->>'total')::bigint,x->>'note'
 from jsonb_array_elements(snapshots) x;
 result:=public.p3_order_view(o);
 insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
 values(st.id,o.client_request_id,browser_hash,(access_result->>'accessId')::uuid,o.id,fingerprint,result);
 insert into public.order_events(store_id,order_id,event_type,version) values(st.id,o.id,'order.created',1),(st.id,o.id,'order.accepted',1);
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
 select event_id,topic,o.id,1,jsonb_build_object('eventId',event_id,'aggregateId',o.id,'version',1,'type',topic)
 from (values('order.created'::text,gen_random_uuid()),('order.accepted'::text,gen_random_uuid())) events(topic,event_id);
 return jsonb_build_object('data',result);
end; $$;
create or replace function public.p5_session_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare target uuid:=(input->>'sessionId')::uuid; s public.table_sessions; receipt_cap public.session_receipt_access;
 result jsonb; failure text; retry integer; browser text:=input->>'browserHash'; proof text:=input->>'grantProof';
begin
 if action not in('guest_bill','guest_receipt','owner_receipt') then return public.p5_ordering_session_execute(action,input); end if;
 if action='owner_receipt' then
  result:=public.p5_ordering_session_execute('owner_bill',input);
  if result ? 'error' then return result; end if;
  select bill into result from public.session_receipts where table_session_id=target and store_id=(input->>'storeId')::uuid;
  if not found then return public.p2_fail('RECEIPT_NOT_READY'); end if;
  return jsonb_build_object('data',result);
 end if;
 if browser is null or browser !~ '^[a-f0-9]{64}$' or proof is null or proof !~ '^[a-f0-9]{64}$'
  or not exists(select 1 from public.guest_browser_contexts where token_hash=browser and expires_at>clock_timestamp()) then return public.p2_fail('UNAUTHORIZED'); end if;
 -- Limit before resource lookup, including guesses of nonexistent UUIDs/QRs.
 retry:=public.p2_rate('receipt-read:'||browser,60);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if action='guest_bill' then
  -- A QR is only a locator. Pick the newest session for which THIS browser has
  -- proof; a fresh live session cannot hide a former guest's paid receipt.
  select ts.* into s from public.table_sessions as ts join public.qr_codes as qr on qr.table_id=ts.table_id and qr.store_id=ts.store_id
  where qr.public_code=input->>'qrCode' and qr.type='table' and (target is null or ts.id=target)
   and (exists(select 1 from public.guest_access as live_cap where live_cap.scope_id=ts.id and live_cap.store_id=ts.store_id and live_cap.browser_context_hash=browser
    and live_cap.token_hash=encode(extensions.digest(proof||':'||ts.id::text,'sha256'),'hex')
    and (ts.claimed_by_guest_access_id is null or live_cap.id=ts.claimed_by_guest_access_id) and ts.status<>'closed')
    or exists(select 1 from public.session_receipt_access as receipt_cap_row where receipt_cap_row.table_session_id=ts.id and receipt_cap_row.store_id=ts.store_id and receipt_cap_row.browser_context_hash=browser
    and receipt_cap_row.token_hash=encode(extensions.digest(proof||':'||ts.id::text,'sha256'),'hex')))
  order by ts.opened_at desc,ts.id desc limit 1 for share of ts;
  if not found then
   insert into public.session_receipt_read_audit(browser_hash,requested_session_id,outcome) values(browser,target,'denied');
   return public.p2_fail(case when target is null then 'SESSION_REQUIRED' else 'RECEIPT_ACCESS_DENIED' end);
  end if;
  if s.status<>'closed' then return public.p5_ordering_session_execute('guest_bill',input); end if;
  target:=s.id;
 end if;
 select * into receipt_cap from public.session_receipt_access as receipt_cap_row where receipt_cap_row.table_session_id=target and receipt_cap_row.browser_context_hash=browser
  and receipt_cap_row.token_hash=encode(extensions.digest(proof||':'||target::text,'sha256'),'hex') for share;
 if not found or receipt_cap.revoked_at is not null then
  -- Distinguish not-yet-paid only for the proven active session holder.
  if action='guest_receipt' and exists(select 1 from public.guest_access as live_cap join public.table_sessions as live_session on live_session.id=live_cap.scope_id and live_session.store_id=live_cap.store_id
   where live_cap.scope_id=target and live_cap.browser_context_hash=browser and live_cap.revoked_at is null and live_cap.expires_at>clock_timestamp()
    and live_cap.id=live_session.claimed_by_guest_access_id and live_session.status in('open','checkout_pending') and live_cap.token_hash=encode(extensions.digest(proof||':'||target::text,'sha256'),'hex')) then
   failure:='RECEIPT_NOT_READY';
  else failure:='RECEIPT_ACCESS_DENIED'; end if;
 elsif receipt_cap.expires_at<=clock_timestamp() then failure:='RECEIPT_EXPIRED';
 else
  select bill into result from public.session_receipts as receipt_row where receipt_row.table_session_id=receipt_cap.table_session_id and receipt_row.store_id=receipt_cap.store_id;
  if not found then failure:='RECEIPT_NOT_READY'; end if;
 end if;
 insert into public.session_receipt_read_audit(browser_hash,requested_session_id,outcome) values(browser,target,
  case failure when 'RECEIPT_EXPIRED' then 'expired' when 'RECEIPT_NOT_READY' then 'not_ready' when 'RECEIPT_ACCESS_DENIED' then 'denied' else 'allowed' end);
 if failure is not null then return public.p2_fail(failure); end if;
 return jsonb_build_object('data',result);
end; $$;

create or replace function public.p2_session_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
declare changed_pin boolean;
begin
 if old.status='closed' and new is distinct from old then raise check_violation using message='Closed session is immutable'; end if;
 if new.store_id<>old.store_id or new.table_id<>old.table_id then raise check_violation using message='Session scope is immutable'; end if;
 changed_pin:=(new.code_hash,new.pin_key_id,new.pin_generation,new.pin_issued_at) is distinct from (old.code_hash,old.pin_key_id,old.pin_generation,old.pin_issued_at);
 if changed_pin then
  if old.status<>'open' or new.status<>'open' or new.pin_generation<>old.pin_generation+1 or new.pin_key_id is null
   or new.pin_issued_at is null or new.pin_issued_at<=coalesce(old.pin_issued_at,'-infinity'::timestamptz) then
   raise check_violation using message='Invalid PIN generation transition';
  end if;
 end if;
 if new.status<>old.status or changed_pin then new.version:=old.version+1; end if;
 if new.status='closed' then
  new.closed_at:=coalesce(new.closed_at,clock_timestamp());
  if old.status<>'closed' then
   insert into public.session_receipt_access(guest_access_id,store_id,table_session_id,token_hash,browser_context_hash,expires_at)
   select g.id,g.store_id,g.scope_id,g.token_hash,g.browser_context_hash,
    least(b.expires_at,p.settled_at+make_interval(secs=>policy.ttl_seconds))
   from public.guest_access g join public.guest_browser_contexts b on b.token_hash=g.browser_context_hash
    join public.session_settlements p on p.table_session_id=g.scope_id and p.store_id=g.store_id and p.status='succeeded'
    cross join public.session_receipt_policy policy
   where g.id=new.claimed_by_guest_access_id and g.scope_id=new.id and g.store_id=new.store_id and g.revoked_at is null
    and g.expires_at>clock_timestamp() and b.expires_at>clock_timestamp()
   for update of g
   on conflict do nothing;
  end if;
  update public.guest_access set revoked_at=coalesce(revoked_at,clock_timestamp()) where scope_id=new.id;
  delete from public.session_code_deliveries where session_id=new.id;
 end if;
 return new;
end; $$;

create function public.i01_claim_consistency() returns trigger language plpgsql set search_path=pg_catalog as $$
declare target uuid; current_session public.table_sessions;
begin
 if tg_table_name='table_sessions' then target:=new.id; else target:=new.table_session_id; end if;
 if target is null then return null; end if;
 select * into current_session from public.table_sessions where id=target;
 if current_session.claim_recovery_required then return null; end if;
 if exists(select 1 from public.orders where table_session_id=target) and current_session.claimed_by_guest_access_id is null then
  raise check_violation using message='Dine-in order requires session claim';
 end if;
 if current_session.claimed_by_guest_access_id is not null and not exists(
  select 1 from public.order_requests requests join public.orders orders on orders.id=requests.order_id and orders.store_id=requests.store_id
  where orders.table_session_id=target and requests.guest_access_id=current_session.claimed_by_guest_access_id)
  and not exists(select 1 from public.table_session_recovery_audit where session_id=target and new_grant_id=current_session.claimed_by_guest_access_id and claim_version=current_session.claim_version) then
  raise check_violation using message='Session claim requires accepted order or audited recovery';
 end if;
 return null;
end; $$;
create constraint trigger i01_session_claim_consistency after update on public.table_sessions deferrable initially deferred for each row execute function public.i01_claim_consistency();
create constraint trigger i01_order_claim_consistency after insert on public.orders deferrable initially deferred for each row execute function public.i01_claim_consistency();

-- Eligibility projection is advisory. Every mutation still rechecks under lock.
create function public.i01_ordering_access(input jsonb) returns jsonb language plpgsql set search_path=pg_catalog as $$
declare current_session public.table_sessions; entry_grant public.guest_access; store_row public.stores; state text;
begin
 select ts.* into current_session from public.table_sessions ts join public.qr_codes qr on qr.table_id=ts.table_id and qr.store_id=ts.store_id
  where qr.public_code=input->>'qrCode' and qr.active and qr.retired_at is null and ts.status in('open','checkout_pending');
 if not found then state:='session_closed';
 else
  select * into store_row from public.stores where id=current_session.store_id;
  select * into entry_grant from public.guest_access where scope_id=current_session.id and store_id=current_session.store_id
   and browser_context_hash=input->>'browserHash' and token_hash=encode(extensions.digest((input->>'grantProof')||':'||current_session.id::text,'sha256'),'hex');
  if current_session.code_expires_at<=clock_timestamp() then state:='session_closed';
  elsif current_session.status='checkout_pending' then state:='checkout_pending';
  elsif current_session.claim_recovery_required or (current_session.claimed_by_guest_access_id is not null and current_session.claimed_by_guest_access_id is distinct from entry_grant.id) then state:='table_in_use';
  elsif entry_grant.id is null then state:='verification_required';
  elsif entry_grant.revoked_at is not null or entry_grant.expires_at<=clock_timestamp()
   or not exists(select 1 from public.guest_browser_contexts where token_hash=input->>'browserHash' and expires_at>clock_timestamp()) then state:='grant_expired';
  elsif not(store_row.accepting_orders and store_row.accept_dine_in) then state:='admission_disabled';
  elsif current_session.claimed_by_guest_access_id=entry_grant.id then state:='claimed_by_me';
  else state:='eligible_unclaimed'; end if;
 end if;
 return jsonb_build_object('orderingAccess',state,'canPlaceOrder',state in('eligible_unclaimed','claimed_by_me'));
end; $$;

alter function public.p2_execute(text,jsonb) rename to i01_entry_execute;
create function public.p2_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog as $$
declare result jsonb; current_session public.table_sessions; permission jsonb; retry integer;
begin
 if action='owner_claims' then
  if not exists(select 1 from public.owner_members where store_id=(input->>'storeId')::uuid and auth_user_id=(input->>'ownerId')::uuid and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
  retry:=public.p2_rate('owner-claims:'||(input->>'ownerId'),120);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  select coalesce(jsonb_object_agg(ts.table_id::text,jsonb_build_object('claimed',ts.claimed_by_guest_access_id is not null,
   'claimedAt',ts.claimed_at,'claimVersion',ts.claim_version,'recoveryRequired',ts.claim_recovery_required)),'{}'::jsonb) into result
   from public.table_sessions ts where ts.store_id=(input->>'storeId')::uuid and ts.status in('open','checkout_pending');
  return jsonb_build_object('data',result);
 end if;
 result:=public.i01_entry_execute(action,input);
 if result ? 'error' then return result; end if;
 if action='resolve' and result->'data'->>'type'='table' then
  return jsonb_build_object('data',(result->'data')||public.i01_ordering_access(input));
 elsif action='guest' then
  select * into current_session from public.table_sessions where id=(result->'data'->>'sessionId')::uuid for share;
  permission:=public.p3_session_access(current_session,input->>'browserHash',input->>'grantProof');
  if permission ? 'error' then return permission; end if;
 end if;
 return result;
end; $$;

-- Receiver proves its own verified cookie. A random selector shown to staff
-- cannot authenticate the holder or be redeemed by a guest.
create function public.i01_recovery_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict error
declare current_session public.table_sessions; receiver public.guest_access; pairing public.table_session_recovery_challenges;
 command_row public.operation_requests; result jsonb; fingerprint text; retry integer;
 store_uuid uuid:=(input->>'storeId')::uuid; actor_uuid uuid:=(input->>'ownerId')::uuid; request_uuid uuid:=(input->>'requestId')::uuid;
begin
 if action='challenge' then
  if coalesce(input->>'challengeHash','') !~ '^[a-f0-9]{64}$' then return public.p2_fail('VALIDATION_ERROR'); end if;
  select ts.* into current_session from public.table_sessions ts join public.qr_codes qr on qr.table_id=ts.table_id and qr.store_id=ts.store_id
   where qr.public_code=input->>'qrCode' and qr.active and qr.retired_at is null and ts.status='open' for share of ts;
  if not found then return public.p2_fail('SESSION_EXPIRED'); end if;
  select * into receiver from public.guest_access ga where ga.scope_id=current_session.id and ga.store_id=current_session.store_id
   and ga.browser_context_hash=input->>'browserHash' and ga.token_hash=encode(extensions.digest((input->>'grantProof')||':'||current_session.id::text,'sha256'),'hex') for share;
  if not found then return public.p2_fail('SESSION_REQUIRED'); end if;
  if receiver.revoked_at is not null or receiver.expires_at<=clock_timestamp() or current_session.code_expires_at<=clock_timestamp()
   or not exists(select 1 from public.guest_browser_contexts where token_hash=receiver.browser_context_hash and expires_at>clock_timestamp()) then return public.p2_fail('GUEST_GRANT_EXPIRED'); end if;
  retry:=public.p2_rate('recovery:'||receiver.browser_context_hash,5);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  insert into public.table_session_recovery_challenges(challenge_hash,store_id,session_id,receiver_id,expires_at)
   values(input->>'challengeHash',current_session.store_id,current_session.id,receiver.id,least(receiver.expires_at,clock_timestamp()+interval '5 minutes')) returning * into pairing;
  return jsonb_build_object('data',jsonb_build_object('expiresAt',pairing.expires_at));
 end if;
 if action<>'recover' then return public.p2_fail('VALIDATION_ERROR'); end if;
 if actor_uuid is null or not exists(select 1 from public.owner_members where store_id=store_uuid and auth_user_id=actor_uuid and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if request_uuid is null or input->'confirm' is distinct from 'true'::jsonb or length(btrim(coalesce(input->>'reason','')))<5
  or length(input->>'reason')>500 or coalesce(input->>'challengeHash','') !~ '^[a-f0-9]{64}$' or input->>'expectedVersion' is null then return public.p2_fail('VALIDATION_ERROR'); end if;
 fingerprint:=encode(extensions.digest((input-'requestId'-'ownerId'-'storeId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(store_uuid::text||':'||request_uuid,0));
 select * into command_row from public.operation_requests where store_id=store_uuid and request_id=request_uuid;
 if found then
  if command_row.actor_id<>actor_uuid then return public.p2_fail('FORBIDDEN'); end if;
  if command_row.operation<>'session.recover' or command_row.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',command_row.result_json);
 end if;
 retry:=public.p2_rate('owner:'||actor_uuid||':write',30);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 perform 1 from public.stores where id=store_uuid for no key update;
 select * into current_session from public.table_sessions where id=(input->>'sessionId')::uuid and store_id=store_uuid for update;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 if current_session.status<>'open' or current_session.version<>(input->>'expectedVersion')::bigint or current_session.code_expires_at<=clock_timestamp()
  or not exists(select 1 from public.orders where table_session_id=current_session.id) then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 select * into pairing from public.table_session_recovery_challenges where challenge_hash=input->>'challengeHash'
  and store_id=store_uuid and session_id=current_session.id for update;
 if not found or pairing.consumed_at is not null or pairing.expires_at<=clock_timestamp() then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 select * into receiver from public.guest_access where id=pairing.receiver_id and store_id=store_uuid and scope_id=current_session.id for update;
 if receiver.revoked_at is not null or receiver.expires_at<=clock_timestamp()
  or not exists(select 1 from public.guest_browser_contexts where token_hash=receiver.browser_context_hash and expires_at>clock_timestamp()) then return public.p2_fail('GUEST_GRANT_EXPIRED'); end if;
 -- Revoke all other grants, including pre-claim eligibility. PIN cannot undo revocation.
 update public.guest_access set revoked_at=coalesce(revoked_at,clock_timestamp()) where scope_id=current_session.id and id<>receiver.id;
 update public.session_receipt_access set revoked_at=coalesce(revoked_at,clock_timestamp()) where table_session_id=current_session.id and guest_access_id<>receiver.id;
 insert into public.table_session_recovery_audit(store_id,session_id,owner_id,request_id,old_grant_id,new_grant_id,reason,claim_version)
  values(store_uuid,current_session.id,actor_uuid,request_uuid,current_session.claimed_by_guest_access_id,receiver.id,btrim(input->>'reason'),current_session.claim_version+1);
 update public.table_sessions set claimed_by_guest_access_id=receiver.id,claimed_at=clock_timestamp(),claim_version=claim_version+1,claim_recovery_required=false,version=version+1
  where id=current_session.id returning * into current_session;
 update public.table_session_recovery_challenges set consumed_at=clock_timestamp() where challenge_hash=pairing.challenge_hash;
 insert into public.outbox_events(topic,aggregate_id,version,payload) values('table_session.updated',current_session.id,current_session.version,
  jsonb_build_object('aggregateId',current_session.id,'version',current_session.version,'type','table_session.updated'));
 result:=jsonb_build_object('sessionId',current_session.id,'sessionVersion',current_session.version,'revokedOldDevice',true,'transferredAt',current_session.claimed_at);
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
  values(store_uuid,request_uuid,actor_uuid,'session.recover',fingerprint,result);
 return jsonb_build_object('data',result);
end; $$;

revoke all on function public.i01_claim_guard(),public.i01_claim_consistency(),public.i01_ordering_access(jsonb),public.i01_recovery_execute(text,jsonb),public.i01_entry_execute(text,jsonb),public.p2_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.i01_claim_guard(),public.i01_claim_consistency(),public.i01_ordering_access(jsonb),public.i01_recovery_execute(text,jsonb),public.i01_entry_execute(text,jsonb),public.p2_execute(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
