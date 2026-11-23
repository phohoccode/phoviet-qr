begin;
set local lock_timeout = '3s';

create or replace function public.menu_snapshot(sid uuid, owner_view boolean, include_inactive boolean)
returns jsonb language sql stable set search_path=pg_catalog as $$
 with categories as materialized (
  select c.* from public.menu_categories c
  where c.store_id=sid and c.archived_at is null and (include_inactive or c.active)
 ), items as materialized (
  select i.*, c.sort_order as category_sort, c.name as category_name
  from public.menu_items i join categories c on c.id=i.category_id and c.store_id=i.store_id
  where i.store_id=sid and i.archived_at is null and (include_inactive or i.active)
 ), variants as materialized (
  select v.menu_item_id,
   max(v.price_vnd) filter (where v.is_active and v.is_default) as default_price,
   jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'priceVnd',v.price_vnd,'isDefault',v.is_default,
    'isActive',v.is_active,'sortOrder',v.sort_order) order by v.sort_order,v.name,v.id) as values
  from public.menu_item_variants v join items i on i.id=v.menu_item_id and i.store_id=v.store_id
  where owner_view or v.is_active
  group by v.menu_item_id
 ), options as materialized (
  select o.item_id,
   jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'priceDeltaVnd',o.price_delta_vnd,'available',o.active)
    order by o.sort_order,o.name,o.id) as values
  from public.menu_item_options o join items i on i.id=o.item_id and i.store_id=o.store_id
  where o.archived_at is null and (owner_view or o.active)
  group by o.item_id
 )
 select jsonb_build_object('menuRevision',st.menu_revision::text,'serverTime',statement_timestamp(),
  'categories',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'sortOrder',c.sort_order)
   ||case when owner_view then jsonb_build_object('active',c.active) else '{}'::jsonb end
   order by c.sort_order,c.name,c.id) from categories c),'[]'::jsonb),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'categoryId',i.category_id,'name',i.name,
   'description',i.description,'priceVnd',coalesce(v.default_price,i.price_vnd),'priceMode',i.price_mode,
   'imageUrl',i.image_url,'available',i.available,'updatedAt',i.updated_at,
   'variants',coalesce(v.values,'[]'::jsonb),'options',coalesce(o.values,'[]'::jsonb))
   ||case when owner_view then jsonb_build_object('active',i.active,'imagePath',i.image_path,'archivedAt',i.archived_at) else '{}'::jsonb end
   order by i.category_sort,i.category_name,i.category_id,i.sort_order,i.name,i.id)
   from items i left join variants v on v.menu_item_id=i.id left join options o on o.item_id=i.id),'[]'::jsonb))
 from public.stores st where st.id=sid;
$$;

-- Change only how the scoped snapshot resolves the latest preparing event.
do $kds$
declare
 definition text := replace(pg_get_functiondef('public.kds_b01_execute(text)'::regprocedure),chr(13),'');
 previous constant text := $old$    select o.id, o.store_id, o.ticket_no, o.service_date, o.type,
      o.table_label_snapshot, o.status, o.note, o.accepted_at, claim.created_at as claimed_at
    from scope s
    join public.orders o on o.store_id = s.store_id and o.status = 'preparing'
    left join lateral (
      select e.created_at
      from public.order_events e
      where e.order_id = o.id and e.store_id = o.store_id and e.event_type = 'order.preparing'
      order by e.version desc limit 1
    ) claim on true
  ), lines as ($old$;
 replacement constant text := $new$    select o.id, o.store_id, o.ticket_no, o.service_date, o.type,
      o.table_label_snapshot, o.status, o.note, o.accepted_at
    from scope s
    join public.orders o on o.store_id = s.store_id and o.status = 'preparing'
  ), claims as (
    select distinct on (a.id) a.id, e.created_at as claimed_at
    from active a
    join public.order_events e on e.order_id = a.id and e.store_id = a.store_id and e.event_type = 'order.preparing'
    order by a.id, e.version desc
  ), lines as ($new$;
begin
 if strpos(definition,previous)=0 or strpos(definition,'from active a left join lines l on l.order_id = a.id')=0 then
  raise exception 'Unexpected KDS snapshot definition';
 end if;
 definition:=replace(definition,previous,replacement);
 definition:=replace(definition,'a.claimed_at','c.claimed_at');
 execute replace(definition,'from active a left join lines l on l.order_id = a.id',
  'from active a left join lines l on l.order_id = a.id left join claims c on c.id = a.id');
end; $kds$;

create or replace function public.p2_pickup_missing_context()
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('data',coalesce(jsonb_agg(jsonb_build_object('id',x.id,'storeId',x.store_id)
  order by x.accepted_at,x.id),'[]'::jsonb))
 from (
  select o.id,o.store_id,o.accepted_at
  from public.orders o
  join public.payment_intents i on i.order_id=o.id and i.store_id=o.store_id
  left join public.payments p on p.intent_id=i.id and p.store_id=o.store_id
  left join public.cash_receipts c on c.order_id=o.id and c.store_id=o.store_id
   and c.amount_vnd=o.total_vnd
  where o.type='takeaway' and o.status in ('accepted','preparing','ready')
   and o.accepted_at+interval '24 hours'>statement_timestamp()
   and i.status='succeeded' and not i.needs_reconciliation and i.amount_vnd=o.total_vnd
   and (p.amount_vnd=o.total_vnd or
    (p.id is null and c.id is not null and o.order_source='guest_qr'))
   and not exists(select 1 from public.pickup_credentials pc where pc.order_id=o.id)
  order by o.accepted_at,o.id limit 50
 ) x;
$$;

create or replace function public.p2_pickup_issue_batch(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare
 sid uuid := (input->>'storeId')::uuid;
 item jsonb;
 outcome jsonb;
 issued integer := 0;
 failed integer := 0;
begin
 if sid is null or jsonb_typeof(input->'items') is distinct from 'array'
  or jsonb_array_length(input->'items')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
 for item in select value from jsonb_array_elements(input->'items') loop
  begin
   outcome:=public.p4_pickup_execute('issue', item||jsonb_build_object('storeId',sid));
   if outcome->'data'->'issued'='true'::jsonb then issued:=issued+1;
   elsif outcome?'error' then failed:=failed+1;
   end if;
  exception when others then
   failed:=failed+1;
  end;
 end loop;
 return jsonb_build_object('data',jsonb_build_object('issued',issued,'failed',failed));
end; $$;

-- Keep legacy claim/done RPCs and their asset lock and reattachment checks.
create or replace function public.p2_menu_image_done_batch(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare removed integer;
begin
 if jsonb_typeof(input->'paths') is distinct from 'array' or jsonb_array_length(input->'paths')>10 then
  return public.p2_fail('VALIDATION_ERROR');
 end if;
 update public.menu_image_assets
 set state='deleted',deleted_at=clock_timestamp()
 where state='deleting' and path in (select jsonb_array_elements_text(input->'paths'));
 get diagnostics removed=row_count;
 return jsonb_build_object('data',jsonb_build_object('removed',removed));
end; $$;

create function public.p2_reconcile_jobs(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $$
declare
 jobs jsonb := public.p4_payment_execute('jobs',input);
 events jsonb;
begin
 if jobs?'error' then return jobs; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'storeId',i.store_id) order by j.ordinal),'[]'::jsonb)
 into events
 from jsonb_array_elements_text(jobs->'data'->'events') with ordinality j(id,ordinal)
 join public.payment_webhook_inbox e on e.id=j.id::uuid
 left join public.payment_intents i on i.provider=e.provider and i.provider_reference=e.event->>'reference';
 return jsonb_set(jobs,'{data,events}',events);
end; $$;

-- A batch touches at most one store. If a receipt is already locked, stop at
-- that receipt and release the store lock rather than overtaking its writer.
create function public.p2_reconcile_events(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare
 sid uuid := (input->>'storeId')::uuid;
 target uuid;
 outcome jsonb;
 retried integer := 0;
 failed integer := 0;
 deferred boolean := false;
begin
 if jsonb_typeof(input->'ids') is distinct from 'array' or jsonb_array_length(input->'ids')>10 then
  return public.p2_fail('VALIDATION_ERROR');
 end if;
 for target in
  select value::uuid from jsonb_array_elements_text(input->'ids') with ordinality as entry(value,ordinal) order by ordinal
 loop
  begin
   perform 1 from public.payment_webhook_inbox e
   left join public.payment_intents i on i.provider=e.provider and i.provider_reference=e.event->>'reference'
   where e.id=target and i.store_id is not distinct from sid
   for update of e skip locked;
   if not found then deferred:=true; exit; end if;
   outcome:=public.p4_process(target);
   if outcome?'data' then retried:=retried+1; else failed:=failed+1; end if;
  exception when others then
   failed:=failed+1;
  end;
 end loop;
 return jsonb_build_object('data',jsonb_build_object('retried',retried,'failed',failed,'deferred',deferred));
end; $$;

create function public.p2_reconcile_intents(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare
 sid uuid := (input->>'configuredStoreId')::uuid;
 target uuid;
 args jsonb;
 outcome jsonb;
 intents jsonb := '[]'::jsonb;
 failed integer := 0;
begin
 if sid is null or jsonb_typeof(input->'ids') is distinct from 'array' or jsonb_array_length(input->'ids')>10 then
  return public.p2_fail('VALIDATION_ERROR');
 end if;
 for target in select value::uuid from jsonb_array_elements_text(input->'ids') loop
  begin
   if not exists(select 1 from public.payment_intents i
    where i.id=target and i.store_id=sid and i.channel_hash=input->>'channelHash') then
    failed:=failed+1;
    continue;
   end if;
   args:=jsonb_build_object('intentId',target,'channelHash',input->>'channelHash');
   outcome:=public.p4_payment_execute('expire',args);
   if outcome?'error' then failed:=failed+1; continue; end if;
   outcome:=public.p4_payment_execute('inspect',args);
   if outcome?'data' then
    intents:=intents||jsonb_build_array((outcome->'data')||jsonb_build_object('intentId',target));
   else
    failed:=failed+1;
   end if;
  exception when others then
   failed:=failed+1;
  end;
 end loop;
 return jsonb_build_object('data',jsonb_build_object('intents',intents,'failed',failed));
end; $$;

create function public.p2_push_finalize_batch(input jsonb)
returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
declare
 item jsonb;
 outcome jsonb;
 failed integer := 0;
begin
 if jsonb_typeof(input->'items') is distinct from 'array' or jsonb_array_length(input->'items')>5 then
  return public.p2_fail('VALIDATION_ERROR');
 end if;
 -- Use the same subscription lock order for concurrent finalization batches.
 for item in
  select x.value from jsonb_array_elements(input->'items') with ordinality as x(value,ordinal)
  left join public.push_notification_deliveries d on d.id=(x.value->>'deliveryId')::uuid
  order by d.subscription_id,x.ordinal
 loop
  begin
   if (item->>'action') is null or item->>'action' not in ('success','failure') then
    failed:=failed+1;
    continue;
   end if;
   outcome:=public.push_dispatch_execute(item->>'action',item||jsonb_build_object('vapidKeyId',input->>'vapidKeyId'));
   if outcome?'error' then failed:=failed+1; end if;
  exception when others then
   failed:=failed+1;
  end;
 end loop;
 return jsonb_build_object('data',jsonb_build_object('failed',failed));
end; $$;

-- Extend the existing service-only entry points. Singleton paths keep their
-- authorization, mutation rules and eligibility rechecks under lock.
do $workers$
declare
 patch record;
 definition text;
begin
 for patch in select * from (values
  ('public.p4_pickup_execute(text,jsonb)', ' if action=''missing'' then', $sql$ if action='missing_context' then return public.p2_pickup_missing_context(); end if;
 if action='issue_batch' then return public.p2_pickup_issue_batch(input); end if;
$sql$),
  ('public.hf01_image_cleanup(text,jsonb)', ' if action=''done'' then', $sql$ if action='done_batch' then return public.p2_menu_image_done_batch(input); end if;
$sql$),
  ('public.p4_payment_execute(text,jsonb)', ' if action=''jobs'' then', $sql$ if action='reconcile_jobs' then return public.p2_reconcile_jobs(input); end if;
 if action='reconcile_events' then return public.p2_reconcile_events(input); end if;
 if action='reconcile_intents' then return public.p2_reconcile_intents(input); end if;
$sql$),
  ('public.push_dispatch_execute(text,jsonb)', ' if action=''materialize'' then', $sql$ if action='finalize_batch' then return public.p2_push_finalize_batch(input); end if;
$sql$)
 ) as p(signature, anchor, branches)
 loop
  definition:=replace(pg_get_functiondef(patch.signature::regprocedure),chr(13),'');
  if strpos(definition,patch.anchor)=0 then raise exception 'Unexpected worker definition for %',patch.signature; end if;
  execute replace(definition,patch.anchor,patch.branches||patch.anchor);
 end loop;
end; $workers$;

revoke all on function public.p2_pickup_missing_context(),public.p2_pickup_issue_batch(jsonb),
 public.p2_menu_image_done_batch(jsonb),public.p2_reconcile_jobs(jsonb),public.p2_reconcile_events(jsonb),
 public.p2_reconcile_intents(jsonb),public.p2_push_finalize_batch(jsonb) from public,anon,authenticated;
grant execute on function public.p2_pickup_missing_context(),public.p2_pickup_issue_batch(jsonb),
 public.p2_menu_image_done_batch(jsonb),public.p2_reconcile_jobs(jsonb),public.p2_reconcile_events(jsonb),
 public.p2_reconcile_intents(jsonb),public.p2_push_finalize_batch(jsonb) to service_role;

commit;
