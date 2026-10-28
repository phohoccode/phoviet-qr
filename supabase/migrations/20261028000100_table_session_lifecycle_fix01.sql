 -- TABLE SESSION LIFECYCLE FIX01
 -- Additive owner-only lifecycle command. Existing paid close/settlement remains unchanged.
 begin;
 
 create table public.table_session_lifecycle_audit_log (
   id uuid primary key default gen_random_uuid(),
   store_id uuid not null references public.stores(id) on delete restrict,
   table_session_id uuid not null,
   table_id uuid not null,
   actor_id uuid not null references auth.users(id) on delete restrict,
   action text not null check (action='close_empty'),
   reason text not null check (reason in ('empty','expired')),
   request_id uuid not null,
   before_status text not null,
   after_status text not null check (after_status='closed'),
   session_version bigint not null check (session_version>0),
   created_at timestamptz not null default clock_timestamp(),
   foreign key (store_id,table_session_id) references public.table_sessions(store_id,id) on delete restrict,
   foreign key (store_id,table_id) references public.dining_tables(store_id,id) on delete restrict,
   unique (store_id,request_id)
 );
 
 alter table public.table_session_lifecycle_audit_log enable row level security;
 revoke all on public.table_session_lifecycle_audit_log from public,anon,authenticated,service_role;
 grant select,insert on public.table_session_lifecycle_audit_log to service_role;
 
 -- Owner list projection. This is informational state only; commands still re-check
 -- every precondition under a row lock and never trust a client boolean.
 create or replace function public.p2_managed_table_view(t public.dining_tables) returns jsonb
 language plpgsql stable set search_path=pg_catalog as $$
 declare
  s public.table_sessions;
  order_count bigint:=0;
  outstanding_count bigint:=0;
  has_payment_intent boolean:=false;
  has_pending_payment boolean:=false;
  has_payment_review boolean:=false;
  has_settlement boolean:=false;
  has_receipt boolean:=false;
  expired boolean:=false;
  blocked text:=null;
 begin
  select * into s from public.table_sessions x
   where x.table_id=t.id and x.store_id=t.store_id and x.status in ('open','checkout_pending')
   order by x.opened_at desc, x.id desc limit 1;
  if s.id is null then
   return jsonb_build_object('id',t.id,'label',t.label,'active',t.active,'updatedAt',t.updated_at,
    'session',null,'sessionLifecycle',null,
    'qr',(select public.p2_managed_qr_view(q) from public.qr_codes q where q.table_id=t.id and q.type='table' and q.active));
  end if;
  select count(*), count(*) filter (where o.status not in ('completed','cancelled')) into order_count,outstanding_count
   from public.orders o where o.store_id=t.store_id and o.table_session_id=s.id and o.type='dine_in';
  select exists(select 1 from public.payment_intents i join public.orders o on o.store_id=i.store_id and o.id=i.order_id
     where o.store_id=t.store_id and o.table_session_id=s.id),
    exists(select 1 from public.payment_intents i join public.orders o on o.store_id=i.store_id and o.id=i.order_id
     where o.store_id=t.store_id and o.table_session_id=s.id and i.status='pending'),
    exists(select 1 from public.payment_intents i join public.orders o on o.store_id=i.store_id and o.id=i.order_id
     where o.store_id=t.store_id and o.table_session_id=s.id and i.status in ('exception','succeeded'))
   into has_payment_intent,has_pending_payment,has_payment_review;
  has_settlement:=public.p5_session_paid(s.id);
  has_receipt:=exists(select 1 from public.session_receipts r where r.store_id=t.store_id and r.table_session_id=s.id);
  expired:=s.status='closed' or s.code_expires_at<=statement_timestamp();
  if has_settlement then blocked:=case when s.status='checkout_pending' then 'paid_checkout_pending' else 'state_changed' end;
  elsif has_pending_payment then blocked:='payment_pending';
  elsif has_payment_review then blocked:='payment_review';
  elsif order_count>0 then blocked:='has_orders';
  elsif expired then blocked:='expired';
  end if;
  return jsonb_build_object('id',t.id,'label',t.label,'active',t.active,'updatedAt',t.updated_at,
   'session',public.p2_session_view(s),
   'sessionLifecycle',jsonb_build_object(
     'sessionStatus',s.status,'expiresAt',s.code_expires_at,'isExpired',expired,
     'orderCount',order_count,'outstandingOrderCount',outstanding_count,
     'paymentStatus',case when has_settlement then 'paid' else 'unpaid' end,
     'hasPaymentIntent',has_payment_intent,'hasSuccessfulSettlement',has_settlement,
     'canCloseEmpty',s.status='open' and order_count=0 and not has_payment_intent and not has_settlement and not has_receipt,
     'canClosePaid',s.status='checkout_pending' and has_settlement,
     'canOpenNew',false,'blockedReason',blocked,'version',s.version),
   'qr',(select public.p2_managed_qr_view(q) from public.qr_codes q where q.table_id=t.id and q.type='table' and q.active));
 end; $$;
 
 create or replace function public.p5_session_lifecycle_execute(action text, input jsonb)
 returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
 declare
  sid uuid:=(input->>'storeId')::uuid;
  actor uuid:=(input->>'ownerId')::uuid;
  target uuid:=(input->>'sessionId')::uuid;
  command uuid:=(input->>'requestId')::uuid;
  expected_version bigint:=(input->>'expectedVersion')::bigint;
  s public.table_sessions;
  t public.dining_tables;
  op public.operation_requests;
  order_count bigint:=0;
  pending_payment boolean:=false;
  payment_review boolean:=false;
  settlement_exists boolean:=false;
  receipt_exists boolean:=false;
  fingerprint text;
  result jsonb;
  event_id uuid;
 begin
  if action<>'close_empty' or sid is null or actor is null or target is null or command is null
     or expected_version is null or input->'confirm' is distinct from 'true'::jsonb
     or input->>'reason' not in ('empty','expired') then
   return public.p2_fail('VALIDATION_ERROR');
  end if;
  if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then
   return public.p2_fail('FORBIDDEN');
  end if;
  fingerprint:=encode(extensions.digest(jsonb_build_object('action',action,'body',input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
  perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
  select * into op from public.operation_requests where store_id=sid and request_id=command;
  if found then
   if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
   if op.operation<>'session.close_empty' or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
   return jsonb_build_object('data',op.result_json);
  end if;
 if public.p2_rate('owner:'||actor||':write',30)>0 then
  return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',60);
  end if;
  perform 1 from public.stores where id=sid for no key update;
  select * into s from public.table_sessions where id=target and store_id=sid for update;
  if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  select * into t from public.dining_tables where id=s.table_id and store_id=sid for share;
  if s.status='closed' then
   return jsonb_build_object('error','SESSION_ALREADY_CLOSED','currentStatus',s.status,'currentVersion',s.version,'tableSessionId',s.id);
  end if;
  if s.version<>expected_version then
   return jsonb_build_object('error','SESSION_STATE_CHANGED','currentStatus',s.status,'currentVersion',s.version,'tableSessionId',s.id);
  end if;
  if s.status<>'open' then return public.p2_fail('SESSION_CHECKOUT_PENDING'); end if;
  if input->>'reason'='expired' and s.code_expires_at>clock_timestamp() then
   return jsonb_build_object('error','VALIDATION_ERROR','field','reason');
  end if;
  perform 1 from public.orders o where o.store_id=sid and o.table_session_id=s.id order by o.id for update;
  select count(*) into order_count from public.orders o where o.store_id=sid and o.table_session_id=s.id;
  select exists(select 1 from public.payment_intents i join public.orders o on o.store_id=i.store_id and o.id=i.order_id
     where o.store_id=sid and o.table_session_id=s.id and i.status='pending'),
    exists(select 1 from public.payment_intents i join public.orders o on o.store_id=i.store_id and o.id=i.order_id
     where o.store_id=sid and o.table_session_id=s.id and i.status in ('exception','succeeded'))
   into pending_payment,payment_review;
  settlement_exists:=public.p5_session_paid(s.id);
  receipt_exists:=exists(select 1 from public.session_receipts r where r.store_id=sid and r.table_session_id=s.id);
  if settlement_exists or receipt_exists then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  if pending_payment then return public.p2_fail('PAYMENT_PENDING'); end if;
  if payment_review then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
  if order_count>0 then return jsonb_build_object('error','SESSION_HAS_ORDERS','count',order_count,'tableSessionId',s.id); end if;
  update public.table_sessions set status='closed' where id=s.id returning * into s;
  insert into public.table_session_lifecycle_audit_log(store_id,table_session_id,table_id,actor_id,action,reason,request_id,before_status,after_status,session_version)
   values(sid,s.id,t.id,actor,'close_empty',input->>'reason',command,'open','closed',s.version);
  event_id:=gen_random_uuid();
  insert into public.outbox_events(id,topic,aggregate_id,version,payload)
   values(event_id,'table_session.closed',s.id,s.version,jsonb_build_object('eventId',event_id,'aggregateId',s.id,'version',s.version,'type','table_session.closed'));
  result:=jsonb_build_object('action','close_empty','table',jsonb_build_object('id',t.id,'label',t.label),
   'session',public.p2_session_view(s),'closedAt',s.closed_at);
  insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
   values(sid,command,actor,'session.close_empty',fingerprint,result);
  return jsonb_build_object('data',result);
 end; $$;
 
 revoke all on function public.p2_managed_table_view(public.dining_tables),public.p5_session_lifecycle_execute(text,jsonb) from public,anon,authenticated;
 grant execute on function public.p2_managed_table_view(public.dining_tables),public.p5_session_lifecycle_execute(text,jsonb) to service_role;
 notify pgrst,'reload schema';
 commit;
