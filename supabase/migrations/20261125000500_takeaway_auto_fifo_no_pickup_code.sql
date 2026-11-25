-- Optimizes takeaway order workflow:
-- 1. Paid takeaway orders (both cash confirmed by owner and PayOS webhook) enter FIFO cooking queue ('preparing') immediately, matching dine-in auto-FIFO admission.
-- 2. Complete takeaway orders directly when 'ready' via p3_owner_orders_execute without 6-digit pickup code verification, while remaining compatible with historical pickup_credentials rows.

create or replace function public.p3_order_guard() returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
 if tg_op='DELETE' then raise check_violation using message='Order history cannot be deleted'; end if;
 if tg_op='INSERT' then
  if new.type='dine_in' and not exists(select 1 from public.table_sessions s where s.id=new.table_session_id and s.store_id=new.store_id and s.table_id=new.table_id) then
   raise check_violation using message='Order session/table mismatch';
  end if;
  return new;
 end if;
 if (to_jsonb(new)-'status'-'version'-'updated_at'-'ticket_no'-'service_date'-'accepted_at') is distinct from
    (to_jsonb(old)-'status'-'version'-'updated_at'-'ticket_no'-'service_date'-'accepted_at') then
  raise check_violation using message='Immutable order acceptance snapshot';
 end if;
 if (new.ticket_no,new.service_date,new.accepted_at) is distinct from (old.ticket_no,old.service_date,old.accepted_at) and
  not(old.type='takeaway' and old.status='pending_payment' and new.status in('accepted','preparing') and old.ticket_no is null
   and new.ticket_no is not null and new.service_date is not null and new.accepted_at is not null) then
  raise check_violation using message='Ticket may only be assigned once on verified payment';
 end if;
 new.version:=old.version+1;
 new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
 return new;
end; $$;

create or replace function public.b02_admit_paid(i public.payment_intents,st public.stores,accepted timestamptz,actor uuid)
 returns public.orders language plpgsql set search_path=pg_catalog as $$
declare o public.orders;
begin
 update public.orders set status='preparing',accepted_at=accepted,
  service_date=public.p3_service_date(accepted,st.timezone),
  ticket_no=public.p3_next_ticket(st.id,public.p3_service_date(accepted,st.timezone))
 where id=i.order_id and store_id=st.id and status='pending_payment' and ticket_no is null returning * into o;
 if not found then raise check_violation using message='Paid admission requires pending unticketed order'; end if;
 insert into public.order_events(store_id,order_id,event_type,version,actor_id,before_state,after_state)
 select st.id,o.id,topic,o.version,actor,
  case when actor is not null then jsonb_build_object('status','pending_payment','version',o.version-1) end,
  case when actor is not null then jsonb_build_object('status',o.status,'version',o.version,'method','cash') end
 from unnest(array['payment.succeeded','order.accepted','order.preparing']) topic;
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
 select event_id,topic,aggregate,o.version,jsonb_build_object('eventId',event_id,'aggregateId',aggregate,'version',o.version,'type',topic)
 from (values
  ('payment.updated'::text,i.id,gen_random_uuid()),
  ('order.accepted'::text,o.id,gen_random_uuid()),
  ('order.preparing'::text,o.id,gen_random_uuid())
 ) x(topic,aggregate,event_id);
 return o;
end; $$;

create or replace function public.p3_owner_orders_execute(action text, input jsonb)
returns jsonb
language plpgsql
set search_path to 'pg_catalog'
set lock_timeout to '3s'
as $function$
#variable_conflict use_variable
declare
 sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid;
 command uuid; fingerprint text; op public.operation_requests; o public.orders;
 locator public.orders; previous jsonb; result jsonb; event_id uuid; topic text; retry integer;
 q jsonb:=coalesce(input->'query','{}'::jsonb); cursor_key jsonb:=q->'after';
 view_name text:=coalesce(q->>'view','queue'); status_filter text:=q->>'status';
 type_filter text:=q->>'type'; page_size integer:=coalesce((q->>'limit')::integer,50);
 allowed text[]; target_station text; matched_count integer:=0; has_unserved boolean:=false;
 total_count bigint:=0;
begin
 if action not in('list','claim','ready','complete','serve_items') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='list' then
  allowed:=case view_name when 'queue' then array['accepted','preparing','ready']
   when 'exceptions' then array['pending_payment','payment_exception','accepted','preparing','ready','completed']
   when 'history' then array['completed','cancelled'] end;
  if allowed is null or page_size not between 1 and 50 or (status_filter is not null and not status_filter=any(allowed))
   or (type_filter is not null and type_filter not in('dine_in','takeaway')) then return public.p2_fail('VALIDATION_ERROR'); end if;
  retry:=public.p2_rate('owner:'||actor||':read',600);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;

  if view_name='history' then
   select count(*) into total_count
   from public.orders x
   where x.store_id=sid and x.status in ('completed','cancelled')
    and (status_filter is null or x.status=status_filter)
    and (type_filter is null or x.type=type_filter);

   with candidates as materialized (
    select x.*
    from public.orders x
    where x.store_id=sid and x.status in ('completed','cancelled')
     and (status_filter is null or x.status=status_filter)
     and (type_filter is null or x.type=type_filter)
     and (cursor_key is null or (x.created_at,x.id)<((cursor_key->>'createdAt')::timestamptz,(cursor_key->>'id')::uuid))
    order by x.created_at desc, x.id desc
    limit page_size+1
   ), numbered as materialized (
    select c.*, row_number() over(order by c.created_at desc, c.id desc) n from candidates c
   ), projected as materialized (
    select p.n, x.id, (public.p3_order_summary(x)||public.owner_order_inline_extras(x)) summary
    from public.orders x join numbered p on x.id=p.id where p.n<=page_size
   )
   select jsonb_build_object(
    'storeId',sid,
    'total',total_count,
    'countAsOf',statement_timestamp(),
    'orders',coalesce((select jsonb_agg(summary order by n) from projected),'[]'::jsonb),
    'rowRevisions',coalesce((select jsonb_object_agg(id,md5(summary::text)) from projected),'{}'::jsonb),
    'endAfter',(select jsonb_build_object('createdAt',p.created_at,'id',p.id) from numbered p where n<=page_size order by n desc limit 1),
    'detail',(select public.c01_owner_order_view(x) from public.orders x where x.store_id=sid and x.id=(q->>'orderId')::uuid),
    'counts',public.p1_owner_order_counts(sid),
    'after',case when (select count(*) from numbered)>page_size then
     (select jsonb_build_object('createdAt',p.created_at,'id',p.id) from numbered p where n=page_size) else null end,
    'updatedAt',statement_timestamp()
   ) into result;
  else
   with matching as materialized (
    select x.*
    from public.orders x
    left join public.payment_intents i on x.type='takeaway' and i.store_id=x.store_id and i.order_id=x.id
    where x.store_id=sid
     and x.status in ('accepted','preparing','ready','pending_payment','payment_exception')
     and x.status=any(allowed)
     and (status_filter is null or x.status=status_filter)
     and (type_filter is null or x.type=type_filter)
     and (
      (view_name='queue' and not coalesce(i.status='exception' or (i.status='succeeded' and i.needs_reconciliation),false))
      or (view_name='exceptions' and (x.status in ('pending_payment','payment_exception') or coalesce(i.status='exception' or (i.status='succeeded' and i.needs_reconciliation),false)))
     )
    union all
    select x.*
    from public.payment_intents i
    join public.orders x on x.store_id=i.store_id and x.id=i.order_id
    where view_name='exceptions'
     and i.store_id=sid
     and (i.status='exception' or (i.status='succeeded' and i.needs_reconciliation))
     and x.status='completed'
     and (status_filter is null or x.status=status_filter)
     and (type_filter is null or x.type=type_filter)
   ), candidates as materialized (
    select x.* from matching x
    where (cursor_key is null or case when view_name='queue' then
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
   ), projected as materialized (
    select p.n,x.id,(public.p3_order_summary(x)||public.owner_order_inline_extras(x)) summary
    from public.orders x join numbered p on x.id=p.id where p.n<=page_size
   )
   select jsonb_build_object('storeId',sid,
    'total',(select count(*) from matching),
    'countAsOf',statement_timestamp(),
    'orders',coalesce((select jsonb_agg(summary order by n) from projected),'[]'::jsonb),
    'rowRevisions',coalesce((select jsonb_object_agg(id,md5(summary::text)) from projected),'{}'::jsonb),
    'endAfter',(select case when view_name='queue' then jsonb_build_object('day',p.service_date,'ticket',p.ticket_no,'id',p.id)
      else jsonb_build_object('createdAt',p.created_at,'id',p.id) end from numbered p where n<=page_size order by n desc limit 1),
    'detail',(select public.c01_owner_order_view(x) from public.orders x where x.store_id=sid and x.id=(q->>'orderId')::uuid),
    'counts',public.p1_owner_order_counts(sid),
    'after',case when (select count(*) from numbered)>page_size then
     (select case when view_name='queue' then jsonb_build_object('day',p.service_date,'ticket',p.ticket_no,'id',p.id)
      else jsonb_build_object('createdAt',p.created_at,'id',p.id) end from numbered p where n=page_size) else null end,
    'updatedAt',statement_timestamp()) into result;
  end if;

  if q ? 'orderId' and result->'detail'='null'::jsonb then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  return jsonb_build_object('data',result);
 end if;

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
 retry:=public.p2_rate('owner:'||actor||':write',240);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 perform 1 from public.stores where id=sid for key share;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;

 if action='claim' then
  loop
   select * into locator from public.orders x where x.store_id=sid and x.status='accepted' and not public.p4_order_payment_held(x)
    order by x.service_date,x.ticket_no,x.id limit 1;
   if not found then result:='null'::jsonb; exit; end if;
   perform 1 from public.table_sessions where id=locator.table_session_id and store_id=sid for share;
   select * into o from public.orders x where x.id=locator.id and x.store_id=sid for update;
   if not found or o.status<>'accepted' then continue; end if;
   if o.type<>'dine_in' and not public.h01_cash_paid(o) and not public.b02_cash_paid(o) and not(o.type='takeaway' and exists(select 1 from public.payment_intents i join public.payments p on p.intent_id=i.id where i.order_id=o.id and i.status='succeeded' and not i.needs_reconciliation and p.amount_vnd=o.total_vnd)) then return public.p2_fail('INTERNAL_ERROR'); end if;
   exit;
  end loop;
 elsif action='serve_items' then
  target_station:=input->>'station';
  if (target_station is null or target_station not in('food','drink'))
   and (jsonb_typeof(input->'itemIds') is distinct from 'array' or jsonb_array_length(input->'itemIds') not between 1 and 100) then
   return public.p2_fail('VALIDATION_ERROR');
  end if;
  select * into locator from public.orders x where x.id=(input->>'orderId')::uuid and x.store_id=sid;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  perform 1 from public.table_sessions where id=locator.table_session_id and store_id=sid for share;
  select * into o from public.orders x where x.id=locator.id and x.store_id=sid for update;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  if o.type<>'dine_in' or o.status not in('accepted','preparing','ready')
   or input->>'expectedVersion' is null or o.version<>(input->>'expectedVersion')::bigint then
   return public.p2_fail('INVALID_STATE_TRANSITION');
  end if;

  with target_items as (
   select i.id
   from public.order_items i
   left join public.menu_items mi on mi.id=i.item_id and mi.store_id=i.store_id
   left join public.menu_categories mc on mc.id=mi.category_id and mc.store_id=mi.store_id
   where i.order_id=o.id and i.store_id=sid
    and (
     (jsonb_typeof(input->'itemIds')='array' and i.id in (select (v#>>'{}')::uuid from jsonb_array_elements(input->'itemIds') v))
     or (target_station in ('food','drink') and public.kds_resolve_station(mc.station, mc.name, i.name_snapshot)=target_station)
    )
  ), ins as (
   insert into public.order_item_fulfillments(order_item_id,store_id,order_id,served_by)
   select id,sid,o.id,actor from target_items
   on conflict(order_item_id) do nothing
   returning order_item_id
  )
  select count(*) into matched_count from target_items;

  if matched_count=0 then return public.p2_fail('VALIDATION_ERROR'); end if;

  select exists(
   select 1 from public.order_items i
   where i.order_id=o.id and i.store_id=sid
    and not exists(select 1 from public.order_item_fulfillments f where f.order_item_id=i.id and f.store_id=sid)
  ) into has_unserved;

  previous:=jsonb_build_object('status',o.status,'version',o.version);
  if has_unserved then
   topic:='order.items_served';
   update public.orders set status=case when status='accepted' then 'preparing' else status end where id=o.id returning * into o;
  else
   topic:='order.completed';
   update public.orders set status='completed' where id=o.id returning * into o;
  end if;
  result:=public.p3_order_view(o); event_id:=gen_random_uuid();
  insert into public.order_events(id,store_id,order_id,event_type,version,actor_id,before_state,after_state)
   values(event_id,sid,o.id,topic,o.version,actor,previous,jsonb_build_object('status',o.status,'version',o.version,'station',target_station));
  insert into public.outbox_events(id,topic,aggregate_id,version,payload)
   values(event_id,topic,o.id,o.version,jsonb_build_object('eventId',event_id,'aggregateId',o.id,'version',o.version,'type',topic));
  insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
   values(sid,command,actor,'owner_order.'||action,fingerprint,result);
  return jsonb_build_object('data',result);
 else
  select * into locator from public.orders x where x.id=(input->>'orderId')::uuid and x.store_id=sid;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  perform 1 from public.table_sessions where id=locator.table_session_id and store_id=sid for share;
  select * into o from public.orders x where x.id=locator.id and x.store_id=sid for update;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  if o.type='takeaway' and public.p4_order_payment_held(o) then return public.p2_fail('PAYMENT_REVIEW_REQUIRED'); end if;
  if action='complete' and o.type='takeaway' and o.status='completed' then return public.p2_fail('ORDER_ALREADY_COMPLETED'); end if;
  if o.version<>(input->>'expectedVersion')::bigint or input->>'expectedVersion' is null
   or (action='ready' and o.status<>'preparing')
   or (action='complete' and (
     ((o.type='dine_in') and (o.status not in('accepted','preparing','ready') or (input->>'type') is distinct from 'dine_in'))
     or ((o.type='takeaway') and (o.status<>'ready' or (input->>'type') is distinct from 'takeaway'))
   )) then
   return public.p2_fail('INVALID_STATE_TRANSITION');
  end if;
  if action='complete' and o.type='takeaway'
   and not public.b02_cash_paid(o)
   and not public.h01_cash_paid(o)
   and not exists(
    select 1 from public.payment_intents i
    join public.payments p on p.intent_id=i.id
    where i.order_id=o.id and i.store_id=sid and i.status='succeeded' and not i.needs_reconciliation and p.amount_vnd=o.total_vnd
   ) then
   return public.p2_fail('INVALID_STATE_TRANSITION');
  end if;
 end if;

 if result is distinct from 'null'::jsonb then
  previous:=jsonb_build_object('status',o.status,'version',o.version);
  topic:=case action when 'claim' then 'order.preparing' when 'ready' then 'order.ready' else 'order.completed' end;
  if action='complete' and o.type='dine_in' then
   insert into public.order_item_fulfillments(order_item_id,store_id,order_id,served_by)
   select i.id,sid,o.id,actor from public.order_items i where i.order_id=o.id and i.store_id=sid
   on conflict(order_item_id) do nothing;
  elsif action='complete' and o.type='takeaway' then
   update public.pickup_credentials
   set verified_at=coalesce(verified_at,statement_timestamp()),
       verified_by=coalesce(verified_by,actor),
       completed_at=coalesce(completed_at,statement_timestamp())
   where order_id=o.id and store_id=sid and completed_at is null;
  end if;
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
end;
$function$;

revoke all on function
 public.p3_order_guard(),
 public.b02_admit_paid(public.payment_intents, public.stores, timestamptz, uuid),
 public.p3_owner_orders_execute(text, jsonb)
from public, anon, authenticated;

grant execute on function
 public.p3_order_guard(),
 public.b02_admit_paid(public.payment_intents, public.stores, timestamptz, uuid),
 public.p3_owner_orders_execute(text, jsonb)
to service_role;

notify pgrst, 'reload schema';
