-- Migration: Enforce stores.status = 'active' strictly across customer entry, ordering, checkout, and owner settings

begin;

create or replace function public.p6_availability(st public.stores, kind text)
 returns jsonb
 language sql
 stable
 set search_path to 'pg_catalog'
as $function$
 select jsonb_build_object('orderType',kind,'acceptingOrders',st.status='active' and st.accepting_orders and
  case kind when 'dine_in' then st.accept_dine_in when 'takeaway' then st.accept_takeaway else false end)
  ||case when st.status='active' and st.accepting_orders and case kind when 'dine_in' then st.accept_dine_in when 'takeaway' then st.accept_takeaway else false end
   then '{}'::jsonb else jsonb_build_object('reason','manual_pause') end;
$function$;

create or replace function public.p6_ordering_view(st public.stores)
 returns jsonb
 language sql
 stable
 set search_path to 'pg_catalog'
as $function$ select jsonb_build_object('storeId',st.id,'version',st.version,'acceptingOrders',st.status='active' and st.accepting_orders,'acceptDineIn',st.accept_dine_in,'acceptTakeaway',st.accept_takeaway,'pausedAt',st.ordering_paused_at,'availability',jsonb_build_array(public.p6_availability(st,'dine_in'),public.p6_availability(st,'takeaway')),'tableEntryMode',st.table_entry_mode,'locationPolicy',st.table_entry_location_policy,'policyAppliesTo','new_sessions'); $function$;

do $mig$
declare
  v_def text;
begin
  -- 1. p6_ordering_execute: disallow enabling acceptingOrders when suspended & force false when suspended
  v_def := replace(pg_get_functiondef('public.p6_ordering_execute(text,jsonb)'::regprocedure), chr(13), '');
  if strpos(v_def, 'if st.status<>''active'' and input ? ''acceptingOrders''') = 0 then
    if strpos(v_def, 'if st.version is distinct from (input->>''expectedVersion'')::bigint then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;') = 0 then
      raise exception 'p6_ordering_execute expectedVersion check not found';
    end if;
    v_def := replace(
      v_def,
      'if st.version is distinct from (input->>''expectedVersion'')::bigint then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;',
      'if st.version is distinct from (input->>''expectedVersion'')::bigint then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;' || E'\n' ||
      ' if st.status<>''active'' and input ? ''acceptingOrders'' and (input->>''acceptingOrders'')::boolean is true then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;'
    );
    if strpos(v_def, 'accepting_orders=coalesce((input->>''acceptingOrders'')::boolean,accepting_orders)') = 0 then
      raise exception 'p6_ordering_execute accepting_orders update not found';
    end if;
    v_def := replace(
      v_def,
      'accepting_orders=coalesce((input->>''acceptingOrders'')::boolean,accepting_orders),',
      'accepting_orders=case when st.status<>''active'' then false else coalesce((input->>''acceptingOrders'')::boolean,accepting_orders) end,'
    );
    if strpos(v_def, 'ordering_paused_at=case when coalesce((input->>''acceptingOrders'')::boolean,accepting_orders) and coalesce((input->>''acceptDineIn'')::boolean,accept_dine_in) and coalesce((input->>''acceptTakeaway'')::boolean,accept_takeaway) then null else clock_timestamp() end') = 0 then
      raise exception 'p6_ordering_execute ordering_paused_at update not found';
    end if;
    v_def := replace(
      v_def,
      'ordering_paused_at=case when coalesce((input->>''acceptingOrders'')::boolean,accepting_orders) and coalesce((input->>''acceptDineIn'')::boolean,accept_dine_in) and coalesce((input->>''acceptTakeaway'')::boolean,accept_takeaway) then null else clock_timestamp() end',
      'ordering_paused_at=case when st.status=''active'' and coalesce((input->>''acceptingOrders'')::boolean,accepting_orders) and coalesce((input->>''acceptDineIn'')::boolean,accept_dine_in) and coalesce((input->>''acceptTakeaway'')::boolean,accept_takeaway) then null else coalesce(ordering_paused_at,clock_timestamp()) end'
    );
    execute v_def;
  end if;

  -- 2. p3_order_execute: require st.status = 'active'
  v_def := replace(pg_get_functiondef('public.p3_order_execute(text,jsonb)'::regprocedure), chr(13), '');
  if strpos(v_def, 'st.status=''active'' and st.accepting_orders and st.accept_dine_in') = 0 then
    if strpos(v_def, 'if not (st.accepting_orders and st.accept_dine_in) then return public.p2_fail(''STORE_NOT_ACCEPTING_ORDERS''); end if;') = 0 then
      raise exception 'p3_order_execute accepting_orders check not found';
    end if;
    v_def := replace(
      v_def,
      'if not (st.accepting_orders and st.accept_dine_in) then return public.p2_fail(''STORE_NOT_ACCEPTING_ORDERS''); end if;',
      'if not (st.status=''active'' and st.accepting_orders and st.accept_dine_in) then return public.p2_fail(''STORE_NOT_ACCEPTING_ORDERS''); end if;'
    );
    execute v_def;
  end if;

  -- 3. p4_checkout: require st.status = 'active'
  v_def := replace(pg_get_functiondef('public.p4_checkout(jsonb)'::regprocedure), chr(13), '');
  if strpos(v_def, 'st.status=''active'' and st.accepting_orders and st.accept_takeaway') = 0 then
    if strpos(v_def, 'if not (st.accepting_orders and st.accept_takeaway) then return public.p2_fail(''STORE_NOT_ACCEPTING_ORDERS''); end if;') = 0 then
      raise exception 'p4_checkout accepting_orders check not found';
    end if;
    v_def := replace(
      v_def,
      'if not (st.accepting_orders and st.accept_takeaway) then return public.p2_fail(''STORE_NOT_ACCEPTING_ORDERS''); end if;',
      'if not (st.status=''active'' and st.accepting_orders and st.accept_takeaway) then return public.p2_fail(''STORE_NOT_ACCEPTING_ORDERS''); end if;'
    );
    execute v_def;
  end if;

  -- 4. i02_entry_resolve: require st.status = 'active'
  v_def := replace(pg_get_functiondef('public.i02_entry_resolve(text,jsonb)'::regprocedure), chr(13), '');
  if strpos(v_def, 'st.status=''active'' and st.accepting_orders and st.accept_dine_in') = 0 then
    if strpos(v_def, 'st.accepting_orders and st.accept_dine_in') = 0 then
      raise exception 'i02_entry_resolve accepting_orders check not found';
    end if;
    v_def := replace(
      v_def,
      'st.accepting_orders and st.accept_dine_in',
      'st.status=''active'' and st.accepting_orders and st.accept_dine_in'
    );
    execute v_def;
  end if;

  -- 5. i01_ordering_access: require store_row.status = 'active'
  v_def := replace(pg_get_functiondef('public.i01_ordering_access(jsonb)'::regprocedure), chr(13), '');
  if strpos(v_def, 'store_row.status=''active'' and store_row.accepting_orders and store_row.accept_dine_in') = 0 then
    if strpos(v_def, 'store_row.accepting_orders and store_row.accept_dine_in') = 0 then
      raise exception 'i01_ordering_access accepting_orders check not found';
    end if;
    v_def := replace(
      v_def,
      'store_row.accepting_orders and store_row.accept_dine_in',
      'store_row.status=''active'' and store_row.accepting_orders and store_row.accept_dine_in'
    );
    execute v_def;
  end if;

  -- 6. p5_session_bill: require st.status = 'active'
  v_def := replace(pg_get_functiondef('public.p5_session_bill(uuid)'::regprocedure), chr(13), '');
  if strpos(v_def, 'st.status=''active'' and st.accepting_orders and st.accept_dine_in') = 0 then
    if strpos(v_def, 'st.accepting_orders and st.accept_dine_in') = 0 then
      raise exception 'p5_session_bill accepting_orders check not found';
    end if;
    v_def := replace(
      v_def,
      'st.accepting_orders and st.accept_dine_in',
      'st.status=''active'' and st.accepting_orders and st.accept_dine_in'
    );
    execute v_def;
  end if;
end
$mig$;

-- Ensure existing suspended stores have accepting_orders = false
update public.stores
set accepting_orders = false,
    ordering_paused_at = coalesce(ordering_paused_at, clock_timestamp())
where status <> 'active' and accepting_orders = true;

notify pgrst, 'reload schema';
commit;
