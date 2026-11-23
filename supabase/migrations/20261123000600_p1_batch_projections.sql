begin;
set local lock_timeout = '3s';

-- The store lock is already held by both checkout commands before this read.
create or replace function public.p1_checkout_catalog(sid uuid, lines jsonb, exclude_archived boolean)
returns jsonb language sql stable set search_path = pg_catalog as $$
 with requested as materialized (
  select value as line from jsonb_array_elements(lines) limit 101
 ), item_ids as (
  select distinct (line->>'menuItemId')::uuid as id from requested
 ), variant_ids as (
  select distinct (line->>'variantId')::uuid as id from requested
  where line->>'variantId' is not null
 ), option_ids as (
  select distinct (option_id.value#>>'{}')::uuid as id
  from requested r
  cross join lateral jsonb_array_elements(
   case when jsonb_typeof(r.line->'optionIds')='array'
    then case when jsonb_array_length(r.line->'optionIds')<=50 then r.line->'optionIds' end
   end
  ) option_id
 )
 select jsonb_build_object(
  'items', (select jsonb_object_agg(i.id, jsonb_build_object('id',i.id,'name',i.name,'price_mode',i.price_mode,'price_vnd',i.price_vnd))
   from item_ids ids join public.menu_items i on i.id=ids.id and i.store_id=sid
   join public.menu_categories c on c.store_id=i.store_id and c.id=i.category_id
   where i.active and i.available and c.active
    and (not exclude_archived or (i.archived_at is null and c.archived_at is null))),
  'variants', (select jsonb_object_agg(v.id, jsonb_build_object('id',v.id,'menu_item_id',v.menu_item_id,'name',v.name,'price_vnd',v.price_vnd))
   from variant_ids ids join public.menu_item_variants v on v.id=ids.id and v.store_id=sid and v.is_active),
  'options', (select jsonb_object_agg(o.id, jsonb_build_object('id',o.id,'item_id',o.item_id,'name',o.name,'price_delta_vnd',o.price_delta_vnd))
   from option_ids ids join public.menu_item_options o on o.id=ids.id and o.store_id=sid and o.active)
 );
$$;

CREATE OR REPLACE FUNCTION public.p3_order_execute(action text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_variable
declare
 browser_hash text:=input->>'browserHash'; proof text:=input->>'grantProof'; cmd jsonb:=input->'command'; catalog jsonb;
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
 catalog:=public.p1_checkout_catalog(st.id,cmd->'items',true);
 for line in select value from jsonb_array_elements(cmd->'items') loop
  item:=jsonb_populate_record(null::public.menu_items,catalog->'items'->((line->>'menuItemId')::uuid::text));
  if item.id is null then return public.p2_fail('OUT_OF_STOCK'); end if;
  opts:='[]';
  if item.price_mode='variants' then
   if not (line ? 'variantId') or line->>'variantId' is null then return public.p2_fail('VARIANT_REQUIRED'); end if;
   variant:=jsonb_populate_record(null::public.menu_item_variants,catalog->'variants'->((line->>'variantId')::uuid::text));
   if variant.id is null or variant.menu_item_id<>item.id then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=variant.price_vnd; unit:=base;
  else
   if line ? 'variantId' and line->>'variantId' is not null then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=item.price_vnd; unit:=base;
  end if;
  qty:=(line->>'quantity')::integer;
  if qty not between 1 and 99 or jsonb_array_length(line->'optionIds')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
  for oid in select value from jsonb_array_elements(line->'optionIds') loop
   opt:=jsonb_populate_record(null::public.menu_item_options,catalog->'options'->((oid#>>'{}')::uuid::text));
   if opt.id is null or opt.item_id<>item.id or exists(select 1 from jsonb_array_elements(opts) x where x->>'menu_option_id'=opt.id::text) then return public.p2_fail('VALIDATION_ERROR'); end if;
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
end; $function$;

CREATE OR REPLACE FUNCTION public.p4_checkout(input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_variable
declare browser_hash text:=input->>'browserHash'; proof text:=input->>'grantProof'; cmd jsonb:=input->'command'; catalog jsonb;
 q public.qr_codes; st public.stores; o public.orders; r public.takeaway_requests;
 item public.menu_items; opt public.menu_item_options; variant public.menu_item_variants; line jsonb; oid jsonb; opts jsonb; snapshots jsonb:='[]';
 result jsonb; fingerprint text; retry integer; qty integer; line_ordinal integer:=0;
 unit numeric; base numeric; line_total numeric; total numeric:=0; quantity integer:=0;
begin
 cmd:=public.p3_normalize_command(cmd);
 if browser_hash is null or browser_hash !~ '^[a-f0-9]{64}$' or proof is null or proof !~ '^[a-f0-9]{64}$'
  or not exists(select 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp()) then return public.p2_fail('UNAUTHORIZED'); end if;
 select * into q from public.qr_codes where public_code=cmd->>'qrCode';
 if not found then return public.p2_fail('INVALID_QR'); end if;
 if q.type<>'takeaway' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 if q.store_id is distinct from (input->>'configuredStoreId')::uuid then return public.p2_fail('PAYMENT_PROVIDER_UNAVAILABLE'); end if;
 fingerprint:=encode(extensions.digest((cmd-'clientRequestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended('order:'||q.store_id::text||':'||(cmd->>'clientRequestId'),0));
 select * into r from public.takeaway_requests where store_id=q.store_id and client_request_id=(cmd->>'clientRequestId')::uuid;
 if found then
  if r.browser_context_hash<>browser_hash or r.proof_hash<>encode(extensions.digest(proof||':'||r.order_id::text,'sha256'),'hex') then return public.p2_fail('FORBIDDEN'); end if;
  if r.access_expires_at<=clock_timestamp() then return public.p2_fail('UNAUTHORIZED'); end if;
  if r.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',r.result_json);
 end if;
 if exists(select 1 from public.orders where store_id=q.store_id and client_request_id=(cmd->>'clientRequestId')::uuid) then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
 select * into st from public.stores where id=q.store_id for no key update;
 select * into q from public.qr_codes where id=q.id and active and retired_at is null for share;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 perform 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp() for share;
 if not found then return public.p2_fail('UNAUTHORIZED'); end if;
 retry:=public.p2_rate('takeaway-create:'||browser_hash||':'||st.id,10);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 retry:=public.p2_rate('takeaway-create-store:'||st.id,300);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if not st.accepting_orders then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
 catalog:=public.p1_checkout_catalog(st.id,cmd->'items',false);
 for line in select value from jsonb_array_elements(cmd->'items') loop
  item:=jsonb_populate_record(null::public.menu_items,catalog->'items'->((line->>'menuItemId')::uuid::text));
  if item.id is null then return public.p2_fail('OUT_OF_STOCK'); end if;
  opts:='[]';
  if item.price_mode='variants' then
   if not (line ? 'variantId') or line->>'variantId' is null then return public.p2_fail('VARIANT_REQUIRED'); end if;
   variant:=jsonb_populate_record(null::public.menu_item_variants,catalog->'variants'->((line->>'variantId')::uuid::text));
   if variant.id is null or variant.menu_item_id<>item.id then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=variant.price_vnd; unit:=base;
  else
   if line ? 'variantId' and line->>'variantId' is not null then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=item.price_vnd; unit:=base;
  end if;
  qty:=(line->>'quantity')::integer;
  if qty not between 1 and 99 or jsonb_array_length(line->'optionIds')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
  for oid in select value from jsonb_array_elements(line->'optionIds') loop
   opt:=jsonb_populate_record(null::public.menu_item_options,catalog->'options'->((oid#>>'{}')::uuid::text));
   if opt.id is null or opt.item_id<>item.id or exists(select 1 from jsonb_array_elements(opts) x where x->>'menu_option_id'=opt.id::text) then return public.p2_fail('VALIDATION_ERROR'); end if;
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

 if total<=0 then return public.p2_fail('VALIDATION_ERROR'); end if;
 insert into public.orders(store_id,type,status,client_request_id,total_vnd,item_count,note)
 values(st.id,'takeaway','pending_payment',(cmd->>'clientRequestId')::uuid,total,quantity,cmd->>'note') returning * into o;
 insert into public.order_items(store_id,order_id,ordinal,item_id,variant_id,variant_name_snapshot,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
 select st.id,o.id,(x->>'ordinal')::integer,(x->>'item_id')::uuid,(x->>'variant_id')::uuid,x->>'variant_name',x->>'name',(x->>'base')::bigint,x->'options',(x->>'unit')::bigint,(x->>'qty')::integer,(x->>'total')::bigint,x->>'note'
 from jsonb_array_elements(snapshots) x;

 insert into public.payment_intents(store_id,order_id,amount_vnd,channel_hash,account_number)
 values(st.id,o.id,total,input->>'channelHash',input->>'accountNumber');
 result:=public.p3_order_view(o);
 insert into public.takeaway_requests(store_id,client_request_id,order_id,browser_context_hash,proof_hash,request_fingerprint,result_json)
 values(st.id,o.client_request_id,o.id,browser_hash,encode(extensions.digest(proof||':'||o.id::text,'sha256'),'hex'),fingerprint,result);
 perform public.p4_emit(o,'order.created');
 return jsonb_build_object('data',result);
end; $function$;

-- Shared projection for read paths that already have the session aggregates.
create or replace function public.p1_session_view(s public.table_sessions, order_count bigint, total numeric, paid boolean)
returns jsonb language sql stable set search_path = pg_catalog as $$
 select jsonb_build_object(
  'id',s.id,'status',s.status,'openedAt',s.opened_at,'closedAt',s.closed_at,
  'orderCount',order_count,'totalVnd',total,'paymentStatus',case when paid then 'paid' else 'unpaid' end,
  'version',s.version,'pinState',case when s.status='closed' or s.code_expires_at<=statement_timestamp() then 'expired'
   when s.pin_generation=0 then 'legacy' else 'active' end
 );
$$;

create or replace function public.p1_bill_lines(sid uuid, store uuid)
returns table (order_id uuid, display_lines jsonb, version_lines jsonb, line_total numeric)
language sql stable set search_path = pg_catalog as $$
 select i.order_id,
  jsonb_agg(jsonb_build_object(
   'id',i.id,'menuItemId',i.item_id,'name',i.name_snapshot,'variantId',i.variant_id,'variantName',i.variant_name_snapshot,
   'baseUnitPriceVnd',i.base_unit_price_vnd,
   'options',coalesce((select jsonb_agg(jsonb_build_object('menuOptionId',x->>'menu_option_id','name',x->>'name',
    'priceDeltaVnd',(x->>'price_delta_vnd')::bigint) order by ordinal)
    from jsonb_array_elements(i.options_snapshot) with ordinality as opts(x,ordinal)),'[]'::jsonb),
   'unitPriceVnd',i.unit_price_vnd,'quantity',i.qty,'lineTotalVnd',i.line_total_vnd,'note',i.note
  ) order by i.ordinal),
  jsonb_agg(jsonb_build_object(
   'id',i.id,'name',i.name_snapshot,'variantId',i.variant_id,'variantName',i.variant_name_snapshot,'base',i.base_unit_price_vnd,
   'options',i.options_snapshot,'unit',i.unit_price_vnd,'quantity',i.qty,'total',i.line_total_vnd
  ) order by i.ordinal),
  sum(i.line_total_vnd)
 from public.orders o
 join public.order_items i on i.store_id=o.store_id and i.order_id=o.id
 where o.table_session_id=sid and o.store_id=store and o.type='dine_in'
 group by i.order_id;
$$;

create or replace function public.p5_session_bill(sid uuid)
returns jsonb language plpgsql stable set search_path = pg_catalog as $$
declare
 s public.table_sessions;
 settlement public.session_settlements;
 result jsonb;
 total numeric;
 paid boolean;
begin
 select * into s from public.table_sessions where id=sid;
 if not found then return null; end if;
 select * into settlement from public.session_settlements where table_session_id=s.id and store_id=s.store_id;
 paid:=public.p5_session_paid(s.id);

 with bill as (
  select
   count(*) as order_count,
   count(*) filter (where o.status not in ('completed','cancelled')) as outstanding,
   coalesce(sum(o.total_vnd) filter (where o.status<>'cancelled'),0) as session_total,
   coalesce(sum(l.line_total) filter (where o.status<>'cancelled'),0) as total,
   md5(coalesce(jsonb_agg(jsonb_build_object('id',o.id,'cancelled',o.status='cancelled',
    'totalVnd',o.total_vnd,'lines',l.version_lines) order by o.id),'[]'::jsonb)::text) as version,
   coalesce(jsonb_agg(public.p5_unpaid_order_summary(o)||jsonb_build_object(
    'note',o.note,'lines',coalesce(l.display_lines,'[]'::jsonb),
    'paymentStatus',case when paid then 'paid' else 'unpaid' end,
    'payment',jsonb_build_object('kind','table_session','tableSessionId',o.table_session_id,'intentId',null,'intentStatus',null,
     'status',case when paid then 'paid' else 'unpaid' end,
     'statusLabel',case when paid then 'Đã thanh toán' else 'Chưa thanh toán' end,
     'amountVnd',o.total_vnd,'currency','VND','updatedAt',o.updated_at,'reconciliationRequired',false)
   ) order by o.service_date,o.ticket_no,o.id),'[]'::jsonb) as orders
  from public.orders o
  left join public.p1_bill_lines(s.id,s.store_id) l on l.order_id=o.id
  where o.table_session_id=s.id and o.store_id=s.store_id and o.type='dine_in'
 )
 select b.total, jsonb_build_object(
  'table',(select jsonb_build_object('id',t.id,'label',t.label) from public.dining_tables t where t.id=s.table_id and t.store_id=s.store_id),
  'session',public.p1_session_view(s,b.order_count,b.session_total,paid),
  'orders',b.orders,'totalVnd',b.total,'outstandingOrders',b.outstanding,'billVersion',b.version,
  'canAcceptMoreOrders',s.status='open' and s.code_expires_at>statement_timestamp() and exists(
   select 1 from public.stores st where st.id=s.store_id and st.accepting_orders and st.accept_dine_in),
  'canSettle',s.status='checkout_pending' and settlement.id is null and b.outstanding=0 and exists(
   select 1 from public.session_checkout_snapshots c where c.table_session_id=s.id and c.session_version=s.version
    and c.bill_version=b.version and c.total_vnd=b.total),
  'settledAt',settlement.settled_at,'paymentMethod',settlement.payment_method
 ) into total,result from bill b;
 if total>9007199254740991 then
  raise numeric_value_out_of_range using message='Session bill exceeds safe wire range';
 end if;
 return result;
end; $$;

create or replace function public.p1_managed_table_rows(sid uuid)
returns table (value jsonb)
language sql stable set search_path = pg_catalog as $$
 with tables as materialized (
  select t.* from public.dining_tables t where t.store_id=sid and t.archived_at is null
 ), live as materialized (
  select s as session, s.id, s.table_id from public.table_sessions s
  join tables t on t.id=s.table_id and t.store_id=s.store_id
  where s.status in ('open','checkout_pending')
 ), totals as (
  select o.table_session_id,
   count(*) filter (where o.type='dine_in') as order_count,
   count(*) filter (where o.type='dine_in' and o.status not in ('completed','cancelled')) as outstanding,
   coalesce(sum(o.total_vnd) filter (where o.type='dine_in' and o.status<>'cancelled'),0) as total,
   count(i.id)>0 as has_intent,
   coalesce(bool_or(i.status='pending'),false) as pending,
   coalesce(bool_or(i.status in ('exception','succeeded')),false) as review
  from live s
  join public.orders o on o.table_session_id=s.id and o.store_id=sid
  left join public.payment_intents i on i.order_id=o.id and i.store_id=o.store_id
  group by o.table_session_id
 )
 select jsonb_build_object('id',t.id,'label',t.label,'active',t.active,'updatedAt',t.updated_at,
  'session',case when s.id is not null then public.p1_session_view(s.session,coalesce(a.order_count,0),coalesce(a.total,0),st.id is not null) end,
  'sessionLifecycle',case when s.id is not null then jsonb_build_object(
   'sessionStatus',(s.session).status,'expiresAt',(s.session).code_expires_at,
   'isExpired',(s.session).code_expires_at<=statement_timestamp(),
   'orderCount',coalesce(a.order_count,0),'outstandingOrderCount',coalesce(a.outstanding,0),
   'paymentStatus',case when st.id is not null then 'paid' else 'unpaid' end,
   'hasPaymentIntent',coalesce(a.has_intent,false),'hasSuccessfulSettlement',st.id is not null,
   'canCloseEmpty',(s.session).status='open' and coalesce(a.order_count,0)=0
    and not coalesce(a.has_intent,false) and st.id is null and r.id is null,
   'canClosePaid',(s.session).status='checkout_pending' and st.id is not null,'canOpenNew',false,
   'blockedReason',case
    when st.id is not null then case when (s.session).status='checkout_pending' then 'paid_checkout_pending' else 'state_changed' end
    when a.pending then 'payment_pending'
    when a.review then 'payment_review'
    when a.order_count>0 then 'has_orders'
    when (s.session).code_expires_at<=statement_timestamp() then 'expired'
   end,
   'version',(s.session).version
  ) end,
  'qr',case when q.id is not null then jsonb_build_object(
   'id',q.id,'type',q.type,'publicCode',q.public_code,'path','/q/'||q.public_code,
   'active',q.active,'updatedAt',q.updated_at,'retiredAt',q.retired_at,
   'table',jsonb_build_object('id',t.id,'label',t.label)
  ) end
 )
 from tables t
 left join live s on s.table_id=t.id
 left join totals a on a.table_session_id=s.id
 left join public.session_settlements st on st.table_session_id=s.id and st.status='succeeded'
 left join public.session_receipts r on r.table_session_id=s.id and r.store_id=sid
 left join public.qr_codes q on q.table_id=t.id and q.store_id=t.store_id and q.type='table' and q.active;
$$;

-- Keep table mutation projections, audit, replay and ACLs in the installed RPC.
do $tables$
declare
 src text := replace(pg_get_functiondef('public.p2_table_qr_execute(text,jsonb)'::regprocedure),chr(13),'');
 old_sql constant text := 'with rows as materialized (select public.p2_managed_table_view(x) value from public.dining_tables x where x.store_id=sid and x.archived_at is null)';
begin
 if strpos(src,old_sql)>0 then
  execute replace(src,old_sql,'with rows as materialized (select value from public.p1_managed_table_rows(sid))');
 elsif strpos(src,'public.p1_managed_table_rows(sid)')=0 then
  raise exception 'Unexpected table list definition';
 end if;
end; $tables$;

-- Keep one MVCC snapshot and the existing revision hash and cursor inputs.
CREATE OR REPLACE FUNCTION public.p02_owner_orders_sync(input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
 SET lock_timeout TO '3s'
AS $function$
#variable_conflict use_variable
declare
 sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid;
 q jsonb:=input->'query'; anchor jsonb:=input->'anchor'; delta_key jsonb:=input->'deltaAfter';
 view_name text:=q->>'view'; status_filter text:=q->>'status'; type_filter text:=q->>'type';
 allowed text[]; result jsonb; retry integer;
begin
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 allowed:=case view_name when 'queue' then array['accepted','preparing','ready']
  when 'exceptions' then array['pending_payment','payment_exception','accepted','preparing','ready','completed']
  when 'history' then array['completed','cancelled'] end;
 if allowed is null or anchor is null or (status_filter is not null and not status_filter=any(allowed))
  or (type_filter is not null and type_filter not in('dine_in','takeaway'))
  or jsonb_typeof(input->'known') is distinct from 'array' or jsonb_array_length(input->'known')>10000 then return public.p2_fail('VALIDATION_ERROR'); end if;
 retry:=public.p2_rate('owner:'||actor||':read',120);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 -- All membership, derived payment summaries, exact counts and deltas use one
 -- MVCC statement. No summaries leave PostgreSQL except changed rows (max 50).
 with store_orders as materialized (
  select o as ord, o.id, o.type, o.status, o.service_date, o.ticket_no, o.created_at,
   i.id as intent_id, i.status as intent_status, i.expires_at, i.needs_reconciliation, i.amount_vnd as intent_amount,
   coalesce(i.status='exception' or (i.status='succeeded' and i.needs_reconciliation),false) as held
  from public.orders o
  left join public.payment_intents i on i.store_id=o.store_id and i.order_id=o.id and o.type='takeaway'
  where o.store_id=sid
 ), matching as materialized (
  select x.* from store_orders x where x.status=any(allowed)
   and (view_name='history' or (view_name='queue' and not x.held)
    or (view_name='exceptions' and (x.status in('pending_payment','payment_exception') or x.held)))
   and (status_filter is null or x.status=status_filter) and (type_filter is null or x.type=type_filter)
 ), known as materialized (
  select (entry->>0)::uuid id,entry->>1 revision from jsonb_array_elements(input->'known') entry
 ), window_orders as materialized (
  select x.* from matching x
  where case when view_name='queue' then
   (x.service_date,x.ticket_no,x.id)<=((anchor->>'day')::date,(anchor->>'ticket')::bigint,(anchor->>'id')::uuid)
   else (x.created_at,x.id)>=((anchor->>'createdAt')::timestamptz,(anchor->>'id')::uuid) end
 ), payment_context as materialized (
  select x.id,x.type,x.status,x.service_date,x.ticket_no,x.created_at,x.intent_status,x.held,
   public.p5_unpaid_order_summary(x.ord) as base,
   settlement.id is not null as session_paid,
   (x.ord).order_source='owner_assisted' and receipt.id is not null and x.intent_id is null as owner_cash,
   (x.ord).order_source='guest_qr' and receipt.id is not null and x.intent_status='succeeded'
    and x.intent_amount=(x.ord).total_vnd and bank.id is null as guest_cash,
   cash.order_id is not null as cash_requested,
   x.status='pending_payment' and x.intent_status='pending'
    and x.expires_at>clock_timestamp() and not x.needs_reconciliation as can_use_cash
  from window_orders x
  left join public.session_settlements settlement on x.type='dine_in' and settlement.table_session_id=(x.ord).table_session_id
   and settlement.status='succeeded'
  left join public.cash_receipts receipt on x.type='takeaway' and receipt.store_id=sid and receipt.order_id=x.id
   and receipt.amount_vnd=(x.ord).total_vnd
  left join public.payments bank on bank.intent_id=x.intent_id
  left join public.takeaway_cash_requests cash on x.type='takeaway' and cash.order_id=x.id
 ), window_rows as materialized (
  select x.id,x.service_date,x.ticket_no,x.created_at,x.base||case
   when x.type='dine_in' then case when x.session_paid then '{"paymentStatus":"paid"}'::jsonb else '{}'::jsonb end
   when x.owner_cash then jsonb_build_object('table',null,'paymentStatus','paid','paymentReviewRequired',false,
    'orderSource','owner_assisted','paymentMethod','cash',
    'fulfillmentStatus',case when x.status='completed' then 'collected' else x.base->>'fulfillmentStatus' end)
   else jsonb_build_object('table',null,'paymentReviewRequired',x.held,
    'paymentStatus',case x.intent_status when 'succeeded' then 'paid' else x.intent_status end,
    'statusLabel',case x.status when 'pending_payment' then 'Chờ thanh toán'
     when 'payment_exception' then 'Cần đối soát thanh toán' else x.base->>'statusLabel' end,
    'paymentMethod',case when x.guest_cash then 'cash' else 'payos' end,
    'cashPaymentRequested',x.cash_requested,'canRequestCash',x.can_use_cash,'canConfirmCash',x.can_use_cash,
    'fulfillmentStatus',case when x.status in ('pending_payment','payment_exception') then 'awaiting_preparation'
     when x.status='completed' then 'collected' else x.base->>'fulfillmentStatus' end)
  end as summary from payment_context x
 ), revisions as materialized (
  select w.*,md5(w.summary::text) revision from window_rows w
 ), metadata as materialized (
  select (select count(*) from matching) total,
   jsonb_build_object('accepted',count(*) filter(where x.status='accepted' and not x.held),
    'preparing',count(*) filter(where x.status='preparing' and not x.held),
    'ready',count(*) filter(where x.status='ready' and not x.held),
    'paymentException',count(*) filter(where x.status='payment_exception' or x.held)) as counts
   from store_orders x
 ), revision as materialized (
  select md5(coalesce((select jsonb_agg(jsonb_build_array(id,revision) order by id)::text from revisions),'[]')||total::text||counts::text) value from metadata
 ), changes as materialized (
  select r.* from revisions r left join known k using(id) where r.revision is distinct from k.revision
   and (delta_key is null or case when view_name='queue' then
    (r.service_date,r.ticket_no,r.id)>((delta_key->>'day')::date,(delta_key->>'ticket')::bigint,(delta_key->>'id')::uuid)
    else (r.created_at,r.id)<((delta_key->>'createdAt')::timestamptz,(delta_key->>'id')::uuid) end)
  order by case when view_name='queue' then r.service_date end,case when view_name='queue' then r.ticket_no end,
   case when view_name='queue' then r.id end,case when view_name<>'queue' then r.created_at end desc,case when view_name<>'queue' then r.id end desc
  limit 51
 ), numbered as materialized (
  select c.*,row_number() over(order by case when view_name='queue' then c.service_date end,case when view_name='queue' then c.ticket_no end,
   case when view_name='queue' then c.id end,case when view_name<>'queue' then c.created_at end desc,case when view_name<>'queue' then c.id end desc) n from changes c
 )
 select jsonb_build_object('storeId',sid,'total',m.total,'counts',m.counts,'countAsOf',statement_timestamp(),'updatedAt',statement_timestamp(),
  'snapshotRevision',(select value from revision),
  'needsRevalidation',input ? 'expectedRevision' and input->>'expectedRevision' is distinct from (select value from revision),
  'orders',coalesce((select jsonb_agg(summary order by n) from numbered where n<=50),'[]'::jsonb),
  'rowRevisions',coalesce((select jsonb_object_agg(id,revision) from numbered where n<=50),'{}'::jsonb),
  'removedIds',coalesce((select jsonb_agg(k.id) from known k where not exists(select 1 from revisions r where r.id=k.id)),'[]'::jsonb),
  'detail',(select public.c01_owner_order_view(x) from public.orders x where x.store_id=sid and x.id=(input->>'orderId')::uuid),
  'hasMore',exists(select 1 from matching x where case when view_name='queue' then
    (x.service_date,x.ticket_no,x.id)>((anchor->>'day')::date,(anchor->>'ticket')::bigint,(anchor->>'id')::uuid)
    else (x.created_at,x.id)<((anchor->>'createdAt')::timestamptz,(anchor->>'id')::uuid) end),
  'deltaAfter',case when (select count(*) from numbered)>50 then
   (select case when view_name='queue' then jsonb_build_object('day',service_date,'ticket',ticket_no,'id',id)
    else jsonb_build_object('createdAt',created_at,'id',id) end from numbered where n=50) else null end) into result from metadata m;
 return jsonb_build_object('data',result);
end; $function$;

revoke all on function public.p1_checkout_catalog(uuid,jsonb,boolean),
 public.p1_session_view(public.table_sessions,bigint,numeric,boolean), public.p1_bill_lines(uuid,uuid),
 public.p1_managed_table_rows(uuid) from public,anon,authenticated;
grant execute on function public.p1_checkout_catalog(uuid,jsonb,boolean),
 public.p1_session_view(public.table_sessions,bigint,numeric,boolean), public.p1_bill_lines(uuid,uuid),
 public.p1_managed_table_rows(uuid) to service_role;

commit;
