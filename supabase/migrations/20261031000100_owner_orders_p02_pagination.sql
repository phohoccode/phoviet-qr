-- P02 additive exact count and bounded cursor page. No command/permission changes.
begin;
set local lock_timeout='3s';
do $preflight$
begin
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=to_regprocedure('public.p3_owner_orders_execute(text,jsonb)')) is distinct from '0a28b4a012c80a1140089677bde3de3d' then
  raise exception 'P02 unexpected owner orders definition; audit before migration';
 end if;
end; $preflight$;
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
  if allowed is null or page_size not between 1 and 50 or (status_filter is not null and not status_filter=any(allowed))
   or (type_filter is not null and type_filter not in('dine_in','takeaway')) then return public.p2_fail('VALIDATION_ERROR'); end if;
  retry:=public.p2_rate('owner:'||actor||':read',120);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  -- One SQL statement / MVCC snapshot for page, counts and independent detail.
  with matching as materialized (
   select x.* from public.orders x where x.store_id=sid and x.status=any(allowed)
    and (view_name='history' or (view_name='queue' and not public.p4_order_payment_held(x))
      or (view_name='exceptions' and (x.status in('pending_payment','payment_exception') or public.p4_order_payment_held(x))))
    and (status_filter is null or x.status=status_filter) and (type_filter is null or x.type=type_filter)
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
   select p.n,x.id,public.p3_order_summary(x) summary from public.orders x join numbered p on x.id=p.id where p.n<=page_size
  )
  select jsonb_build_object('storeId',sid,
   'total',(select count(*) from matching),
   'countAsOf',statement_timestamp(),
   'orders',coalesce((select jsonb_agg(summary order by n) from projected),'[]'::jsonb),
   'rowRevisions',coalesce((select jsonb_object_agg(id,md5(summary::text)) from projected),'{}'::jsonb),
   'endAfter',(select case when view_name='queue' then jsonb_build_object('day',p.service_date,'ticket',p.ticket_no,'id',p.id)
     else jsonb_build_object('createdAt',p.created_at,'id',p.id) end from numbered p where n<=page_size order by n desc limit 1),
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
end; $function$;


-- Source mirrored into the P02 migration, kept separate for query-plan review.
-- Invoker only; HTTP service supplies verified actor/store and validated tuples.
create function public.p02_owner_orders_sync(input jsonb) returns jsonb
language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $function$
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
 with matching as materialized (
  select x.* from public.orders x where x.store_id=sid and x.status=any(allowed)
   and (view_name='history' or (view_name='queue' and not public.p4_order_payment_held(x))
    or (view_name='exceptions' and (x.status in('pending_payment','payment_exception') or public.p4_order_payment_held(x))))
   and (status_filter is null or x.status=status_filter) and (type_filter is null or x.type=type_filter)
 ), known as materialized (
  select (entry->>0)::uuid id,entry->>1 revision from jsonb_array_elements(input->'known') entry
 ), window_rows as materialized (
  select x.*,public.p3_order_summary(x::public.orders) summary from matching x
  where case when view_name='queue' then
   (x.service_date,x.ticket_no,x.id)<=((anchor->>'day')::date,(anchor->>'ticket')::bigint,(anchor->>'id')::uuid)
   else (x.created_at,x.id)>=((anchor->>'createdAt')::timestamptz,(anchor->>'id')::uuid) end
 ), revisions as materialized (
  select w.*,md5(w.summary::text) revision from window_rows w
 ), metadata as materialized (
  select (select count(*) from matching) total,
   (select jsonb_build_object('accepted',count(*) filter(where x.status='accepted' and not public.p4_order_payment_held(x)),
    'preparing',count(*) filter(where x.status='preparing' and not public.p4_order_payment_held(x)),
    'ready',count(*) filter(where x.status='ready' and not public.p4_order_payment_held(x)),
    'paymentException',count(*) filter(where x.status='payment_exception' or public.p4_order_payment_held(x))) from public.orders x where x.store_id=sid) counts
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
  'detail',(select public.p3_order_view(x) from public.orders x where x.store_id=sid and x.id=(input->>'orderId')::uuid),
  'hasMore',exists(select 1 from matching x where case when view_name='queue' then
    (x.service_date,x.ticket_no,x.id)>((anchor->>'day')::date,(anchor->>'ticket')::bigint,(anchor->>'id')::uuid)
    else (x.created_at,x.id)<((anchor->>'createdAt')::timestamptz,(anchor->>'id')::uuid) end),
  'deltaAfter',case when (select count(*) from numbered)>50 then
   (select case when view_name='queue' then jsonb_build_object('day',service_date,'ticket',ticket_no,'id',id)
    else jsonb_build_object('createdAt',created_at,'id',id) end from numbered where n=50) else null end) into result from metadata m;
 return jsonb_build_object('data',result);
end; $function$;
revoke all on function public.p02_owner_orders_sync(jsonb) from public,anon,authenticated;
grant execute on function public.p02_owner_orders_sync(jsonb) to service_role;

commit;
