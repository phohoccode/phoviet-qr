-- H01: additive owner-attested cash. Never fabricate payOS intents/inbox/payments.
-- Deploy migration before compatible application. Rollback: disable entry; retain history.
begin;
set local lock_timeout='3s';
do $preflight$
declare e record;
begin
 for e in select * from (values
 ('public.p4_paid_guard()','0db06303b3f2c2c07dbda781a9f72b62'),
 ('public.p3_order_summary(public.orders)','69edfec218d5f488eb22eb415c240b40'),
 ('public.p3_order_view(public.orders)','96976c69946979d8aade85e3cfc94de9'),
 ('public.p3_owner_orders_execute(text,jsonb)','1864f5791ba447d6ba81e7ccd5a97679'),
 ('public.r01_owner_daily_revenue(jsonb)','fbbac962b025d311668c26991f11c9cd')) x(sig,digest) loop
  if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=to_regprocedure(e.sig)) is distinct from e.digest then
   raise exception 'H01 unexpected deployed definition: %',e.sig;
  end if;
 end loop;
end; $preflight$;

alter table public.orders add column order_source text not null default 'guest_qr'
 check(order_source in('guest_qr','owner_assisted'));
alter table public.orders add constraint h01_source_type check(order_source<>'owner_assisted' or type='takeaway');
grant insert(order_source) on public.orders to service_role;
create table public.cash_receipts (
 id uuid primary key default gen_random_uuid(), store_id uuid not null,
 order_id uuid not null unique, actor_id uuid not null references auth.users(id),
 amount_vnd bigint not null check(amount_vnd between 1 and 9007199254740991),
 attestation text not null default 'owner_attested_cash' check(attestation='owner_attested_cash'),
 received_at timestamptz not null default clock_timestamp(),
 foreign key(store_id,order_id) references public.orders(store_id,id) on delete restrict
);
comment on table public.cash_receipts is 'Physical cash attested by authenticated owner; not bank/provider verification. Immutable; no cash refund/void supported.';
create index cash_receipts_reconciliation on public.cash_receipts(store_id,received_at,actor_id);
alter table public.cash_receipts enable row level security;
revoke all on public.cash_receipts from public,anon,authenticated,service_role;
grant select,insert on public.cash_receipts to service_role;
create trigger cash_receipt_immutable before update or delete on public.cash_receipts for each row execute function public.p3_item_guard();

create function public.h01_cash_paid(o public.orders) returns boolean language sql stable set search_path=pg_catalog as $$
 select o.type='takeaway' and o.order_source='owner_assisted' and exists(
  select 1 from public.cash_receipts c where c.store_id=o.store_id and c.order_id=o.id and c.amount_vnd=o.total_vnd
 ) and not exists(select 1 from public.payment_intents i where i.order_id=o.id);
$$;
-- Retain the complete payOS guard for all historical/public orders.
create or replace function public.p4_paid_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
declare o public.orders; target uuid;
begin
 if tg_table_name='orders' then target:=new.id;
 elsif tg_table_name='cash_receipts' then target:=new.order_id;
 elsif tg_table_name='payment_intents' then target:=new.order_id;
 else select order_id into target from public.payment_intents where id=new.intent_id; end if;
 select * into o from public.orders where id=target;
 if o.order_source='owner_assisted' then
  if not public.h01_cash_paid(o) or o.ticket_no is null or o.status not in('accepted','preparing','ready','completed') then
   raise check_violation using message='Owner cash requires immutable receipt, ticket and supported lifecycle';
  end if;
 elsif o.type='takeaway' and o.ticket_no is not null and not exists(
  select 1 from public.payment_intents i join public.payments p on p.intent_id=i.id and p.store_id=i.store_id
  where i.order_id=o.id and i.store_id=o.store_id and i.status='succeeded' and p.amount_vnd=o.total_vnd and i.amount_vnd=o.total_vnd
   and p.provider=i.provider and p.currency=i.currency) then raise check_violation using message='Takeaway requires verified payment';
 end if;
 if tg_table_name='cash_receipts' and not public.h01_cash_paid(o) then raise check_violation using message='Cash receipt scope mismatch'; end if;
 return null;
end; $$;
create constraint trigger cash_paid_guard after insert on public.cash_receipts deferrable initially deferred for each row execute function public.p4_paid_guard();

-- A cash handoff consumes an owner audit event, not a fabricated pickup code.
-- The original guest guard remains byte-for-byte for all other orders.
do $handoff_guard$
declare def text; marker text;
begin
 def:=pg_get_functiondef('public.p4_pickup_completed_guard()'::regprocedure);
 marker:=' if o.type=''takeaway'' and ((o.status=''completed'') is distinct from exists(';
 if strpos(def,marker)=0 then raise exception 'H01 pickup guard drift'; end if;
 execute replace(def,marker,$cash$
 if public.h01_cash_paid(o) then
  if o.status='completed' and not exists(select 1 from public.order_events e
   where e.store_id=o.store_id and e.order_id=o.id and e.event_type='order.completed' and e.version=o.version
    and e.actor_id is not null and e.before_state->>'status'='ready' and e.after_state->>'method'='cash') then
   raise check_violation using message='Cash handoff requires owner audit';
  end if;
  return null;
 end if;
$cash$||marker);
end; $handoff_guard$;

-- Preserve existing function bodies/ACLs and public DTOs; cash takes a new narrow branch.
do $projections$
declare def text; marker text;
begin
 marker:=' if o.type=''dine_in'' then return public.p4_dine_in_summary(o); end if;';
 def:=replace(pg_get_functiondef('public.p3_order_summary(public.orders)'::regprocedure),chr(13),'');
 if strpos(def,marker)=0 then raise exception 'H01 summary marker'; end if;
 execute replace(def,marker,marker||$cash$
 if public.h01_cash_paid(o) then
  return public.p4_dine_in_summary(o)||jsonb_build_object('table',null,'paymentStatus','paid','paymentReviewRequired',false,
   'orderSource','owner_assisted','paymentMethod','cash',
   'fulfillmentStatus',case when o.status='completed' then 'collected' else public.p4_dine_in_summary(o)->>'fulfillmentStatus' end);
 end if;
$cash$);
 marker:=' if o.type=''dine_in'' then return public.p4_dine_in_view(o); end if;';
 def:=replace(pg_get_functiondef('public.p3_order_view(public.orders)'::regprocedure),chr(13),'');
 if strpos(def,marker)=0 then raise exception 'H01 detail marker'; end if;
 execute replace(def,marker,marker||$cash$
 if public.h01_cash_paid(o) then
  return public.p5_unpaid_order_view(o)||public.p3_order_summary(o)||jsonb_build_object('payment',(
   select jsonb_build_object('kind','owner_cash','method','cash','attestation',c.attestation,'receiptId',c.id,
    'intentId',null,'intentStatus',null,'status','paid','statusLabel','Đã thanh toán','amountVnd',c.amount_vnd,
    'currency','VND','updatedAt',c.received_at,'reconciliationRequired',false) from public.cash_receipts c where c.order_id=o.id));
 end if;
$cash$);
 -- Change eligibility only; claim's oldest-head selection/locks remain identical.
 def:=pg_get_functiondef('public.p3_owner_orders_execute(text,jsonb)'::regprocedure);
 marker:='if o.type<>''dine_in'' and not(o.type=''takeaway'' and exists';
 if strpos(def,marker)=0 then raise exception 'H01 FIFO marker'; end if;
 execute replace(def,marker,'if o.type<>''dine_in'' and not public.h01_cash_paid(o) and not(o.type=''takeaway'' and exists');
end; $projections$;

-- Authoritative catalog quote; called under the same store gate as menu/settings.
create function public.h01_cash_quote(st public.stores,cmd jsonb) returns jsonb
language plpgsql set search_path=pg_catalog as $$
declare item public.menu_items; opt public.menu_item_options; variant public.menu_item_variants;
 line jsonb; oid jsonb; opts jsonb; snapshots jsonb:='[]'; qty integer; line_ordinal integer:=0;
 unit numeric; base numeric; line_total numeric; total numeric:=0; quantity integer:=0;
begin
 if jsonb_typeof(cmd->'items') is distinct from 'array' or jsonb_array_length(cmd->'items') not between 1 and 100 then return public.p2_fail('VALIDATION_ERROR'); end if;
 for line in select value from jsonb_array_elements(cmd->'items') loop
  select i.* into item from public.menu_items i join public.menu_categories c on c.store_id=i.store_id and c.id=i.category_id
   where i.id=(line->>'menuItemId')::uuid and i.store_id=st.id and i.active and i.available and c.active;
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


 if total<=0 then return public.p2_fail('VALIDATION_ERROR'); end if;

 return jsonb_build_object('data',jsonb_build_object('totalVnd',total,'itemCount',quantity,'snapshots',snapshots,'menuRevision',st.menu_revision));
end; $$;

create function public.h01_cash_emit(o public.orders,actor uuid,topic text) returns void
language plpgsql set search_path=pg_catalog as $$
declare event_uuid uuid:=gen_random_uuid();
begin
 insert into public.order_events(id,store_id,order_id,event_type,version,actor_id,before_state,after_state)
 values(event_uuid,o.store_id,o.id,topic,o.version,actor,
  case when topic='order.completed' then jsonb_build_object('status','ready','version',o.version-1) else '{}'::jsonb end,
  jsonb_build_object('status',o.status,'version',o.version,'method','cash','amountVnd',o.total_vnd));
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
 values(event_uuid,topic,o.id,o.version,jsonb_build_object('eventId',event_uuid,'aggregateId',o.id,'version',o.version,'type',topic));
end; $$;

create function public.h01_cash_execute(action text,input jsonb) returns jsonb
language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid;
 cmd jsonb:=input->'command'; command uuid:=(input->>'requestId')::uuid; fingerprint text;
 st public.stores; op public.operation_requests; o public.orders; quote jsonb; result jsonb;
 total bigint; quantity integer; snapshots jsonb; accepted timestamptz; day date; ticket bigint; retry integer;
begin
 if action not in('menu','quote','create','lookup','handoff','reconcile') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action in('create','lookup','handoff') then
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
 retry:=public.p2_rate('owner:'||actor||':'||case when action in('create','handoff') then 'write' else 'read' end,case when action in('create','handoff') then 30 else 120 end);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 select * into st from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members where store_id=sid and auth_user_id=actor and role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='menu' then
  return jsonb_build_object('data',jsonb_build_object('store',jsonb_build_object('id',st.id,'name',st.name,'acceptingOrders',st.accepting_orders and st.accept_takeaway),
   'menu',public.menu_snapshot(sid,false,false),'timezone',st.timezone));
 end if;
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
 else
  if not(st.accepting_orders and st.accept_takeaway) then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
  quote:=public.h01_cash_quote(st,cmd);
  if quote ? 'error' then return quote; end if;
  if action='quote' then return jsonb_build_object('data',(quote->'data')-'snapshots'); end if;
  if input->'receivedConfirmed' is distinct from 'true'::jsonb then return public.p2_fail('VALIDATION_ERROR'); end if;
  total:=(quote->'data'->>'totalVnd')::bigint; quantity:=(quote->'data'->>'itemCount')::integer; snapshots:=quote->'data'->'snapshots';
  if cmd->>'menuRevision' is distinct from st.menu_revision::text or total is distinct from (input->>'expectedTotalVnd')::bigint then
   return jsonb_build_object('error','PRICE_CHANGED','currentTotalVnd',total,'menuRevision',st.menu_revision);
  end if;
  if exists(select 1 from public.orders where store_id=sid and client_request_id=command) then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  retry:=public.p2_rate('takeaway-create-store:'||sid,300);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  accepted:=clock_timestamp(); day:=public.p3_service_date(accepted,st.timezone); ticket:=public.p3_next_ticket(sid,day);
  insert into public.orders(store_id,type,order_source,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note)
   values(sid,'takeaway','owner_assisted','accepted',command,ticket,day,accepted,total,quantity,cmd->>'note') returning * into o;
 insert into public.order_items(store_id,order_id,ordinal,item_id,variant_id,variant_name_snapshot,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
 select st.id,o.id,(x->>'ordinal')::integer,(x->>'item_id')::uuid,(x->>'variant_id')::uuid,x->>'variant_name',x->>'name',(x->>'base')::bigint,x->'options',(x->>'unit')::bigint,(x->>'qty')::integer,(x->>'total')::bigint,x->>'note'
 from jsonb_array_elements(snapshots) x;


  insert into public.cash_receipts(store_id,order_id,actor_id,amount_vnd,received_at) values(sid,o.id,actor,total,accepted);
  perform public.h01_cash_emit(o,actor,'order.accepted');
  result:=public.p3_order_view(o);
 end if;
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
 values(sid,command,actor,'h01.'||action,fingerprint,result);
 return jsonb_build_object('data',result);
end; $$;

-- Existing report sources, timezone, category/refund semantics remain; one new source.
do $revenue$
declare def text; marker text; old_methods text; new_methods text;
begin
 def:=pg_get_functiondef('public.r01_owner_daily_revenue(jsonb)'::regprocedure);
 marker:='  insert into pg_temp.r01_lines(tx_id,channel,order_id,line_id,category_id,category_name,quantity,line_total_vnd)';
 if strpos(def,marker)=0 then raise exception 'H01 revenue marker'; end if;
 def:=replace(def,marker,$cash$
  insert into pg_temp.r01_tx(tx_id,store_id,channel,payment_method,amount_vnd,occurred_at,session_id,order_id)
  select c.id,c.store_id,'TAKEAWAY','CASH',c.amount_vnd,c.received_at,null,c.order_id
  from public.cash_receipts c join public.orders o on o.id=c.order_id and o.store_id=c.store_id
  where c.store_id=sid and c.received_at>=start_at and c.received_at<end_at and public.h01_cash_paid(o)
   and (requested_channel is null or requested_channel='TAKEAWAY');
$cash$||marker);
 -- Existing method aggregation multiplied receipts by their line count.
 -- Aggregate each tx once, then sum methods; paid-order count stays distinct.
 old_methods:=$old$from (select t.payment_method,sum(t.amount_vnd)::bigint net_collected,count(distinct coalesce(l.order_id,t.order_id)) filter(where coalesce(l.order_id,t.order_id) is not null)::bigint paid_order_count
        from pg_temp.r01_tx t left join pg_temp.r01_lines l on l.tx_id=t.tx_id group by t.payment_method) q;$old$;
 new_methods:=$new$from (select t.payment_method,sum(t.amount_vnd)::bigint net_collected,
        (select count(distinct coalesce(l.order_id,t2.order_id)) from pg_temp.r01_tx t2 left join pg_temp.r01_lines l on l.tx_id=t2.tx_id where t2.payment_method=t.payment_method)::bigint paid_order_count
        from pg_temp.r01_tx t group by t.payment_method) q;$new$;
 old_methods:=replace(old_methods,chr(13),''); new_methods:=replace(new_methods,chr(13),'');
 if strpos(replace(def,chr(13),''),old_methods)=0 then raise exception 'H01 revenue method drift'; end if;
 def:=replace(replace(def,chr(13),''),old_methods,new_methods);
 execute replace(def,'payments.paid_at and session_settlements.settled_at','payments.paid_at, cash_receipts.received_at and session_settlements.settled_at');
end; $revenue$;
revoke all on function public.h01_cash_paid(public.orders),public.h01_cash_emit(public.orders,uuid,text),public.h01_cash_quote(public.stores,jsonb),public.h01_cash_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.h01_cash_paid(public.orders),public.h01_cash_emit(public.orders,uuid,text),public.h01_cash_quote(public.stores,jsonb),public.h01_cash_execute(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;

