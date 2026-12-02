-- Migration: SQL GROUP BY store stats RPC for /admin overview + platform feature gate enforcement in p6_ordering_execute

begin;

create or replace function public.admin_store_stats_summary()
returns table (
  store_id uuid,
  tables_count bigint,
  menu_items_count bigint,
  orders_count bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select
    s.id as store_id,
    coalesce(dt.cnt, 0) as tables_count,
    coalesce(mi.cnt, 0) as menu_items_count,
    coalesce(o.cnt, 0) as orders_count
  from public.stores s
  left join (
    select store_id, count(*)::bigint as cnt
    from public.dining_tables
    where archived_at is null
    group by store_id
  ) dt on dt.store_id = s.id
  left join (
    select store_id, count(*)::bigint as cnt
    from public.menu_items
    where archived_at is null
    group by store_id
  ) mi on mi.store_id = s.id
  left join (
    select store_id, count(*)::bigint as cnt
    from public.orders
    group by store_id
  ) o on o.store_id = s.id;
$$;

revoke all on function public.admin_store_stats_summary()
  from public, anon, authenticated;
grant execute on function public.admin_store_stats_summary()
  to service_role;

do $mig$
declare
  v_def text;
begin
  v_def := replace(pg_get_functiondef('public.p6_ordering_execute(text,jsonb)'::regprocedure), chr(13), '');
  if strpos(v_def, 'profile_config->''features''->>''enableDineIn''') = 0 then
    if strpos(v_def, 'if st.status<>''active'' and input ? ''acceptingOrders'' and (input->>''acceptingOrders'')::boolean is true then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;') = 0 then
      raise exception 'p6_ordering_execute suspended check not found';
    end if;
    v_def := replace(
      v_def,
      'if st.status<>''active'' and input ? ''acceptingOrders'' and (input->>''acceptingOrders'')::boolean is true then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;',
      'if st.status<>''active'' and input ? ''acceptingOrders'' and (input->>''acceptingOrders'')::boolean is true then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;' || E'\n' ||
      ' if coalesce((st.profile_config->''features''->>''enableDineIn'')::boolean, true) = false and input ? ''acceptDineIn'' and (input->>''acceptDineIn'')::boolean is true then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;' || E'\n' ||
      ' if coalesce((st.profile_config->''features''->>''enableTakeaway'')::boolean, true) = false and input ? ''acceptTakeaway'' and (input->>''acceptTakeaway'')::boolean is true then return public.p2_fail(''INVALID_STATE_TRANSITION''); end if;'
    );
    execute v_def;
  end if;
end
$mig$;

-- Sync existing stores whose platform features disable dine-in or takeaway
update public.stores
set accept_dine_in = false
where coalesce((profile_config->'features'->>'enableDineIn')::boolean, true) = false
  and accept_dine_in = true;

update public.stores
set accept_takeaway = false
where coalesce((profile_config->'features'->>'enableTakeaway')::boolean, true) = false
  and accept_takeaway = true;

notify pgrst, 'reload schema';
commit;
