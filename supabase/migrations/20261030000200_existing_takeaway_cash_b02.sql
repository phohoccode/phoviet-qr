-- B02: additive existing-order cash settlement; production rollback is a forward fix.
begin;
set local lock_timeout='3s';
do $preflight$
declare x record;
begin
 for x in select * from (values
 ('public.p4_process(uuid)','709bca9285bb6d46f647e216194162d8'),
 ('public.p4_payment_execute(text,jsonb)','018bad3dcc131341817c74e4ae316eac'),
 ('public.p4_payment_view(public.payment_intents)','ccabafa2ee3af056a9ded9c1220ab750'),
 ('public.p4_paid_guard()','84acc719a6b4c167472ead259a7fc153'),
 ('public.p3_order_summary(public.orders)','086e1fcd8889cd089b89e2c1bdd30ea3'),
 ('public.p3_owner_orders_execute(text,jsonb)','06ee4d0b45da85502cbdbed42da20bb5'),
 ('public.p4_pickup_execute(text,jsonb)','de4d584629d617c6932ca7444caa1692'),
 ('public.p4_pickup_guard()','3ff28207279017a9099d84917612c8ee'),
 ('public.r01_owner_daily_revenue(jsonb)','53a2cde0e86ffa2b2463ecfd019a56e8')
,
 ('public.h01_cash_execute(text,jsonb)','29e21f92253fce0f273dd58e59e45c1e')
 ) t(sig,digest) loop
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=to_regprocedure(x.sig)) is distinct from x.digest then raise exception 'B02 function drift: %',x.sig; end if;
 end loop;
end; $preflight$;
create table public.takeaway_cash_requests (
 order_id uuid primary key, store_id uuid not null, request_id uuid not null,
 requested_at timestamptz not null default clock_timestamp(),
 provider_cleared_at timestamptz, cleared_attempts integer,
 foreign key(store_id,order_id) references public.orders(store_id,id)
);
alter table public.takeaway_cash_requests enable row level security;
revoke all on public.takeaway_cash_requests from public,anon,authenticated,service_role;
grant select,insert,update on public.takeaway_cash_requests to service_role;

create table public.payment_reconciliation_events (
 inbox_id uuid primary key references public.payment_webhook_inbox(id),
 store_id uuid not null, order_id uuid not null,
 reason text not null, recorded_at timestamptz not null default clock_timestamp(),
 foreign key(store_id,order_id) references public.orders(store_id,id)
);
comment on table public.payment_reconciliation_events is 'Immutable bank evidence requiring manual reconciliation; never a second sale or automatic refund.';
alter table public.payment_reconciliation_events enable row level security;
revoke all on public.payment_reconciliation_events from public,anon,authenticated,service_role;
grant select,insert on public.payment_reconciliation_events to service_role;
create trigger b02_reconciliation_immutable before update or delete on public.payment_reconciliation_events
 for each row execute function public.p3_item_guard();

create function public.b02_cash_paid(o public.orders) returns boolean language sql stable set search_path=pg_catalog as $$
 select o.type='takeaway' and o.order_source='guest_qr' and exists(
  select 1 from public.cash_receipts c join public.payment_intents i on i.order_id=c.order_id and i.store_id=c.store_id
  where c.order_id=o.id and c.store_id=o.store_id and c.amount_vnd=o.total_vnd
   and i.amount_vnd=o.total_vnd and i.status='succeeded'
 ) and not exists(select 1 from public.payments p join public.payment_intents i on i.id=p.intent_id where i.order_id=o.id);
$$;

-- Shared atomic paid -> FIFO -> events. Callers hold store -> intent -> order locks.
create function public.b02_admit_paid(i public.payment_intents,st public.stores,accepted timestamptz,actor uuid)
 returns public.orders language plpgsql set search_path=pg_catalog as $$
declare o public.orders;
begin
 update public.orders set status='accepted',accepted_at=accepted,
  service_date=public.p3_service_date(accepted,st.timezone),
  ticket_no=public.p3_next_ticket(st.id,public.p3_service_date(accepted,st.timezone))
 where id=i.order_id and store_id=st.id and status='pending_payment' and ticket_no is null returning * into o;
 if not found then raise check_violation using message='Paid admission requires pending unticketed order'; end if;
 insert into public.order_events(store_id,order_id,event_type,version,actor_id,before_state,after_state)
 select st.id,o.id,topic,o.version,actor,
  case when actor is not null then jsonb_build_object('status','pending_payment','version',o.version-1) end,
  case when actor is not null then jsonb_build_object('status',o.status,'version',o.version,'method','cash') end
 from unnest(array['payment.succeeded','order.accepted']) topic;
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
 select event_id,topic,aggregate,o.version,jsonb_build_object('eventId',event_id,'aggregateId',aggregate,'version',o.version,'type',topic)
 from (values('payment.updated'::text,i.id,gen_random_uuid()),('order.accepted'::text,o.id,gen_random_uuid())) x(topic,aggregate,event_id);
 return o;
end; $$;

create or replace function public.p4_paid_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
declare o public.orders; target uuid; cash_ok boolean; bank_ok boolean;
begin
 if tg_table_name='orders' then target:=new.id;
 elsif tg_table_name in('cash_receipts','payment_intents') then target:=new.order_id;
 else select order_id into target from public.payment_intents where id=new.intent_id; end if;
 select * into o from public.orders where id=target;
 cash_ok:=public.h01_cash_paid(o) or public.b02_cash_paid(o);
 bank_ok:=exists(select 1 from public.payment_intents i join public.payments p on p.intent_id=i.id and p.store_id=i.store_id
  where i.order_id=o.id and i.store_id=o.store_id and i.status='succeeded' and p.amount_vnd=o.total_vnd
   and i.amount_vnd=o.total_vnd and p.provider=i.provider and p.currency=i.currency);
 if exists(select 1 from public.cash_receipts c where c.order_id=o.id) and (not cash_ok or bank_ok) then
  raise check_violation using message='Cash receipt requires one exclusive matching settlement'; end if;
 if o.order_source='owner_assisted' and (not cash_ok or o.ticket_no is null or o.status not in('accepted','preparing','ready','completed')) then
  raise check_violation using message='Historical owner cash invariant'; end if;
 if o.type='takeaway' and o.ticket_no is not null and not(cash_ok or bank_ok) then
  raise check_violation using message='Takeaway requires verified settlement'; end if;
 if public.b02_cash_paid(o) and (o.ticket_no is null or o.status not in('accepted','preparing','ready','completed')) then
  raise check_violation using message='Guest cash requires atomic ticket'; end if;
 return null;
end; $$;

create function public.b02_cash_execute(action text,input jsonb) returns jsonb
language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare o public.orders; i public.payment_intents; st public.stores; op public.operation_requests;
 c public.takeaway_cash_requests; target uuid:=(input->>'orderId')::uuid;
 actor uuid:=(input->>'ownerId')::uuid; sid uuid:=(input->>'storeId')::uuid;
 command uuid:=(input->>'requestId')::uuid; fingerprint text; result jsonb; retry integer;
begin
 if action not in('request','prepare','clear','confirm') or target is null or command is null then return public.p2_fail('VALIDATION_ERROR'); end if;
 if action<>'request' and not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 select * into o from public.orders where id=target and (action='request' or store_id=sid);
 if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
 if action='request' and not exists(
  select 1 from public.takeaway_requests r join public.guest_browser_contexts b on b.token_hash=r.browser_context_hash
  where r.order_id=o.id and r.browser_context_hash=input->>'browserHash' and b.expires_at>clock_timestamp()
   and r.access_expires_at>clock_timestamp() and r.proof_hash=encode(extensions.digest((input->>'grantProof')||':'||o.id::text,'sha256'),'hex')
 ) then return public.p2_fail('ORDER_NOT_FOUND'); end if;
 sid:=o.store_id;
 if action<>'request' then
  perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
  fingerprint:=encode(extensions.digest(jsonb_build_object('orderId',target,'receivedConfirmed',input->'receivedConfirmed')::text,'sha256'),'hex');
  select * into op from public.operation_requests where store_id=sid and request_id=command;
  if found then
   if op.actor_id is distinct from actor then return public.p2_fail('FORBIDDEN'); end if;
   if op.operation<>'b02.confirm_cash' or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
   return jsonb_build_object('data',jsonb_build_object('order',op.result_json));
  end if;
  if input->'receivedConfirmed' is distinct from 'true'::jsonb then return public.p2_fail('VALIDATION_ERROR'); end if;
 end if;
 select * into st from public.stores where id=sid for no key update;
 if action<>'request' and not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 select * into i from public.payment_intents where order_id=target and store_id=sid for update;
 select * into o from public.orders where id=target and store_id=sid for update;
 if o.type<>'takeaway' or o.order_source<>'guest_qr' or o.status<>'pending_payment' or o.ticket_no is not null
  or i.id is null or i.status<>'pending' or i.expires_at<=clock_timestamp() then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 if i.needs_reconciliation or i.last_observed_status in('PAID','UNDERPAID','PROCESSING') or exists(
  select 1 from public.payment_webhook_inbox e where e.provider=i.provider and e.event->>'reference'=i.provider_reference
   and e.state in('received','failed','exception')
 ) then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
 retry:=public.p2_rate('b02:'||sid||':'||case when action='request' then input->>'browserHash' else actor::text end,120);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 insert into public.takeaway_cash_requests(order_id,store_id,request_id) values(target,sid,command) on conflict(order_id) do nothing;
 select * into c from public.takeaway_cash_requests where order_id=target;
 if action='request' then
  -- Versioned order signal lets existing polling/realtime refresh the request.
  if not exists(select 1 from public.order_events where order_id=o.id and event_type='payment.cash_requested') then
   update public.orders set status=status where id=o.id returning * into o;
   perform public.p4_emit(o,'payment.instructions');
   insert into public.order_events(store_id,order_id,event_type,version) values(sid,o.id,'payment.cash_requested',o.version);
  end if;
  return jsonb_build_object('data',public.p3_order_view(o));
 end if;
 if i.create_attempts=0 then
  update public.takeaway_cash_requests set provider_cleared_at=clock_timestamp(),cleared_attempts=0 where order_id=target returning * into c;
 elsif action='clear' then
  -- Server SDK has verified zero received money and terminal cancellation.
  -- Attempt count CAS fences a provider create which started before cash freeze.
  if i.lease_until>clock_timestamp() or (input->>'attempts')::integer is distinct from i.create_attempts then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
  update public.takeaway_cash_requests set provider_cleared_at=clock_timestamp(),cleared_attempts=i.create_attempts where order_id=target returning * into c;
 end if;
 if action in('prepare','clear') then
  return jsonb_build_object('data',jsonb_build_object('reference',i.provider_reference,'amountVnd',i.amount_vnd,
   'paymentLinkId',i.provider_link_id,'attempts',i.create_attempts,'leaseUntil',i.lease_until,'channelHash',i.channel_hash,'accountNumber',i.account_number,
   'providerCleared',c.provider_cleared_at is not null and c.cleared_attempts=i.create_attempts));
 end if;
 if c.provider_cleared_at is null or c.cleared_attempts is distinct from i.create_attempts or i.lease_until>clock_timestamp() then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
 if exists(select 1 from public.payments where intent_id=i.id) or exists(select 1 from public.cash_receipts where order_id=o.id) then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 insert into public.cash_receipts(store_id,order_id,actor_id,amount_vnd) values(sid,o.id,actor,o.total_vnd);
 update public.payment_intents set status='succeeded',needs_reconciliation=false,updated_at=clock_timestamp() where id=i.id returning * into i;
 o:=public.b02_admit_paid(i,st,clock_timestamp(),actor);
 result:=public.p3_order_view(o);
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
 values(sid,command,actor,'b02.confirm_cash',fingerprint,result);
 return jsonb_build_object('data',jsonb_build_object('order',result));
end; $$;

revoke all on function public.b02_cash_paid(public.orders),public.b02_admit_paid(public.payment_intents,public.stores,timestamptz,uuid),public.b02_cash_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.b02_cash_paid(public.orders),public.b02_admit_paid(public.payment_intents,public.stores,timestamptz,uuid),public.b02_cash_execute(text,jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.p4_process(event_uuid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_variable
declare e public.payment_webhook_inbox; i public.payment_intents; locator public.payment_intents; o public.orders; st public.stores;
 ev jsonb; reason text; acceptance timestamptz; outcome text; already public.payments;
begin
 -- Receipt lock -> store admission gate -> intent -> order -> transaction key.
 -- Other writers never take an inbox lock after a store/order lock.
 select * into e from public.payment_webhook_inbox where id=event_uuid for update;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 if e.state in('processed','exception','ignored') then return jsonb_build_object('data',jsonb_build_object('received',true,'outcome','duplicate')); end if;
 begin
  ev:=e.event;
  select * into locator from public.payment_intents where provider=e.provider and provider_reference=ev->>'reference';
  if not found then
   update public.payment_webhook_inbox set state='exception',reason='UNKNOWN_REFERENCE',attempts=attempts+1,processed_at=clock_timestamp() where id=e.id;
   return jsonb_build_object('data',jsonb_build_object('received',true,'outcome','recorded_exception'));
  end if;
  select * into st from public.stores where id=locator.store_id for no key update;
  select * into i from public.payment_intents where id=locator.id for update;
  select * into o from public.orders where id=i.order_id for update;
  perform pg_advisory_xact_lock(hashtextextended('payos:transaction:'||e.transaction_id,0));
  select * into already from public.payments where provider=e.provider and transaction_id=e.transaction_id;
  if found then
   outcome:=case when already.intent_id=i.id and already.amount_vnd=(ev->>'amountVnd')::bigint and ev->>'currency'='VND'
    and ev->>'accountNumber'=i.account_number and e.channel_hash=i.channel_hash and (ev->>'paid')::boolean then 'duplicate' else 'recorded_exception' end;
   update public.payment_webhook_inbox set state=case when outcome='duplicate' then 'processed' else 'exception' end,
    reason=case when outcome='duplicate' then 'TRANSACTION_REPLAY' else 'TRANSACTION_CONFLICT' end,attempts=attempts+1,processed_at=clock_timestamp() where id=e.id;
   return jsonb_build_object('data',jsonb_build_object('received',true,'outcome',outcome));
  end if;
  reason:=case
   when e.channel_hash<>i.channel_hash or ev->>'accountNumber'<>i.account_number then 'MERCHANT_MISMATCH'
   when i.provider_link_id is not null and ev->>'paymentLinkId'<>i.provider_link_id then 'LINK_MISMATCH'
   when not (ev->>'paid')::boolean then 'NON_SUCCESS'
   when ev->>'currency'<>'VND' or (ev->>'amountVnd')::bigint<>i.amount_vnd then 'AMOUNT_CURRENCY_MISMATCH'
   when (ev->>'occurredAt')::timestamptz<i.created_at-interval '5 minutes' or (ev->>'occurredAt')::timestamptz>e.received_at+interval '5 minutes' then 'TRANSACTION_TIME_INVALID'
   when exists(select 1 from public.cash_receipts c where c.order_id=o.id) then 'CASH_BANK_DOUBLE_PAYMENT'
   when i.status<>'pending' or o.status<>'pending_payment' or e.received_at>=i.expires_at or (ev->>'occurredAt')::timestamptz>=i.expires_at then 'LATE_OR_EXTRA_PAYMENT'
   else null end;
  if reason is not null then
   if reason not in('NON_SUCCESS','MERCHANT_MISMATCH','LINK_MISMATCH') then
    insert into public.payment_reconciliation_events(inbox_id,store_id,order_id,reason)
     values(e.id,i.store_id,o.id,reason) on conflict(inbox_id) do nothing;
   end if;
   -- A failure or an invalid merchant cannot downgrade an already paid order.
   if reason not in('NON_SUCCESS','MERCHANT_MISMATCH','LINK_MISMATCH') then
    update public.payment_intents set needs_reconciliation=true, status=case when status='succeeded' then status else 'exception' end,updated_at=clock_timestamp() where id=i.id;
    if o.ticket_no is null then
     update public.orders set status='payment_exception' where id=o.id returning * into o;
     perform public.p4_emit(o,'payment.exception');
    elsif not i.needs_reconciliation then
     -- Preserve the original ticket/status and invalidate clients once on hold.
     update public.orders set status=status where id=o.id returning * into o;
     perform public.p4_emit(o,'payment.review_required');
    end if;
   end if;
   update public.payment_webhook_inbox set state=case when reason='NON_SUCCESS' then 'ignored' else 'exception' end,
    reason=reason,attempts=attempts+1,processed_at=clock_timestamp() where id=e.id;
   return jsonb_build_object('data',jsonb_build_object('received',true,'outcome',case when reason='NON_SUCCESS' then 'ignored' else 'recorded_exception' end));
  end if;
  acceptance:=clock_timestamp();
  insert into public.payments(store_id,intent_id,provider,transaction_id,amount_vnd,currency,inbox_id,paid_at)
   values(i.store_id,i.id,e.provider,e.transaction_id,i.amount_vnd,'VND',e.id,(ev->>'occurredAt')::timestamptz);
  update public.payment_intents set status='succeeded',needs_reconciliation=false,provider_link_id=coalesce(provider_link_id,ev->>'paymentLinkId'),updated_at=acceptance where id=i.id;
  perform public.b02_admit_paid(i,st,acceptance,null);
  update public.payment_webhook_inbox set state='processed',attempts=attempts+1,processed_at=acceptance where id=e.id;
  return jsonb_build_object('data',jsonb_build_object('received',true,'outcome','accepted'));
 exception when others then
  -- Inner subtransaction rolls back ledger/ticket together; outer receipt is durable.
  -- Store no SQLERRM/payload in logs or errors. Retry the same immutable evidence.
  update public.payment_webhook_inbox set state='failed',reason='PROCESSING_FAILED',attempts=attempts+1 where id=e.id;
  return public.p2_fail('INTERNAL_ERROR');
 end;
end; $function$
;

CREATE OR REPLACE FUNCTION public.p4_payment_execute(action text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_variable
declare i public.payment_intents; o public.orders; result jsonb; retry integer; token uuid;
begin
 if action='jobs' then begin perform public.p6_rate_cleanup(); exception when others then null; end;
  return jsonb_build_object('data',jsonb_build_object(
   'events',(select coalesce(jsonb_agg(id),'[]') from (select id from public.payment_webhook_inbox where state in('received','failed') order by received_at,id limit 100) x),
   'intents',(select coalesce(jsonb_agg(id),'[]') from (select id from public.payment_intents where status='pending'
    and store_id=(input->>'configuredStoreId')::uuid and channel_hash=input->>'channelHash'
    order by last_checked_at nulls first,created_at,id limit 10) x)));
 end if;
 select * into i from public.payment_intents where id=(input->>'intentId')::uuid;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 if action in('get','order') then
  -- Authorization and projection share one MVCC statement. A webhook cannot
  -- expose a pre-acceptance order combined with a post-acceptance paid intent.
  select case when action='get' then public.p4_payment_view(pi) else
   case when coalesce((input->>'includePickup')::boolean,false) then
    jsonb_build_object('order',public.p3_order_view(ord),'pickup',null) else public.p3_order_view(ord) end end
  into result from public.payment_intents pi join public.orders ord on ord.id=pi.order_id and ord.store_id=pi.store_id
   join public.takeaway_requests tr on tr.order_id=ord.id and tr.store_id=ord.store_id
   join public.guest_browser_contexts b on b.token_hash=tr.browser_context_hash and b.expires_at>clock_timestamp()
  where pi.id=i.id and tr.browser_context_hash=input->>'browserHash' and tr.access_expires_at>clock_timestamp()
   and tr.proof_hash=encode(extensions.digest((input->>'grantProof')||':'||ord.id::text,'sha256'),'hex');
  if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  retry:=public.p2_rate('payment-read:'||(input->>'browserHash')||':'||i.id,60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  return jsonb_build_object('data',result);
 end if;
 -- All maintenance takes the same store -> intent -> order lock order.
 perform 1 from public.stores where id=i.store_id for no key update;
 select * into i from public.payment_intents where id=i.id for update;
 if action='inspect' then
  if i.channel_hash<>input->>'channelHash' then return public.p2_fail('FORBIDDEN'); end if;
  update public.payment_intents set last_checked_at=clock_timestamp() where id=i.id;
  return jsonb_build_object('data',jsonb_build_object('reference',i.provider_reference,'hasInstructions',i.checkout_url is not null,'pending',i.status='pending'));
 elsif action='expire' then
  if i.status='pending' and i.expires_at<=clock_timestamp() and not exists(
   select 1 from public.payment_webhook_inbox e where e.provider=i.provider and e.event->>'reference'=i.provider_reference
    and e.state in('received','failed') and e.received_at<i.expires_at) then
   update public.payment_intents set status=case when needs_reconciliation then 'exception' else 'expired' end,updated_at=clock_timestamp() where id=i.id;
   update public.orders set status=case when i.needs_reconciliation then 'payment_exception' else 'cancelled' end where id=i.order_id and status='pending_payment' returning * into o;
   if found then perform public.p4_emit(o,case when i.needs_reconciliation then 'payment.exception' else 'payment.expired' end); end if;
  end if;
  return jsonb_build_object('data',jsonb_build_object('ok',true));
 elsif action='prepare' then
  if exists(select 1 from public.takeaway_cash_requests c where c.order_id=i.order_id) or i.status<>'pending' or i.expires_at<=clock_timestamp() or i.checkout_url is not null or i.channel_hash<>input->>'channelHash'
   or i.lease_until>clock_timestamp() then return jsonb_build_object('data',null); end if;
  token:=gen_random_uuid();
  update public.payment_intents set create_lease=token,lease_until=clock_timestamp()+interval '30 seconds',create_attempts=create_attempts+1 where id=i.id returning * into i;
  return jsonb_build_object('data',jsonb_build_object('id',i.id,'orderId',i.order_id,'reference',i.provider_reference,'amountVnd',i.amount_vnd,'expiresAt',i.expires_at,
   'lease',token,'attempt',i.create_attempts,'accountNumber',i.account_number));
 elsif action='attach' then
  if i.create_lease is distinct from (input->>'lease')::uuid or i.channel_hash<>input->>'channelHash' then return public.p2_fail('FORBIDDEN'); end if;
  if i.status='pending' and i.expires_at>clock_timestamp() and i.account_number=input->>'accountNumber' and
   (i.provider_link_id is null or i.provider_link_id=input->>'paymentLinkId') then
   update public.payment_intents set provider_link_id=input->>'paymentLinkId',checkout_url=input->>'checkoutUrl',qr_payload=input->>'qrPayload',updated_at=clock_timestamp(),lease_until=null where id=i.id;
   update public.orders set status=status where id=i.order_id returning * into o;
   perform public.p4_emit(o,'payment.instructions');
  end if;
  return jsonb_build_object('data',jsonb_build_object('ok',true));
 elsif action='observe' then
  if i.channel_hash<>input->>'channelHash' then return public.p2_fail('FORBIDDEN'); end if;
  update public.payment_intents set last_observed_status=input->>'status',needs_reconciliation=needs_reconciliation or input->>'status' in('PAID','UNDERPAID') where id=i.id and status='pending';
  -- Querying the provider is evidence only; it NEVER accepts an order.
  return jsonb_build_object('data',jsonb_build_object('ok',true));
 end if;
 return public.p2_fail('VALIDATION_ERROR');
end; $function$
;

CREATE OR REPLACE FUNCTION public.p4_payment_view(i payment_intents)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select jsonb_build_object('kind','takeaway','intentId',i.id,'amountVnd',i.amount_vnd,'currency','VND','updatedAt',i.updated_at,'expiresAt',i.expires_at,
  'status',case i.status when 'succeeded' then 'paid' else i.status end,'intentStatus',i.status,
  'statusLabel',case i.status when 'pending' then 'Đang xác nhận thanh toán' when 'succeeded' then 'Đã thanh toán' when 'expired' then 'Thanh toán hết hạn' else 'Cần đối soát' end,
  'reconciliationRequired',i.status='exception' or (i.status='succeeded' and i.needs_reconciliation),
  'paymentMethod',case when exists(select 1 from public.cash_receipts c where c.order_id=i.order_id) then 'cash' else 'payos' end,
  'cashPaymentRequested',exists(select 1 from public.takeaway_cash_requests c where c.order_id=i.order_id),
  'canRequestCash',i.status='pending' and i.expires_at>clock_timestamp() and not i.needs_reconciliation)
 || case when i.status='pending' then jsonb_build_object('checkoutUrl',case when exists(select 1 from public.takeaway_cash_requests c where c.order_id=i.order_id) then null else i.checkout_url end,
  'qrPayload',case when exists(select 1 from public.takeaway_cash_requests c where c.order_id=i.order_id) then null else i.qr_payload end) else '{}'::jsonb end;
$function$
;

CREATE OR REPLACE FUNCTION public.p3_order_summary(o orders)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
declare i public.payment_intents;
begin
 if o.type='dine_in' then return public.p4_dine_in_summary(o); end if;

 if public.h01_cash_paid(o) then

  return public.p4_dine_in_summary(o)||jsonb_build_object('table',null,'paymentStatus','paid','paymentReviewRequired',false,

   'orderSource','owner_assisted','paymentMethod','cash',

   'fulfillmentStatus',case when o.status='completed' then 'collected' else public.p4_dine_in_summary(o)->>'fulfillmentStatus' end);

 end if;


 select * into i from public.payment_intents where order_id=o.id;
 return public.p4_dine_in_summary(o)||jsonb_build_object('table',null,'paymentReviewRequired',public.p4_order_payment_held(o),
  'paymentStatus',case i.status when 'succeeded' then 'paid' else i.status end,
  'statusLabel',case o.status when 'pending_payment' then 'Chờ thanh toán' when 'payment_exception' then 'Cần đối soát thanh toán' else public.p4_dine_in_summary(o)->>'statusLabel' end,
  'paymentMethod',case when public.b02_cash_paid(o) then 'cash' else 'payos' end,
  'cashPaymentRequested',exists(select 1 from public.takeaway_cash_requests c where c.order_id=o.id),
  'canRequestCash',o.status='pending_payment' and i.status='pending' and i.expires_at>clock_timestamp() and not i.needs_reconciliation,
  'canConfirmCash',o.status='pending_payment' and i.status='pending' and i.expires_at>clock_timestamp() and not i.needs_reconciliation,
 'fulfillmentStatus',case when o.status in('pending_payment','payment_exception') then 'awaiting_preparation' when o.status='completed' then 'collected' else public.p4_dine_in_summary(o)->>'fulfillmentStatus' end);
end; $function$
;

CREATE OR REPLACE FUNCTION public.p3_owner_orders_execute(action text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_variable
declare
 sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid;
 command uuid; fingerprint text; op public.operation_requests; o public.orders;
 locator public.orders; previous jsonb; result jsonb; event_id uuid; topic text; retry integer;
 q jsonb:=coalesce(input->'query','{}'::jsonb); cursor_key jsonb:=q->'after';
 view_name text:=coalesce(q->>'view','queue'); status_filter text:=q->>'status';
 type_filter text:=q->>'type'; page_size integer:=coalesce((q->>'limit')::integer,50);
 allowed text[];
begin
 if action not in('list','claim','ready','complete') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='list' then
  allowed:=case view_name when 'queue' then array['accepted','preparing','ready']
   when 'exceptions' then array['pending_payment','payment_exception','accepted','preparing','ready','completed'] when 'history' then array['completed','cancelled'] end;
  if allowed is null or page_size not between 1 and 100 or (status_filter is not null and not status_filter=any(allowed))
   or (type_filter is not null and type_filter not in('dine_in','takeaway')) then return public.p2_fail('VALIDATION_ERROR'); end if;
  retry:=public.p2_rate('owner:'||actor||':read',120);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  -- One SQL statement / MVCC snapshot for page, counts and independent detail.
  with candidates as materialized (
   select x.* from public.orders x where x.store_id=sid and x.status=any(allowed)
    and (view_name='history' or (view_name='queue' and not public.p4_order_payment_held(x))
      or (view_name='exceptions' and (x.status in('pending_payment','payment_exception') or public.p4_order_payment_held(x))))
    and (status_filter is null or x.status=status_filter) and (type_filter is null or x.type=type_filter)
    and (cursor_key is null or case when view_name='queue' then
     (x.service_date,x.ticket_no,x.id)>((cursor_key->>'day')::date,(cursor_key->>'ticket')::bigint,(cursor_key->>'id')::uuid)
     else (x.created_at,x.id)<((cursor_key->>'createdAt')::timestamptz,(cursor_key->>'id')::uuid) end)
   order by case when view_name='queue' then x.service_date end,
    case when view_name='queue' then x.ticket_no end,case when view_name='queue' then x.id end,
    case when view_name<>'queue' then x.created_at end desc,case when view_name<>'queue' then x.id end desc
   limit page_size+1
  ), numbered as materialized (
   select c.*,row_number() over(order by case when view_name='queue' then c.service_date end,
    case when view_name='queue' then c.ticket_no end,case when view_name='queue' then c.id end,
    case when view_name<>'queue' then c.created_at end desc,case when view_name<>'queue' then c.id end desc) n from candidates c
  )
  select jsonb_build_object('storeId',sid,
   'orders',coalesce((select jsonb_agg(public.p3_order_summary(x) order by n) from public.orders x join numbered p on x.id=p.id where p.n<=page_size),'[]'::jsonb),
   'detail',(select public.p3_order_view(x) from public.orders x where x.store_id=sid and x.id=(q->>'orderId')::uuid),
   'counts',(select jsonb_build_object('accepted',count(*) filter(where x.status='accepted' and not public.p4_order_payment_held(x)),
    'preparing',count(*) filter(where x.status='preparing' and not public.p4_order_payment_held(x)),'ready',count(*) filter(where x.status='ready' and not public.p4_order_payment_held(x)),
    'paymentException',count(*) filter(where x.status='payment_exception' or public.p4_order_payment_held(x))) from public.orders x where x.store_id=sid),
   'after',case when (select count(*) from numbered)>page_size then
    (select case when view_name='queue' then jsonb_build_object('day',p.service_date,'ticket',p.ticket_no,'id',p.id)
     else jsonb_build_object('createdAt',p.created_at,'id',p.id) end from numbered p where n=page_size) else null end,
   'updatedAt',statement_timestamp()) into result;
  if q ? 'orderId' and result->'detail'='null'::jsonb then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  return jsonb_build_object('data',result);
 end if;
 -- Reject the unimplemented pickup flow BEFORE hashing/persisting proof.
 if action='complete' and input->>'type'='takeaway' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 command:=(input->>'requestId')::uuid;
 if command is null then return public.p2_fail('VALIDATION_ERROR'); end if;
 fingerprint:=encode(extensions.digest(jsonb_build_object('operation',action,'body',input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
 select * into op from public.operation_requests r where r.store_id=sid and r.request_id=command;
 if found then
  if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
  if op.operation<>'owner_order.'||action or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',op.result_json);
 end if;
 retry:=public.p2_rate('owner:'||actor||':write',30);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 -- Same acceptance gate as C01. NO KEY UPDATE permits FK KEY SHARE during
 -- session close, avoiding the store/session cycle caused by FOR UPDATE.
 perform 1 from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='claim' then
  loop
   select * into locator from public.orders x where x.store_id=sid and x.status='accepted' and not public.p4_order_payment_held(x)
    order by x.service_date,x.ticket_no,x.id limit 1;
   if not found then result:='null'::jsonb; exit; end if;
   -- Never invert guest tracking / settlement's session -> order lock order.
   perform 1 from public.table_sessions where id=locator.table_session_id and store_id=sid for share;
   select * into o from public.orders x where x.id=locator.id and x.store_id=sid for update;
   -- An external maintenance transaction may change the head while we wait.
   if not found or o.status<>'accepted' then continue; end if;
   -- Review-held orders are explicitly ineligible. Among eligible orders the
   -- earliest head is locked and never bypassed with SKIP LOCKED.
   if o.type<>'dine_in' and not public.h01_cash_paid(o) and not public.b02_cash_paid(o) and not(o.type='takeaway' and exists(select 1 from public.payment_intents i join public.payments p on p.intent_id=i.id where i.order_id=o.id and i.status='succeeded' and not i.needs_reconciliation and p.amount_vnd=o.total_vnd)) then return public.p2_fail('INTERNAL_ERROR'); end if;
   exit;
  end loop;
 else
  select * into locator from public.orders x where x.id=(input->>'orderId')::uuid and x.store_id=sid;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  perform 1 from public.table_sessions where id=locator.table_session_id and store_id=sid for share;
  select * into o from public.orders x where x.id=locator.id and x.store_id=sid for update;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  if o.type='takeaway' and public.p4_order_payment_held(o) then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
  if o.version<>(input->>'expectedVersion')::bigint or input->>'expectedVersion' is null
   or (action='ready' and o.status<>'preparing')
   or (action='complete' and (o.status<>'ready' or (input->>'type') is distinct from 'dine_in' or o.type<>'dine_in')) then
   return public.p2_fail('INVALID_STATE_TRANSITION');
  end if;
 end if;
 if result is distinct from 'null'::jsonb then
  previous:=jsonb_build_object('status',o.status,'version',o.version);
  topic:=case action when 'claim' then 'order.preparing' when 'ready' then 'order.ready' else 'order.completed' end;
  update public.orders set status=case action when 'claim' then 'preparing' when 'ready' then 'ready' else 'completed' end
   where id=o.id returning * into o;
  result:=public.p3_order_view(o); event_id:=gen_random_uuid();
  insert into public.order_events(id,store_id,order_id,event_type,version,actor_id,before_state,after_state)
   values(event_id,sid,o.id,topic,o.version,actor,previous,jsonb_build_object('status',o.status,'version',o.version));
  insert into public.outbox_events(id,topic,aggregate_id,version,payload)
   values(event_id,topic,o.id,o.version,jsonb_build_object('eventId',event_id,'aggregateId',o.id,'version',o.version,'type',topic));
 end if;
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
  values(sid,command,actor,'owner_order.'||action,fingerprint,result);
 return jsonb_build_object('data',result);
end; $function$
;

CREATE OR REPLACE FUNCTION public.p4_pickup_execute(action text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_column
declare sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid; target uuid:=(input->>'orderId')::uuid;
 request uuid:=(input->>'requestId')::uuid; fingerprint text:=input->>'fingerprint'; quick_pin boolean:=coalesce(input->>'ownerQuickPinVerified'='true',false);
 o public.orders; i public.payment_intents; c public.pickup_credentials; op public.operation_requests;
 result jsonb; failure text; outcome text; retry integer; consumed_at timestamptz; event_uuid uuid; before_state jsonb;
begin
 if action='missing' then
  return jsonb_build_object('data',(select coalesce(jsonb_agg(id),'[]') from (
   select o.id from public.orders o join public.payment_intents i on i.order_id=o.id
    left join public.payments p on p.intent_id=i.id and p.store_id=o.store_id
   where o.type='takeaway' and o.status in('accepted','preparing','ready') and o.accepted_at+interval '24 hours'>clock_timestamp()
    and i.status='succeeded' and not i.needs_reconciliation
    and (p.amount_vnd=o.total_vnd or public.b02_cash_paid(o)) and not exists(select 1 from public.pickup_credentials c where c.order_id=o.id)
   order by o.accepted_at,o.id limit 50) x));
 elsif action='issue_context' then
  select * into o from public.orders where id=target and type='takeaway' and status in('accepted','preparing','ready');
  if not found or exists(select 1 from public.pickup_credentials where order_id=target) or not exists(
   select 1 from public.payment_intents i left join public.payments p on p.intent_id=i.id and p.store_id=o.store_id
   where i.order_id=o.id and i.status='succeeded' and not i.needs_reconciliation and (p.amount_vnd=o.total_vnd or public.b02_cash_paid(o)) and i.amount_vnd=o.total_vnd) then return jsonb_build_object('data',null); end if;
  return jsonb_build_object('data',jsonb_build_object('id',o.id,'storeId',o.store_id));
 elsif action='tracking' then
  -- Single statement: auth, order and delivery come from one MVCC snapshot.
  select jsonb_build_object('order',public.p3_order_view(o),'delivery',case when
   o.status in('accepted','preparing','ready') and i.status='succeeded' and not i.needs_reconciliation and c.order_id is not null and c.verified_at is null and c.expires_at>clock_timestamp()
   then jsonb_build_object('ciphertext',c.code_ciphertext,'encryptionKeyId',c.encryption_key_id,'expiresAt',c.expires_at) else null end)
  into result from public.orders o join public.payment_intents i on i.order_id=o.id
   join public.takeaway_requests r on r.order_id=o.id and r.store_id=o.store_id
   join public.guest_browser_contexts b on b.token_hash=r.browser_context_hash and b.expires_at>clock_timestamp()
   left join public.pickup_credentials c on c.order_id=o.id and c.store_id=o.store_id
  where o.id=target and o.type='takeaway' and r.browser_context_hash=input->>'browserHash' and r.access_expires_at>clock_timestamp()
   and r.proof_hash=encode(extensions.digest((input->>'grantProof')||':'||o.id::text,'sha256'),'hex');
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  retry:=public.p2_rate('payment-read:'||(input->>'browserHash')||':'||(result->'order'->'payment'->>'intentId'),60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  return jsonb_build_object('data',result);
 end if;
 if action not in('issue','complete') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if action='complete' then
  if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
  if request is null or target is null or fingerprint is null or fingerprint !~ '^[a-f0-9]{64}$' or input->>'codeProof' is null or input->>'codeProof' !~ '^[a-f0-9]{64}$' then return public.p2_fail('VALIDATION_ERROR'); end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||request,0));
  select * into op from public.operation_requests where store_id=sid and request_id=request;
  if found then
   if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
   if op.operation<>'owner_order.complete_takeaway' or not public.p4_pickup_equal(op.request_fingerprint,fingerprint) then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
   return op.result_json;
  end if;
  retry:=public.p2_rate('pickup-command:'||actor::text,60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 end if;
 -- Match payment/owner lock order. No provider/crypto/network IO inside locks.
 perform 1 from public.stores where id=sid for no key update;
 if action='complete' and not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 select * into i from public.payment_intents where order_id=target and store_id=sid for update;
 select * into o from public.orders where id=target and store_id=sid for update;
 if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
 select * into c from public.pickup_credentials where order_id=target and store_id=sid for update;
 if action='issue' then
  if c.order_id is not null then return jsonb_build_object('data',jsonb_build_object('issued',false)); end if;
  if o.type<>'takeaway' or o.status not in('accepted','preparing','ready') or i.status is distinct from 'succeeded' or i.needs_reconciliation
   or not (public.b02_cash_paid(o) or exists(select 1 from public.payments p where p.intent_id=i.id and p.store_id=sid and (p.amount_vnd=o.total_vnd or public.b02_cash_paid(o)))) then return public.p2_fail('PICKUP_NOT_ALLOWED'); end if;
  if o.accepted_at+interval '24 hours'<=clock_timestamp() then return public.p2_fail('PICKUP_CREDENTIAL_UNAVAILABLE'); end if;
  insert into public.pickup_credentials(order_id,store_id,code_hash,code_ciphertext,encryption_key_id,hmac_key_id,expires_at)
   values(o.id,sid,input->>'codeHash',input->'ciphertext',input->>'encryptionKeyId',input->>'hmacKeyId',o.accepted_at+interval '24 hours');
  perform public.p4_emit(o,'pickup.issued');
  return jsonb_build_object('data',jsonb_build_object('issued',true));
 end if;
 failure:=case
  when o.type<>'takeaway' then 'PICKUP_NOT_ALLOWED'
  when o.status='completed' then 'ORDER_ALREADY_COMPLETED'
  when o.status<>'ready' or i.status is distinct from 'succeeded' or i.needs_reconciliation or not (public.b02_cash_paid(o) or exists(
   select 1 from public.payments p where p.intent_id=i.id and p.store_id=sid and (p.amount_vnd=o.total_vnd or public.b02_cash_paid(o)))) then 'PICKUP_NOT_ALLOWED'
  when input->>'expectedVersion' is null or o.version<>(input->>'expectedVersion')::bigint then 'INVALID_STATE_TRANSITION'
  when c.order_id is null or c.hmac_key_id is distinct from input->>'hmacKeyId' then 'PICKUP_CREDENTIAL_UNAVAILABLE'
  when c.verified_at is not null or c.expires_at<=clock_timestamp() then 'INVALID_PICKUP_CODE' else null end;
 if failure is null then
  if c.locked_until>clock_timestamp() then
   failure:='RATE_LIMITED';retry:=greatest(1,ceil(extract(epoch from c.locked_until-clock_timestamp()))::integer);
  else
   retry:=public.p2_rate('pickup-owner:'||actor::text,10);
   if retry>0 then failure:='RATE_LIMITED';
   elsif not quick_pin and not public.p4_pickup_equal(c.code_hash,input->>'codeProof') then
    if c.window_started_at+interval '15 minutes'<=clock_timestamp() then c.window_failures:=0;c.window_started_at:=clock_timestamp(); end if;
    c.window_failures:=c.window_failures+1;
    update public.pickup_credentials set failed_attempts=failed_attempts+1,window_failures=c.window_failures,window_started_at=c.window_started_at,
     locked_until=case when c.window_failures>=5 then clock_timestamp()+interval '15 minutes' else null end where order_id=o.id;
    failure:='INVALID_PICKUP_CODE';
   end if;
  end if;
 end if;
 if failure is not null then
  outcome:=case failure when 'INVALID_PICKUP_CODE' then 'invalid' when 'RATE_LIMITED' then 'locked' when 'PICKUP_CREDENTIAL_UNAVAILABLE' then 'unavailable' when 'ORDER_ALREADY_COMPLETED' then 'already_completed' else 'not_allowed' end;
  insert into public.pickup_attempt_log(store_id,order_id,actor_id,request_id,outcome) values(sid,o.id,actor,request,outcome);
  result:=public.p2_fail(failure);
  if failure='RATE_LIMITED' then result:=result||jsonb_build_object('retryAfterSeconds',retry); end if;
 else
  consumed_at:=clock_timestamp(); before_state:=jsonb_build_object('status',o.status,'version',o.version);
  update public.orders set status='completed' where id=o.id returning * into o;
  update public.pickup_credentials set verified_at=consumed_at,verified_by=actor,completed_at=consumed_at where order_id=o.id;
  event_uuid:=gen_random_uuid();
  insert into public.order_events(id,store_id,order_id,event_type,version,actor_id,before_state,after_state)
   values(event_uuid,sid,o.id,'order.completed',o.version,actor,before_state,jsonb_build_object('status',o.status,'version',o.version));
  insert into public.outbox_events(id,topic,aggregate_id,version,payload)
   values(event_uuid,'order.completed',o.id,o.version,jsonb_build_object('eventId',event_uuid,'aggregateId',o.id,'version',o.version,'type','order.completed'));
  result:=jsonb_build_object('data',public.p3_order_view(o));
 end if;
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
  values(sid,request,actor,'owner_order.complete_takeaway',fingerprint,result);
 return result;
end; $function$
;

CREATE OR REPLACE FUNCTION public.p4_pickup_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if tg_op='DELETE' then raise check_violation using message='Pickup evidence cannot be deleted'; end if;
 if tg_op='INSERT' then
  if not exists(select 1 from public.orders o join public.payment_intents i on i.order_id=o.id
   left join public.payments p on p.intent_id=i.id and p.store_id=o.store_id
   where o.id=new.order_id and o.store_id=new.store_id and o.type='takeaway' and o.status in('accepted','preparing','ready')
    and i.status='succeeded' and not i.needs_reconciliation and i.amount_vnd=o.total_vnd and (p.amount_vnd=o.total_vnd or public.b02_cash_paid(o))) then
   raise check_violation using message='Pickup requires verified paid order'; end if;
  return new;
 end if;
 if (to_jsonb(new)-array['failed_attempts','window_failures','window_started_at','locked_until','verified_at','verified_by','completed_at']) is distinct from
    (to_jsonb(old)-array['failed_attempts','window_failures','window_started_at','locked_until','verified_at','verified_by','completed_at']) then
  raise check_violation using message='Immutable pickup credential'; end if;
 if old.verified_at is not null and (new.verified_at,new.verified_by,new.completed_at) is distinct from (old.verified_at,old.verified_by,old.completed_at) then
  raise check_violation using message='Pickup consumption is terminal'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.r01_owner_daily_revenue(input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare
  sid uuid := (input->>'storeId')::uuid;
  actor uuid := (input->>'ownerId')::uuid;
  requested text := nullif(input->>'businessDate','');
  requested_channel text := upper(nullif(input->>'channel',''));
  day date;
  tz text;
  start_at timestamptz;
  end_at timestamptz;
  net_collected bigint;
  gross_sales bigint;
  attributed bigint;
  unallocated bigint;
  paid_orders bigint;
  paid_sessions bigint;
  quantity_sold bigint;
  categories jsonb;
  channels jsonb;
  methods jsonb;
  warnings jsonb := jsonb_build_array(
    'refundSupport=false: no refund ledger exists in the current schema',
    'category attribution joins the current menu category because order_items has no category snapshot',
    'discounts, tax, service fees and tips are not represented by the current payment authorities'
  );
begin
  if sid is null or actor is null
     or not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then
    return jsonb_build_object('error','FORBIDDEN');
  end if;
  if requested_channel is not null and requested_channel not in('DINE_IN','TAKEAWAY') then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end if;
  if requested is not null and requested !~ '^\d{4}-\d{2}-\d{2}$' then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end if;
  select s.timezone into tz from public.stores s where s.id=sid;
  if tz is null then return jsonb_build_object('error','RESOURCE_NOT_FOUND'); end if;
  begin
    day:=coalesce(requested::date,(clock_timestamp() at time zone tz)::date);
  exception when others then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end;
  if requested is not null and to_char(day,'YYYY-MM-DD')<>requested then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end if;
  start_at:=(day::text||' 00:00:00')::timestamp at time zone tz;
  end_at:=((day+1)::text||' 00:00:00')::timestamp at time zone tz;

  drop table if exists pg_temp.r01_tx;
  drop table if exists pg_temp.r01_lines;
  create temporary table r01_tx(
    tx_id uuid primary key, store_id uuid not null, channel text not null,
    payment_method text not null, amount_vnd bigint not null,
    occurred_at timestamptz not null, session_id uuid, order_id uuid
  ) on commit drop;
  create temporary table r01_lines(
    tx_id uuid not null, channel text not null, order_id uuid not null,
    line_id uuid not null, category_id uuid, category_name text,
    quantity bigint not null, line_total_vnd bigint not null
  ) on commit drop;

  insert into pg_temp.r01_tx(tx_id,store_id,channel,payment_method,amount_vnd,occurred_at,session_id,order_id)
  select p.id,o.store_id,'TAKEAWAY',upper(coalesce(i.provider,'PAYMENT')),
         p.amount_vnd,p.paid_at,null,o.id
  from public.payments p
  join public.payment_intents i on i.id=p.intent_id and i.store_id=p.store_id and i.status='succeeded'
  join public.orders o on o.id=i.order_id and o.store_id=i.store_id and o.type='takeaway'
  where p.store_id=sid and p.paid_at>=start_at and p.paid_at<end_at
    and (requested_channel is null or requested_channel='TAKEAWAY')
  on conflict do nothing;

  insert into pg_temp.r01_tx(tx_id,store_id,channel,payment_method,amount_vnd,occurred_at,session_id,order_id)
  select s.id,s.store_id,'DINE_IN',upper(s.payment_method),s.total_vnd,s.settled_at,s.table_session_id,null
  from public.session_settlements s
  where s.store_id=sid and s.status='succeeded' and s.settled_at>=start_at and s.settled_at<end_at
    and (requested_channel is null or requested_channel='DINE_IN')
  on conflict do nothing;


  insert into pg_temp.r01_tx(tx_id,store_id,channel,payment_method,amount_vnd,occurred_at,session_id,order_id)
  select c.id,c.store_id,'TAKEAWAY','CASH',c.amount_vnd,c.received_at,null,c.order_id
  from public.cash_receipts c join public.orders o on o.id=c.order_id and o.store_id=c.store_id
  where c.store_id=sid and c.received_at>=start_at and c.received_at<end_at and (public.h01_cash_paid(o) or public.b02_cash_paid(o))
   and (requested_channel is null or requested_channel='TAKEAWAY');
  insert into pg_temp.r01_lines(tx_id,channel,order_id,line_id,category_id,category_name,quantity,line_total_vnd)
  select t.tx_id,t.channel,o.id,i.id,c.id,c.name,i.qty,i.line_total_vnd
  from pg_temp.r01_tx t
  join public.orders o on o.store_id=t.store_id
    and ((t.channel='TAKEAWAY' and o.id=t.order_id) or (t.channel='DINE_IN' and o.table_session_id=t.session_id))
    and o.type=case when t.channel='TAKEAWAY' then 'takeaway' else 'dine_in' end
    and o.status<>'cancelled'
  join public.order_items i on i.store_id=o.store_id and i.order_id=o.id
  left join public.menu_items mi on mi.store_id=i.store_id and mi.id=i.item_id
  left join public.menu_categories c on c.store_id=mi.store_id and c.id=mi.category_id;

  select coalesce(sum(amount_vnd),0) into net_collected from pg_temp.r01_tx;
  select count(distinct coalesce(l.order_id,t.order_id)) filter(where coalesce(l.order_id,t.order_id) is not null),count(distinct t.session_id) filter(where t.channel='DINE_IN')
    into paid_orders,paid_sessions from pg_temp.r01_tx t left join pg_temp.r01_lines l on l.tx_id=t.tx_id;
  select coalesce(sum(line_total_vnd),0),coalesce(sum(quantity),0) into gross_sales,quantity_sold from pg_temp.r01_lines;
  attributed:=gross_sales;
  unallocated:=net_collected-attributed;
  if unallocated<>0 then warnings:=warnings||jsonb_build_array('unallocated_adjustments_nonzero'); end if;
  if exists(select 1 from pg_temp.r01_lines where category_id is null) then warnings:=warnings||jsonb_build_array('missing_category_attribution'); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'categoryId',category_id,'categoryName',coalesce(category_name,'Chưa phân loại'),
    'quantity',q.quantity,'grossItemSales',q.gross_sales,'attributedNet',q.attributed_net
  ) order by coalesce(category_name,'Chưa phân loại'),category_id),'[]'::jsonb) into categories
  from (select category_id,category_name,sum(quantity)::bigint quantity,sum(line_total_vnd)::bigint gross_sales,sum(line_total_vnd)::bigint attributed_net
        from pg_temp.r01_lines group by category_id,category_name) q;

  select coalesce(jsonb_agg(jsonb_build_object('channel',q.channel,'netCollected',q.net_collected,'paidOrderCount',q.paid_order_count,'grossItemSales',q.gross_item_sales,'quantitySold',q.quantity_sold) order by q.channel),'[]'::jsonb) into channels
  from (select z.channel,sum(z.amount_vnd)::bigint net_collected,sum(z.paid_order_count)::bigint paid_order_count,sum(z.gross_item_sales)::bigint gross_item_sales,sum(z.quantity_sold)::bigint quantity_sold
        from (select t.channel,t.tx_id,t.amount_vnd,count(distinct coalesce(l.order_id,t.order_id)) filter(where coalesce(l.order_id,t.order_id) is not null)::bigint paid_order_count,
                    coalesce(sum(l.line_total_vnd),0)::bigint gross_item_sales,coalesce(sum(l.quantity),0)::bigint quantity_sold
              from pg_temp.r01_tx t left join pg_temp.r01_lines l on l.tx_id=t.tx_id group by t.channel,t.tx_id,t.amount_vnd) z
        group by z.channel) q;
  select coalesce(jsonb_agg(jsonb_build_object('method',q.payment_method,'netCollected',q.net_collected,'paidOrderCount',q.paid_order_count) order by q.payment_method),'[]'::jsonb) into methods
  from (select t.payment_method,sum(t.amount_vnd)::bigint net_collected,
        (select count(distinct coalesce(l.order_id,t2.order_id)) from pg_temp.r01_tx t2 left join pg_temp.r01_lines l on l.tx_id=t2.tx_id where t2.payment_method=t.payment_method)::bigint paid_order_count
        from pg_temp.r01_tx t group by t.payment_method) q;

  return jsonb_build_object('data',jsonb_build_object(
    'businessDate',day,'timezone',tz,'currency','VND','generatedAt',clock_timestamp(),
    'sourceOfTruth','payments.paid_at, cash_receipts.received_at and session_settlements.settled_at',
    'totals',jsonb_build_object('grossItemSales',gross_sales,'netCollected',net_collected,'attributedCategoryNet',attributed,
      'unallocatedAdjustments',unallocated,'paidOrderCount',paid_orders,'paidSessionCount',paid_sessions,'quantitySold',quantity_sold),
    'categories',categories,'channels',channels,'paymentMethods',methods,
    'reconciliation',jsonb_build_object('difference',net_collected-(attributed+unallocated),'warnings',warnings,'refundSupport',false,'unallocatedAdjustments',unallocated)
  ));
end; $function$
;
create or replace function public.h01_cash_execute(action text,input jsonb) returns jsonb
language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid;
 command uuid:=(input->>'requestId')::uuid; fingerprint text;
 st public.stores; op public.operation_requests; o public.orders; result jsonb; retry integer;
begin
 if action not in('lookup','handoff','reconcile') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action in('lookup','handoff') then
  if command is null then return public.p2_fail('VALIDATION_ERROR'); end if;
  -- Same namespace/hierarchy as other owner commands; no order lock before store.
  perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
  select * into op from public.operation_requests where store_id=sid and request_id=command;
  if action='lookup' then
   retry:=public.p2_rate('owner:'||actor||':read',120);
   if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
   if op.actor_id is distinct from actor or op.operation is distinct from 'h01.create' then return jsonb_build_object('data',null); end if;
   return jsonb_build_object('data',op.result_json);
  end if;
  fingerprint:=encode(extensions.digest((input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
  if op.request_id is not null then
   if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
   if op.operation<>'h01.'||action or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
   return jsonb_build_object('data',op.result_json);
  end if;
 end if;
 retry:=public.p2_rate('owner:'||actor||':'||case when action='handoff' then 'write' else 'read' end,case when action='handoff' then 30 else 120 end);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 select * into st from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='reconcile' then
  return jsonb_build_object('data',coalesce((select jsonb_agg(x) from (
   select (c.received_at at time zone st.timezone)::date as "businessDate",c.actor_id as "actorId",sum(c.amount_vnd)::bigint as "amountVnd",count(*) as "receiptCount"
   from public.cash_receipts c where c.store_id=sid and (c.received_at at time zone st.timezone)::date=(input->>'businessDate')::date group by 1,2) x),'[]'::jsonb));
 end if;
 if action='handoff' then
  select * into o from public.orders where store_id=sid and id=(input->>'orderId')::uuid for update;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  if not public.h01_cash_paid(o) or o.status<>'ready' or o.version is distinct from (input->>'expectedVersion')::bigint then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  update public.orders set status='completed' where id=o.id returning * into o;
  perform public.h01_cash_emit(o,actor,'order.completed');
  result:=public.p3_order_view(o);

 end if;
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
 values(sid,command,actor,'h01.'||action,fingerprint,result);
 return jsonb_build_object('data',result);
end; $$;
drop function public.h01_cash_quote(public.stores,jsonb);
notify pgrst,'reload schema';
commit;
