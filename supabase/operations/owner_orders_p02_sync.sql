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
