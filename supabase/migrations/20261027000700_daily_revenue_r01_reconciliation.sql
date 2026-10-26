begin;
create or replace function public.r01_owner_daily_revenue(input jsonb)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog
as $$
declare
  sid uuid := (input->>'storeId')::uuid;
  actor uuid := (input->>'ownerId')::uuid;
  requested text := nullif(input->>'businessDate','');
  requested_channel text := upper(nullif(input->>'channel',''));
  day date;
  tz text;
  start_at timestamptz;
  end_at timestamptz;
  net_collected bigint;
  gross_sales bigint;
  attributed bigint;
  unallocated bigint;
  paid_orders bigint;
  paid_sessions bigint;
  quantity_sold bigint;
  categories jsonb;
  channels jsonb;
  methods jsonb;
  warnings jsonb := jsonb_build_array(
    'refundSupport=false: no refund ledger exists in the current schema',
    'category attribution joins the current menu category because order_items has no category snapshot',
    'discounts, tax, service fees and tips are not represented by the current payment authorities'
  );
begin
  if sid is null or actor is null
     or not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then
    return jsonb_build_object('error','FORBIDDEN');
  end if;
  if requested_channel is not null and requested_channel not in('DINE_IN','TAKEAWAY') then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end if;
  if requested is not null and requested !~ '^\d{4}-\d{2}-\d{2}$' then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end if;
  select s.timezone into tz from public.stores s where s.id=sid;
  if tz is null then return jsonb_build_object('error','RESOURCE_NOT_FOUND'); end if;
  begin
    day:=coalesce(requested::date,(clock_timestamp() at time zone tz)::date);
  exception when others then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end;
  if requested is not null and to_char(day,'YYYY-MM-DD')<>requested then
    return jsonb_build_object('error','VALIDATION_ERROR');
  end if;
  start_at:=(day::text||' 00:00:00')::timestamp at time zone tz;
  end_at:=((day+1)::text||' 00:00:00')::timestamp at time zone tz;

  drop table if exists pg_temp.r01_tx;
  drop table if exists pg_temp.r01_lines;
  create temporary table r01_tx(
    tx_id uuid primary key, store_id uuid not null, channel text not null,
    payment_method text not null, amount_vnd bigint not null,
    occurred_at timestamptz not null, session_id uuid, order_id uuid
  ) on commit drop;
  create temporary table r01_lines(
    tx_id uuid not null, channel text not null, order_id uuid not null,
    line_id uuid not null, category_id uuid, category_name text,
    quantity bigint not null, line_total_vnd bigint not null
  ) on commit drop;

  insert into pg_temp.r01_tx(tx_id,store_id,channel,payment_method,amount_vnd,occurred_at,session_id,order_id)
  select p.id,o.store_id,'TAKEAWAY',upper(coalesce(i.provider,'PAYMENT')),
         p.amount_vnd,p.paid_at,null,o.id
  from public.payments p
  join public.payment_intents i on i.id=p.intent_id and i.store_id=p.store_id and i.status='succeeded'
  join public.orders o on o.id=i.order_id and o.store_id=i.store_id and o.type='takeaway'
  where p.store_id=sid and p.paid_at>=start_at and p.paid_at<end_at
    and (requested_channel is null or requested_channel='TAKEAWAY')
  on conflict do nothing;

  insert into pg_temp.r01_tx(tx_id,store_id,channel,payment_method,amount_vnd,occurred_at,session_id,order_id)
  select s.id,s.store_id,'DINE_IN',upper(s.payment_method),s.total_vnd,s.settled_at,s.table_session_id,null
  from public.session_settlements s
  where s.store_id=sid and s.status='succeeded' and s.settled_at>=start_at and s.settled_at<end_at
    and (requested_channel is null or requested_channel='DINE_IN')
  on conflict do nothing;

  insert into pg_temp.r01_lines(tx_id,channel,order_id,line_id,category_id,category_name,quantity,line_total_vnd)
  select t.tx_id,t.channel,o.id,i.id,c.id,c.name,i.qty,i.line_total_vnd
  from pg_temp.r01_tx t
  join public.orders o on o.store_id=t.store_id
    and ((t.channel='TAKEAWAY' and o.id=t.order_id) or (t.channel='DINE_IN' and o.table_session_id=t.session_id))
    and o.type=case when t.channel='TAKEAWAY' then 'takeaway' else 'dine_in' end
    and o.status<>'cancelled'
  join public.order_items i on i.store_id=o.store_id and i.order_id=o.id
  left join public.menu_items mi on mi.store_id=i.store_id and mi.id=i.item_id
  left join public.menu_categories c on c.store_id=mi.store_id and c.id=mi.category_id;

  select coalesce(sum(amount_vnd),0) into net_collected from pg_temp.r01_tx;
  select count(distinct coalesce(l.order_id,t.order_id)) filter(where coalesce(l.order_id,t.order_id) is not null),count(distinct t.session_id) filter(where t.channel='DINE_IN')
    into paid_orders,paid_sessions from pg_temp.r01_tx t left join pg_temp.r01_lines l on l.tx_id=t.tx_id;
  select coalesce(sum(line_total_vnd),0),coalesce(sum(quantity),0) into gross_sales,quantity_sold from pg_temp.r01_lines;
  attributed:=gross_sales;
  unallocated:=net_collected-attributed;
  if unallocated<>0 then warnings:=warnings||jsonb_build_array('unallocated_adjustments_nonzero'); end if;
  if exists(select 1 from pg_temp.r01_lines where category_id is null) then warnings:=warnings||jsonb_build_array('missing_category_attribution'); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'categoryId',category_id,'categoryName',coalesce(category_name,'Chưa phân loại'),
    'quantity',q.quantity,'grossItemSales',q.gross_sales,'attributedNet',q.attributed_net
  ) order by coalesce(category_name,'Chưa phân loại'),category_id),'[]'::jsonb) into categories
  from (select category_id,category_name,sum(quantity)::bigint quantity,sum(line_total_vnd)::bigint gross_sales,sum(line_total_vnd)::bigint attributed_net
        from pg_temp.r01_lines group by category_id,category_name) q;

  select coalesce(jsonb_agg(jsonb_build_object('channel',q.channel,'netCollected',q.net_collected,'paidOrderCount',q.paid_order_count,'grossItemSales',q.gross_item_sales,'quantitySold',q.quantity_sold) order by q.channel),'[]'::jsonb) into channels
  from (select z.channel,sum(z.amount_vnd)::bigint net_collected,sum(z.paid_order_count)::bigint paid_order_count,sum(z.gross_item_sales)::bigint gross_item_sales,sum(z.quantity_sold)::bigint quantity_sold
        from (select t.channel,t.tx_id,t.amount_vnd,count(distinct coalesce(l.order_id,t.order_id)) filter(where coalesce(l.order_id,t.order_id) is not null)::bigint paid_order_count,
                    coalesce(sum(l.line_total_vnd),0)::bigint gross_item_sales,coalesce(sum(l.quantity),0)::bigint quantity_sold
              from pg_temp.r01_tx t left join pg_temp.r01_lines l on l.tx_id=t.tx_id group by t.channel,t.tx_id,t.amount_vnd) z
        group by z.channel) q;
  select coalesce(jsonb_agg(jsonb_build_object('method',q.payment_method,'netCollected',q.net_collected,'paidOrderCount',q.paid_order_count) order by q.payment_method),'[]'::jsonb) into methods
  from (select t.payment_method,sum(t.amount_vnd)::bigint net_collected,count(distinct coalesce(l.order_id,t.order_id)) filter(where coalesce(l.order_id,t.order_id) is not null)::bigint paid_order_count
        from pg_temp.r01_tx t left join pg_temp.r01_lines l on l.tx_id=t.tx_id group by t.payment_method) q;

  return jsonb_build_object('data',jsonb_build_object(
    'businessDate',day,'timezone',tz,'currency','VND','generatedAt',clock_timestamp(),
    'sourceOfTruth','payments.paid_at and session_settlements.settled_at',
    'totals',jsonb_build_object('grossItemSales',gross_sales,'netCollected',net_collected,'attributedCategoryNet',attributed,
      'unallocatedAdjustments',unallocated,'paidOrderCount',paid_orders,'paidSessionCount',paid_sessions,'quantitySold',quantity_sold),
    'categories',categories,'channels',channels,'paymentMethods',methods,
    'reconciliation',jsonb_build_object('difference',net_collected-(attributed+unallocated),'warnings',warnings,'refundSupport',false,'unallocatedAdjustments',unallocated)
  ));
end; $$;
revoke all on function public.r01_owner_daily_revenue(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.r01_owner_daily_revenue(jsonb) to service_role;
commit;
