-- =============================================================================
-- Owner Assisted Dine-In Ordering (Chủ quán thêm món hộ vào phiên bàn đang mở)
-- - Cho phép chủ quán tạo lượt gọi món mới gắn vào phiên bàn đang mở (`open`),
--   kể cả khi khách gọi miệng sau lượt đặt QR đầu tiên hoặc chưa quét QR.
-- - Hỗ trợ 2 chế độ:
--     * 'kitchen' -> tạo đơn trạng thái 'preparing' (hiện ngay trên KDS & Hàng đợi)
--     * 'served'  -> tạo đơn trạng thái 'completed' + đánh dấu order_item_fulfillments
--                    (không làm rác KDS, cộng thẳng vào hóa đơn bàn & doanh thu)
-- - Giữ nguyên bất biến đơn cũ, khóa hàng table_sessions FOR UPDATE, tính giá
--   100% phía server, idempotency theo (store_id, request_id) và audit trail đầy đủ.
-- =============================================================================

alter table public.orders
  drop constraint if exists orders_order_source_check,
  add constraint orders_order_source_check
    check (order_source = any (array['guest_qr'::text, 'owner_assisted'::text, 'owner_dine_in'::text]));

alter table public.orders
  drop constraint if exists owner_dine_in_source_type,
  add constraint owner_dine_in_source_type
    check (order_source <> 'owner_dine_in'::text or type = 'dine_in'::text);

create or replace function public.i01_claim_consistency()
returns trigger
language plpgsql
set search_path to 'pg_catalog'
as $function$
declare
  target uuid;
  current_session public.table_sessions;
begin
  if tg_table_name = 'table_sessions' then
    target := new.id;
  else
    target := new.table_session_id;
  end if;

  if target is null then
    return null;
  end if;

  select * into current_session
  from public.table_sessions
  where id = target;

  if current_session.claim_recovery_required then
    return null;
  end if;

  -- Guest QR dine-in orders strictly require an exclusive guest claim.
  -- Owner-assisted dine-in orders may be added even before a guest scans the QR.
  if exists (
    select 1
    from public.orders
    where table_session_id = target
      and order_source = 'guest_qr'
  ) and current_session.claimed_by_guest_access_id is null then
    raise check_violation using message = 'Dine-in order requires session claim';
  end if;

  if current_session.claimed_by_guest_access_id is not null
    and not exists (
      select 1
      from public.order_requests requests
      join public.orders orders
        on orders.id = requests.order_id
       and orders.store_id = requests.store_id
      where orders.table_session_id = target
        and requests.guest_access_id = current_session.claimed_by_guest_access_id
    )
    and not exists (
      select 1
      from public.table_session_recovery_audit
      where session_id = target
        and new_grant_id = current_session.claimed_by_guest_access_id
        and claim_version = current_session.claim_version
    )
  then
    raise check_violation using message = 'Session claim requires accepted order or audited recovery';
  end if;

  return null;
end;
$function$;

create or replace function public.p3_owner_dine_in_order_create(input jsonb)
returns jsonb
language plpgsql
set search_path to 'pg_catalog'
set lock_timeout to '3s'
as $function$
#variable_conflict use_variable
declare
  v_store_id uuid := (input->>'storeId')::uuid;
  v_owner_id uuid := (input->>'ownerId')::uuid;
  v_session_id uuid := (input->>'sessionId')::uuid;
  v_request_id uuid := (input->>'requestId')::uuid;
  v_mode text := coalesce(input->>'fulfillmentMode', 'kitchen');
  v_note text := nullif(btrim(coalesce(input->>'note', '')), '');
  v_items jsonb := input->'items';

  v_fingerprint text;
  v_op public.operation_requests;
  v_retry integer;

  st public.stores;
  s public.table_sessions;
  t public.dining_tables;
  o public.orders;
  catalog jsonb;
  item public.menu_items;
  variant public.menu_item_variants;
  opt public.menu_item_options;

  line jsonb;
  oid jsonb;
  opts jsonb;
  snapshots jsonb := '[]'::jsonb;
  line_note text;
  qty integer;
  line_ordinal integer := 0;
  unit numeric;
  base numeric;
  line_total numeric;
  total numeric := 0;
  quantity integer := 0;

  accepted timestamptz;
  day date;
  ticket bigint;
  target_status text;
  order_view jsonb;
  bill_view jsonb;
  result jsonb;
begin
  if v_store_id is null
    or v_owner_id is null
    or v_session_id is null
    or v_request_id is null
    or v_mode not in ('kitchen', 'served')
    or v_items is null
    or jsonb_typeof(v_items) <> 'array'
    or jsonb_array_length(v_items) = 0
    or jsonb_array_length(v_items) > 100
    or (v_note is not null and char_length(v_note) > 500)
  then
    return public.p2_fail('VALIDATION_ERROR');
  end if;

  if not exists (
    select 1
    from public.owner_members
    where store_id = v_store_id
      and auth_user_id = v_owner_id
  ) then
    return public.p2_fail('FORBIDDEN');
  end if;

  v_fingerprint := encode(
    extensions.digest(
      jsonb_build_object(
        'operation', 'owner_order.create_dine_in',
        'sessionId', v_session_id,
        'fulfillmentMode', v_mode,
        'note', v_note,
        'items', v_items
      )::text,
      'sha256'
    ),
    'hex'
  );

  perform pg_advisory_xact_lock(
    hashtextextended('owner-order-create:' || v_store_id::text || ':' || v_request_id::text, 0)
  );

  select * into v_op
  from public.operation_requests
  where store_id = v_store_id
    and request_id = v_request_id;

  if found then
    if v_op.actor_id <> v_owner_id or v_op.operation <> 'owner_order.create_dine_in' then
      return public.p2_fail('FORBIDDEN');
    end if;
    if v_op.request_fingerprint <> v_fingerprint then
      return public.p2_fail('DUPLICATE_REQUEST_CONFLICT');
    end if;
    return jsonb_build_object('data', v_op.result_json);
  end if;

  if exists (
    select 1
    from public.orders
    where store_id = v_store_id
      and client_request_id = v_request_id
  ) then
    return public.p2_fail('DUPLICATE_REQUEST_CONFLICT');
  end if;

  v_retry := public.p2_rate('owner:' || v_owner_id::text || ':write', 60);
  if v_retry > 0 then
    return jsonb_build_object('error', 'RATE_LIMITED', 'retryAfterSeconds', v_retry);
  end if;

  select * into st
  from public.stores
  where id = v_store_id
  for share;

  if not found or st.status <> 'active' then
    return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS');
  end if;

  select * into s
  from public.table_sessions
  where id = v_session_id
    and store_id = st.id
  for update;

  if not found then
    return public.p2_fail('ORDER_NOT_FOUND');
  end if;

  if s.status = 'checkout_pending' then
    return public.p2_fail('SESSION_CHECKOUT_PENDING');
  end if;

  if s.status <> 'open' or s.code_expires_at <= clock_timestamp() then
    return public.p2_fail('SESSION_EXPIRED');
  end if;

  select * into t
  from public.dining_tables
  where id = s.table_id
    and store_id = st.id
  for share;

  if not found then
    return public.p2_fail('ORDER_NOT_FOUND');
  end if;

  catalog := public.p1_checkout_catalog(st.id, v_items, true);

  for line in select value from jsonb_array_elements(v_items) loop
    item := jsonb_populate_record(null::public.menu_items, catalog->'items'->((line->>'menuItemId')::uuid::text));
    if item.id is null then
      return public.p2_fail('OUT_OF_STOCK');
    end if;

    opts := '[]'::jsonb;
    if item.price_mode = 'variants' then
      if not (line ? 'variantId') or line->>'variantId' is null then
        return public.p2_fail('VARIANT_REQUIRED');
      end if;
      variant := jsonb_populate_record(null::public.menu_item_variants, catalog->'variants'->((line->>'variantId')::uuid::text));
      if variant.id is null or variant.menu_item_id <> item.id then
        return public.p2_fail('VARIANT_UNAVAILABLE');
      end if;
      base := variant.price_vnd;
      unit := base;
    else
      if line ? 'variantId' and line->>'variantId' is not null then
        return public.p2_fail('VARIANT_UNAVAILABLE');
      end if;
      base := item.price_vnd;
      unit := base;
    end if;

    qty := (line->>'quantity')::integer;
    if qty not between 1 and 99
      or jsonb_typeof(coalesce(line->'optionIds', '[]'::jsonb)) <> 'array'
      or jsonb_array_length(coalesce(line->'optionIds', '[]'::jsonb)) > 50
    then
      return public.p2_fail('VALIDATION_ERROR');
    end if;

    line_note := nullif(btrim(coalesce(line->>'note', '')), '');
    if line_note is not null and char_length(line_note) > 500 then
      return public.p2_fail('VALIDATION_ERROR');
    end if;

    for oid in select value from jsonb_array_elements(coalesce(line->'optionIds', '[]'::jsonb)) loop
      opt := jsonb_populate_record(null::public.menu_item_options, catalog->'options'->((oid#>>'{}')::uuid::text));
      if opt.id is null
        or opt.item_id <> item.id
        or exists (
          select 1
          from jsonb_array_elements(opts) x
          where x->>'menu_option_id' = opt.id::text
        )
      then
        return public.p2_fail('VALIDATION_ERROR');
      end if;
      opts := opts || jsonb_build_array(
        jsonb_build_object(
          'menu_option_id', opt.id,
          'name', opt.name,
          'price_delta_vnd', opt.price_delta_vnd
        )
      );
      unit := unit + opt.price_delta_vnd;
    end loop;

    line_total := unit * qty;
    total := total + line_total;
    quantity := quantity + qty;
    line_ordinal := line_ordinal + 1;

    if unit > 9007199254740991
      or line_total > 9007199254740991
      or total > 9007199254740991
      or line_ordinal > 100
    then
      return public.p2_fail('VALIDATION_ERROR');
    end if;

    snapshots := snapshots || jsonb_build_array(
      jsonb_build_object(
        'item_id', item.id,
        'name', item.name,
        'variant_id', case when item.price_mode = 'variants' then variant.id else null end,
        'variant_name', case when item.price_mode = 'variants' then variant.name else null end,
        'base', base,
        'options', opts,
        'unit', unit,
        'qty', qty,
        'total', line_total,
        'note', line_note,
        'ordinal', line_ordinal
      )
    );
  end loop;

  if line_ordinal = 0 then
    return public.p2_fail('VALIDATION_ERROR');
  end if;

  accepted := clock_timestamp();
  day := public.p3_service_date(accepted, st.timezone);
  ticket := public.p3_next_ticket(st.id, day);
  target_status := case when v_mode = 'served' then 'completed' else 'preparing' end;

  insert into public.orders (
    store_id,
    type,
    order_source,
    table_session_id,
    table_id,
    table_label_snapshot,
    status,
    client_request_id,
    ticket_no,
    service_date,
    accepted_at,
    total_vnd,
    item_count,
    note,
    created_at,
    updated_at
  )
  values (
    st.id,
    'dine_in',
    'owner_dine_in',
    s.id,
    t.id,
    t.label,
    target_status,
    v_request_id,
    ticket,
    day,
    accepted,
    total::bigint,
    quantity,
    v_note,
    accepted,
    accepted
  )
  returning * into o;

  insert into public.order_items (
    store_id,
    order_id,
    ordinal,
    item_id,
    variant_id,
    variant_name_snapshot,
    name_snapshot,
    base_unit_price_vnd,
    options_snapshot,
    unit_price_vnd,
    qty,
    line_total_vnd,
    note
  )
  select
    st.id,
    o.id,
    (x->>'ordinal')::integer,
    (x->>'item_id')::uuid,
    (x->>'variant_id')::uuid,
    x->>'variant_name',
    x->>'name',
    (x->>'base')::bigint,
    x->'options',
    (x->>'unit')::bigint,
    (x->>'qty')::integer,
    (x->>'total')::bigint,
    x->>'note'
  from jsonb_array_elements(snapshots) x;

  if v_mode = 'served' then
    insert into public.order_item_fulfillments (
      order_item_id,
      store_id,
      order_id,
      served_at,
      served_by
    )
    select id, st.id, o.id, accepted, v_owner_id
    from public.order_items
    where order_id = o.id
      and store_id = st.id;
  end if;

  if v_mode = 'served' then
    insert into public.order_events (
      store_id, order_id, event_type, version, actor_id, before_state, after_state
    )
    select
      st.id,
      o.id,
      ev,
      1,
      v_owner_id,
      '{}'::jsonb,
      jsonb_build_object(
        'status', 'completed',
        'orderSource', 'owner_dine_in',
        'fulfillmentMode', 'served'
      )
    from unnest(array['order.created', 'order.accepted', 'order.preparing', 'order.ready', 'order.completed']) as ev;

    insert into public.outbox_events (id, topic, aggregate_id, version, payload)
    select
      event_id,
      topic,
      o.id,
      1,
      jsonb_build_object('eventId', event_id, 'aggregateId', o.id, 'version', 1, 'type', topic)
    from (
      values
        ('order.created'::text, gen_random_uuid()),
        ('order.completed'::text, gen_random_uuid())
    ) events(topic, event_id);
  else
    insert into public.order_events (
      store_id, order_id, event_type, version, actor_id, before_state, after_state
    )
    select
      st.id,
      o.id,
      ev,
      1,
      v_owner_id,
      '{}'::jsonb,
      jsonb_build_object(
        'status', 'preparing',
        'orderSource', 'owner_dine_in',
        'fulfillmentMode', 'kitchen'
      )
    from unnest(array['order.created', 'order.accepted', 'order.preparing']) as ev;

    insert into public.outbox_events (id, topic, aggregate_id, version, payload)
    select
      event_id,
      topic,
      o.id,
      1,
      jsonb_build_object('eventId', event_id, 'aggregateId', o.id, 'version', 1, 'type', topic)
    from (
      values
        ('order.created'::text, gen_random_uuid()),
        ('order.accepted'::text, gen_random_uuid()),
        ('order.preparing'::text, gen_random_uuid())
    ) events(topic, event_id);
  end if;

  order_view := public.p3_order_view(o);
  bill_view := public.p5_session_bill(s.id);
  result := jsonb_build_object('order', order_view, 'bill', bill_view);

  insert into public.operation_requests (
    store_id,
    request_id,
    actor_id,
    operation,
    request_fingerprint,
    result_json
  )
  values (
    st.id,
    v_request_id,
    v_owner_id,
    'owner_order.create_dine_in',
    v_fingerprint,
    result
  );

  return jsonb_build_object('data', result);
end;
$function$;

revoke all on function public.p3_owner_dine_in_order_create(jsonb) from public, anon, authenticated;
grant execute on function public.p3_owner_dine_in_order_create(jsonb) to service_role;

notify pgrst, 'reload schema';
