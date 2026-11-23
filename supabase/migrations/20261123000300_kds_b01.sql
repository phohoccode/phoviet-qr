begin;
set local lock_timeout = '3s';

create table public.kds_devices (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null check (isfinite(expires_at) and expires_at > created_at),
  revoked_at timestamptz
);
alter table public.kds_devices enable row level security;
revoke all on public.kds_devices from public, anon, authenticated, service_role;

create function public.kds_b01_store() returns uuid
language sql stable security definer set search_path = pg_catalog as $$
  select d.store_id
  from public.kds_devices d
  where d.auth_user_id = (select auth.uid())
    and d.revoked_at is null and d.expires_at > statement_timestamp()
    and not exists (select 1 from public.owner_members m where m.auth_user_id = d.auth_user_id);
$$;

create index orders_kds_preparing on public.orders (store_id) where status = 'preparing';

create function public.kds_b01_execute(action text) returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor uuid := auth.uid();
  sid uuid := public.kds_b01_store();
  retry integer;
  result jsonb;
begin
  if actor is null then return public.p2_fail('UNAUTHORIZED'); end if;
  if sid is null then return public.p2_fail('FORBIDDEN'); end if;
  if action is null or action not in ('snapshot', 'authorize') then
    return public.p2_fail('VALIDATION_ERROR');
  end if;
  retry := public.p2_rate('kds:' || actor || ':' || action, 30);
  if retry > 0 then
    return jsonb_build_object('error', 'RATE_LIMITED', 'retryAfterSeconds', retry);
  end if;
  if action = 'authorize' then
    select jsonb_build_object('storeId', sid, 'grantExpiresAt', d.expires_at,
      'realtimeEnabled', coalesce(c.owner_enabled, false))
    into result
    from public.kds_devices d
    left join public.realtime_delivery_config c on c.singleton
    where d.auth_user_id = actor and d.store_id = public.kds_b01_store();
    if not found then return public.p2_fail('FORBIDDEN'); end if;
    return jsonb_build_object('data', result);
  end if;

  -- Authorization and all active rows/lines share this statement's MVCC snapshot.
  with scope as materialized (
    select public.kds_b01_store() as store_id
  ), active as materialized (
    select o.id, o.store_id, o.ticket_no, o.service_date, o.type,
      o.table_label_snapshot, o.status, o.note, o.accepted_at, claim.created_at as claimed_at
    from scope s
    join public.orders o on o.store_id = s.store_id and o.status = 'preparing'
    left join lateral (
      select e.created_at
      from public.order_events e
      where e.order_id = o.id and e.store_id = o.store_id and e.event_type = 'order.preparing'
      order by e.version desc limit 1
    ) claim on true
  ), lines as (
    select i.order_id, jsonb_agg(jsonb_build_object(
      'id', i.id, 'name', i.name_snapshot, 'quantity', i.qty, 'variantName', i.variant_name_snapshot,
      'toppings', (select coalesce(jsonb_agg(t.value->>'name' order by t.ordinal), '[]'::jsonb)
        from jsonb_array_elements(i.options_snapshot) with ordinality as t(value, ordinal)),
      'note', i.note
    ) order by i.ordinal) as items
    from active a
    join public.order_items i on i.order_id = a.id and i.store_id = a.store_id
    group by i.order_id
  )
  select jsonb_build_object('storeId', s.store_id, 'orders', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'ticketNo', a.ticket_no, 'serviceDate', a.service_date, 'type', a.type,
      'tableLabel', a.table_label_snapshot, 'claimedAt', a.claimed_at, 'status', a.status, 'note', a.note,
      'lines', coalesce(l.items, '[]'::jsonb)
    ) order by coalesce(a.claimed_at, a.accepted_at), a.service_date, a.ticket_no, a.id)
    from active a left join lines l on l.order_id = a.id
  ), '[]'::jsonb))
  into result from scope s where s.store_id = sid;
  if not found then return public.p2_fail('FORBIDDEN'); end if;
  return jsonb_build_object('data', result);
end;
$$;

revoke all on function public.kds_b01_store(), public.kds_b01_execute(text) from public, anon, authenticated, service_role;
grant execute on function public.kds_b01_store(), public.kds_b01_execute(text) to authenticated;

-- Preserve the owner branch and the existing restrictive client-send policies.
create policy qr_kds_broadcast_read on realtime.messages for select to authenticated using (
  extension = 'broadcast' and topic = realtime.topic()
  and topic = 'kitchen:' || (select public.kds_b01_store())::text
);
alter policy qr_owner_broadcast_scope on realtime.messages using (
  extension = 'broadcast' and topic = realtime.topic() and (
    exists (select 1 from public.owner_members m
      where m.auth_user_id = (select auth.uid()) and m.role = 'owner' and topic = 'owner:' || m.store_id::text)
    or topic = 'kitchen:' || (select public.kds_b01_store())::text
  )
);

-- Reuse the existing scheduler, per-event retries and transactional delivery.
do $publisher$
declare
  source text := pg_get_functiondef('public.realtime_publish_batch(integer)'::regprocedure);
  marker text := '   update public.outbox_events set published_at=clock_timestamp(),attempt_count=attempt_count+1,';
begin
  if strpos(source, marker) = 0 then raise exception 'KDS B01 publisher source drift'; end if;
  execute replace(source, marker, $fanout$
   if e.topic in ('order.preparing', 'order.ready') or (e.topic = 'order.cancelled' and exists (
     select 1 from public.order_events a where a.id = e.id and a.store_id = sid
       and a.before_state->>'status' = 'preparing'
   )) then
    insert into realtime.messages(id,topic,extension,event,private,payload)
     values(gen_random_uuid(),'kitchen:'||sid,'broadcast','invalidation',true,envelope);
   end if;
$fanout$ || marker);
end;
$publisher$;

notify pgrst, 'reload schema';
commit;
