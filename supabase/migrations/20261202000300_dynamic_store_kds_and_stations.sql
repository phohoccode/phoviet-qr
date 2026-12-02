-- Phase 3: Dynamic KDS store profile, station-key resolution, and category station editing.
begin;
set local lock_timeout = '3s';

-- 1. Honor any valid explicit station key on menu_categories while preserving legacy heuristic fallback
create or replace function public.kds_resolve_station(
  explicit_station text,
  category_name text,
  item_name text
)
returns text
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  norm_cat text := ' ' || public.kds_unaccent_lower(category_name) || ' ';
  norm_item text := ' ' || public.kds_unaccent_lower(item_name) || ' ';
  cat_food boolean := false;
  item_food boolean := false;
begin
  if explicit_station is not null and explicit_station ~ '^[a-z][a-z0-9_]{0,31}$' then
    return explicit_station;
  end if;

  item_food := norm_item ~ '(pho|bun|mi |com|chao|hu tieu|banh pho|quay|trung|thit|bo vien|tai |nam |gau |gan |nuoc beo|nuoc dung|nuoc leo|nuoc tiet|chen nuoc|do an|mon an|mon chinh|mon them|an kem|topping)';

  if btrim(norm_cat) <> '' then
    cat_food := norm_cat ~ '(pho|bun|mi |com|chao|hu tieu|banh pho|quay|trung|thit|bo vien|nuoc beo|nuoc dung|nuoc leo|do an|mon an|mon chinh|mon them|an kem|topping)';
    if not cat_food and norm_cat ~ '(do uong|thuc uong|nuoc|giai khat|tra|ca phe|cafe|coffee|sinh to|pha che|di 2|quay nuoc|drink|beverage)' then
      if item_food then
        return 'food';
      end if;
      return 'drink';
    end if;
    if cat_food then
      return 'food';
    end if;
  end if;

  if item_food then
    return 'food';
  end if;

  if norm_item ~ '(nuoc mia|tra da|tra dao|tra tac|tra chanh|tra sua|tra vai|tra sen|tra gung|tra |ca phe|cafe|bac xiu|nuoc ngot|nuoc suoi|nuoc loc|nuoc sam|nuoc cam|nuoc ep|nuoc dua|dua tuoi|chanh day|chanh muoi|sua dau nanh|sua bap|rau ma|sinh to|coca|pepsi|7up|sting|redbull|bo huc|bia |soda)' then
    return 'drink';
  end if;

  return 'food';
end;
$$;

-- 2. Include store metadata & profileConfig in KDS snapshot
create or replace function public.kds_b01_execute(action text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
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
  retry := public.p2_rate('kds:' || actor || ':' || action, case when action = 'snapshot' then 180 else 60 end);
  if retry > 0 then
    return jsonb_build_object('error', 'RATE_LIMITED', 'retryAfterSeconds', retry);
  end if;
  if action = 'authorize' then
    select jsonb_build_object('storeId', sid, 'grantExpiresAt', d.expires_at,
      'realtimeEnabled', coalesce(c.owner_enabled, false))
    into result
    from public.kds_devices d
    left join public.realtime_delivery_config c on c.singleton
    where d.auth_user_id = actor and d.store_id = sid;
    if not found then return public.p2_fail('FORBIDDEN'); end if;
    return jsonb_build_object('data', result);
  end if;

  with scope as materialized (
    select st.id as store_id,
      jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'storeType', st.store_type,
        'status', st.status,
        'profileConfig', st.profile_config
      ) as store_view
    from public.stores st
    where st.id = sid
  ), active as materialized (
    select o.id, o.store_id, o.ticket_no, o.service_date, o.type,
      o.table_label_snapshot, o.status, o.note, o.accepted_at
    from scope s
    join public.orders o on o.store_id = s.store_id and o.status = 'preparing'
    left join public.table_sessions ts on o.type = 'dine_in' and ts.id = o.table_session_id and ts.store_id = o.store_id
    where o.type <> 'dine_in' or ts.id is null or ts.status <> 'closed'
  ), claims as (
    select distinct on (a.id) a.id, e.created_at as claimed_at
    from active a
    join public.order_events e on e.order_id = a.id and e.store_id = a.store_id and e.event_type = 'order.preparing'
    order by a.id, e.version desc
  ), lines as (
    select i.order_id, jsonb_agg(jsonb_build_object(
      'id', i.id,
      'name', i.name_snapshot,
      'quantity', i.qty,
      'variantName', i.variant_name_snapshot,
      'toppings', (select coalesce(jsonb_agg(t.value->>'name' order by t.ordinal), '[]'::jsonb)
        from jsonb_array_elements(i.options_snapshot) with ordinality as t(value, ordinal)),
      'note', i.note,
      'station', public.kds_resolve_station(mc.station, mc.name, i.name_snapshot),
      'categoryName', mc.name
    ) order by i.ordinal) as items
    from active a
    join public.order_items i on i.order_id = a.id and i.store_id = a.store_id
    left join public.menu_items mi on mi.id = i.item_id and mi.store_id = i.store_id
    left join public.menu_categories mc on mc.id = mi.category_id and mc.store_id = mi.store_id
    where not exists (
      select 1 from public.order_item_fulfillments f
      where f.order_item_id = i.id and f.store_id = i.store_id
    )
    group by i.order_id
  )
  select jsonb_build_object(
    'storeId', s.store_id,
    'store', s.store_view,
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'ticketNo', a.ticket_no, 'serviceDate', a.service_date, 'type', a.type,
        'tableLabel', a.table_label_snapshot, 'claimedAt', c.claimed_at, 'status', a.status, 'note', a.note,
        'lines', l.items
      ) order by coalesce(c.claimed_at, a.accepted_at), a.service_date, a.ticket_no, a.id)
      from active a
      join lines l on l.order_id = a.id
      left join claims c on c.id = a.id
    ), '[]'::jsonb)
  )
  into result from scope s where s.store_id = sid;
  if not found then return public.p2_fail('FORBIDDEN'); end if;
  return jsonb_build_object('data', result);
end;
$$;

-- 3. Expose category station in owner category views & owner menu snapshot (keeping public menu unchanged)
create or replace function public.menu_category_view(c public.menu_categories)
returns jsonb
language sql
stable
set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'sortOrder', c.sort_order,
    'active', c.active,
    'station', c.station,
    'updatedAt', c.updated_at
  );
$$;

create or replace function public.menu_snapshot(sid uuid, owner_view boolean, include_inactive boolean)
returns jsonb
language sql
stable
set search_path = pg_catalog
as $$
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
   ||case when owner_view then jsonb_build_object('active',c.active,'station',c.station) else '{}'::jsonb end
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

-- 4. Allow optional station key on create_category & patch_category in p2_menu_execute
do $patch_menu$
declare
  definition text := replace(pg_get_functiondef('public.p2_menu_execute(text,jsonb)'::regprocedure), chr(13), '');
  old_insert constant text := 'insert into public.menu_categories(store_id,name,sort_order,active) values(sid,btrim(input->>''name''),(input->>''sortOrder'')::integer,(input->>''active'')::boolean) returning * into c;';
  old_update constant text := 'active=case when input ? ''active'' then (input->>''active'')::boolean else active end where id=c.id returning * into c;';
begin
  if strpos(definition, old_insert) = 0 or strpos(definition, old_update) = 0 then
    raise exception 'Phase 3 p2_menu_execute definition drift';
  end if;
  definition := replace(
    definition,
    old_insert,
    'if input ? ''station'' and nullif(btrim(coalesce(input->>''station'','''')),'''') is not null and btrim(input->>''station'') !~ ''^[a-z][a-z0-9_]{0,31}$'' then return public.p2_fail(''VALIDATION_ERROR''); end if;'
    || ' insert into public.menu_categories(store_id,name,sort_order,active,station) values(sid,btrim(input->>''name''),(input->>''sortOrder'')::integer,(input->>''active'')::boolean,nullif(btrim(coalesce(input->>''station'','''')),'''')) returning * into c;'
  );
  definition := replace(
    definition,
    old_update,
    'active=case when input ? ''active'' then (input->>''active'')::boolean else active end, station=case when input ? ''station'' then nullif(btrim(coalesce(input->>''station'','''')),'''') else station end where id=c.id returning * into c;'
  );
  execute definition;
end;
$patch_menu$;

-- 5. Allow any valid store station key in p3_owner_orders_execute('serve_items')
do $patch_orders$
declare
  definition text := replace(pg_get_functiondef('public.p3_owner_orders_execute(text,jsonb)'::regprocedure), chr(13), '');
  old_guard constant text := 'if (target_station is null or target_station not in(''food'',''drink''))';
  old_match constant text := 'or (target_station in (''food'',''drink'') and public.kds_resolve_station(mc.station, mc.name, i.name_snapshot)=target_station)';
begin
  if strpos(definition, old_guard) = 0 or strpos(definition, old_match) = 0 then
    raise exception 'Phase 3 p3_owner_orders_execute definition drift';
  end if;
  definition := replace(
    definition,
    old_guard,
    'if (target_station is null or target_station !~ ''^[a-z][a-z0-9_]{0,31}$'')'
  );
  definition := replace(
    definition,
    old_match,
    'or (target_station ~ ''^[a-z][a-z0-9_]{0,31}$'' and public.kds_resolve_station(mc.station, mc.name, i.name_snapshot)=target_station)'
  );
  execute definition;
end;
$patch_orders$;

notify pgrst, 'reload schema';
commit;
