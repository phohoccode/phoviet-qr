-- Auto-Accept Dine-In, Per-Item / Station ("food" vs "drink") Fulfillment,
-- Inline Owner Queue Projections, and Zero-Touch KDS Real-time Fanout.
-- Preserves 100% of immutable financial snapshots (order_items, session_settlements, r01_owner_daily_revenue).

begin;
set local lock_timeout = '3s';

-- 1. Optional station hint on menu_categories + deterministic Vietnamese classifier
alter table public.menu_categories
  add column if not exists station text check (station in ('food', 'drink'));

create or replace function public.kds_unaccent_lower(val text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select btrim(translate(
    lower(coalesce(val, '')),
    'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ',
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
  ));
$$;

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
  if explicit_station in ('food', 'drink') then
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

-- 2. Additive fulfillment sidecar (leaves order_items 100% immutable for triggers & revenue)
create table if not exists public.order_item_fulfillments (
  order_item_id uuid primary key references public.order_items(id) on delete cascade,
  store_id uuid not null,
  order_id uuid not null,
  served_at timestamptz not null default clock_timestamp(),
  served_by uuid references auth.users(id) on delete restrict,
  foreign key (store_id, order_id) references public.orders(store_id, id) on delete restrict
);

create index if not exists order_item_fulfillments_order_idx
  on public.order_item_fulfillments(store_id, order_id);

alter table public.order_item_fulfillments enable row level security;
revoke all on public.order_item_fulfillments from public, anon, authenticated, service_role;
grant select, insert, delete on public.order_item_fulfillments to service_role;

-- 3. Enrich order line projection with station, categoryName, served, servedAt
create or replace function public.p5_unpaid_order_view(o public.orders)
returns jsonb
language sql
stable
set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'id', o.id,
    'storeId', o.store_id,
    'type', o.type,
    'tableSessionId', o.table_session_id,
    'table', jsonb_build_object('id', o.table_id, 'label', o.table_label_snapshot),
    'status', o.status,
    'statusLabel', case o.status
      when 'accepted' then 'Chờ làm'
      when 'preparing' then 'Đang làm'
      when 'ready' then 'Sẵn sàng'
      when 'completed' then 'Đã giao'
      else 'Đã hủy'
    end,
    'ticketNo', o.ticket_no,
    'serviceDate', o.service_date,
    'acceptedAt', o.accepted_at,
    'paymentStatus', 'unpaid',
    'fulfillmentStatus', case o.status
      when 'accepted' then 'awaiting_preparation'
      when 'completed' then 'served'
      else o.status
    end,
    'totalVnd', o.total_vnd,
    'itemCount', o.item_count,
    'createdAt', o.created_at,
    'updatedAt', o.updated_at,
    'version', o.version,
    'note', o.note,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'menuItemId', i.item_id,
        'name', i.name_snapshot,
        'variantId', i.variant_id,
        'variantName', i.variant_name_snapshot,
        'baseUnitPriceVnd', i.base_unit_price_vnd,
        'options', coalesce((
          select jsonb_agg(jsonb_build_object(
            'menuOptionId', x->>'menu_option_id',
            'name', x->>'name',
            'priceDeltaVnd', (x->>'price_delta_vnd')::bigint
          ) order by ordinal)
          from jsonb_array_elements(i.options_snapshot) with ordinality as opts(x, ordinal)
        ), '[]'::jsonb),
        'unitPriceVnd', i.unit_price_vnd,
        'quantity', i.qty,
        'lineTotalVnd', i.line_total_vnd,
        'note', i.note,
        'station', public.kds_resolve_station(mc.station, mc.name, i.name_snapshot),
        'categoryName', mc.name,
        'served', (o.status = 'completed' or f.order_item_id is not null),
        'servedAt', f.served_at
      ) order by i.ordinal)
      from public.order_items i
      left join public.menu_items mi on mi.id = i.item_id and mi.store_id = i.store_id
      left join public.menu_categories mc on mc.id = mi.category_id and mc.store_id = mi.store_id
      left join public.order_item_fulfillments f on f.order_item_id = i.id and f.store_id = i.store_id
      where i.order_id = o.id and i.store_id = o.store_id
    ), '[]'::jsonb),
    'payment', jsonb_build_object(
      'kind', 'table_session',
      'tableSessionId', o.table_session_id,
      'intentId', null,
      'intentStatus', null,
      'status', 'unpaid',
      'statusLabel', 'Chưa thanh toán',
      'amountVnd', o.total_vnd,
      'currency', 'VND',
      'updatedAt', o.updated_at,
      'reconciliationRequired', false
    )
  );
$$;

-- Helper for inline owner queue cards (lines + note + cancellation eligibility)
create or replace function public.owner_order_inline_extras(o public.orders)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  s public.table_sessions;
  lines_json jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id,
    'menuItemId', i.item_id,
    'name', i.name_snapshot,
    'variantId', i.variant_id,
    'variantName', i.variant_name_snapshot,
    'baseUnitPriceVnd', i.base_unit_price_vnd,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
        'menuOptionId', x->>'menu_option_id',
        'name', x->>'name',
        'priceDeltaVnd', (x->>'price_delta_vnd')::bigint
      ) order by ordinal)
      from jsonb_array_elements(i.options_snapshot) with ordinality as opts(x, ordinal)
    ), '[]'::jsonb),
    'unitPriceVnd', i.unit_price_vnd,
    'quantity', i.qty,
    'lineTotalVnd', i.line_total_vnd,
    'note', i.note,
    'station', public.kds_resolve_station(mc.station, mc.name, i.name_snapshot),
    'categoryName', mc.name,
    'served', (o.status = 'completed' or f.order_item_id is not null),
    'servedAt', f.served_at
  ) order by i.ordinal), '[]'::jsonb)
  into lines_json
  from public.order_items i
  left join public.menu_items mi on mi.id = i.item_id and mi.store_id = i.store_id
  left join public.menu_categories mc on mc.id = mi.category_id and mc.store_id = mi.store_id
  left join public.order_item_fulfillments f on f.order_item_id = i.id and f.store_id = i.store_id
  where i.order_id = o.id and i.store_id = o.store_id;

  if o.type = 'dine_in' then
    select * into s from public.table_sessions where id = o.table_session_id and store_id = o.store_id;
    return jsonb_build_object(
      'note', o.note,
      'lines', lines_json,
      'cancellation', public.p3_owner_order_cancelability(o, s)
    );
  end if;

  return jsonb_build_object(
    'note', o.note,
    'lines', lines_json
  );
end;
$$;

-- 4. Auto-Accept Dine-In Orders directly into 'preparing' (FIFO)
create or replace function public.p3_order_execute(action text, input jsonb)
returns jsonb
language plpgsql
set search_path to 'pg_catalog'
set lock_timeout to '3s'
as $function$
#variable_conflict use_variable
declare
 browser_hash text:=input->>'browserHash'; proof text:=input->>'grantProof'; cmd jsonb:=input->'command'; catalog jsonb;
 q public.qr_codes; t public.dining_tables; st public.stores; s public.table_sessions; o public.orders; r public.order_requests;
 item public.menu_items; opt public.menu_item_options; variant public.menu_item_variants; line jsonb; oid jsonb; opts jsonb; snapshots jsonb:='[]';
 access_result jsonb; result jsonb; fingerprint text; retry integer; qty integer; line_ordinal integer:=0;
 unit numeric; base numeric; line_total numeric; total numeric:=0; quantity integer:=0; accepted timestamptz; day date; ticket bigint;
begin
 cmd:=public.p3_normalize_command(cmd);
 if action not in('create','get') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if browser_hash is null or browser_hash !~ '^[a-f0-9]{64}$' or proof is null or proof !~ '^[a-f0-9]{64}$'
  or not exists(select 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp()) then return public.p2_fail('UNAUTHORIZED'); end if;
 if action='get' then
  select * into o from public.orders where id=(input->>'orderId')::uuid;
  if not found then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  if not exists(select 1 from public.table_sessions private_session join public.guest_access holder_cap on holder_cap.id=private_session.claimed_by_guest_access_id
    where private_session.id=o.table_session_id and holder_cap.scope_id=o.table_session_id and holder_cap.store_id=o.store_id and holder_cap.browser_context_hash=browser_hash
    and holder_cap.token_hash=encode(extensions.digest(proof||':'||o.table_session_id::text,'sha256'),'hex')) then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  select * into s from public.table_sessions where id=o.table_session_id and store_id=o.store_id for share;
  access_result:=public.p3_session_access(s,browser_hash,proof);
  if access_result ? 'error' then return access_result; end if;
  retry:=public.p2_rate('order-read:'||browser_hash||':'||o.id,60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  select * into o from public.orders where id=o.id for share;
  result:=public.p3_order_view(o);
  if coalesce((input->>'includePickup')::boolean,false) then
   result:=jsonb_build_object('order',result,'pickup',null);
  end if;
  return jsonb_build_object('data',result);
 end if;
 select * into q from public.qr_codes where public_code=cmd->>'qrCode';
 if not found then return public.p2_fail('INVALID_QR'); end if;
 fingerprint:=encode(extensions.digest(jsonb_build_object('operation','create_order','command',cmd-'clientRequestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended('order:'||q.store_id::text||':'||(cmd->>'clientRequestId'),0));
 select * into r from public.order_requests where store_id=q.store_id and client_request_id=(cmd->>'clientRequestId')::uuid;
 if found then
  if r.browser_context_hash<>browser_hash then return public.p2_fail('FORBIDDEN'); end if;
  select * into o from public.orders where id=r.order_id;
  select * into s from public.table_sessions where id=o.table_session_id and store_id=o.store_id for share;
  access_result:=public.p3_session_access(s,browser_hash,proof);
  if access_result ? 'error' then return access_result; end if;
  if r.guest_access_id<>(access_result->>'accessId')::uuid then return public.p2_fail('FORBIDDEN'); end if;
  if r.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',r.result_json);
 end if;
 select * into st from public.stores where id=q.store_id for no key update;
 if q.type='table' then
  select * into t from public.dining_tables where id=q.table_id and store_id=q.store_id and active for share;
  if not found then return public.p2_fail('INVALID_QR'); end if;
 end if;
 select * into q from public.qr_codes where id=q.id and store_id=st.id and active and retired_at is null for share;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 if q.type<>'table' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 select * into s from public.table_sessions where table_id=t.id and store_id=st.id and status in('open','checkout_pending') for update;
 access_result:=public.p3_session_access(s,browser_hash,proof);
 if access_result ? 'error' then return access_result; end if;
 if s.status<>'open' then return public.p2_fail('SESSION_CHECKOUT_PENDING'); end if;
 retry:=public.p2_rate('order-create:'||browser_hash||':'||st.id,10);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if not (st.accepting_orders and st.accept_dine_in) then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
 catalog:=public.p1_checkout_catalog(st.id,cmd->'items',true);
 for line in select value from jsonb_array_elements(cmd->'items') loop
  item:=jsonb_populate_record(null::public.menu_items,catalog->'items'->((line->>'menuItemId')::uuid::text));
  if item.id is null then return public.p2_fail('OUT_OF_STOCK'); end if;
  opts:='[]';
  if item.price_mode='variants' then
   if not (line ? 'variantId') or line->>'variantId' is null then return public.p2_fail('VARIANT_REQUIRED'); end if;
   variant:=jsonb_populate_record(null::public.menu_item_variants,catalog->'variants'->((line->>'variantId')::uuid::text));
   if variant.id is null or variant.menu_item_id<>item.id then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=variant.price_vnd; unit:=base;
  else
   if line ? 'variantId' and line->>'variantId' is not null then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=item.price_vnd; unit:=base;
  end if;
  qty:=(line->>'quantity')::integer;
  if qty not between 1 and 99 or jsonb_array_length(line->'optionIds')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
  for oid in select value from jsonb_array_elements(line->'optionIds') loop
   opt:=jsonb_populate_record(null::public.menu_item_options,catalog->'options'->((oid#>>'{}')::uuid::text));
   if opt.id is null or opt.item_id<>item.id or exists(select 1 from jsonb_array_elements(opts) x where x->>'menu_option_id'=opt.id::text) then return public.p2_fail('VALIDATION_ERROR'); end if;
   opts:=opts||jsonb_build_array(jsonb_build_object('menu_option_id',opt.id,'name',opt.name,'price_delta_vnd',opt.price_delta_vnd));
   unit:=unit+opt.price_delta_vnd;
  end loop;
  line_total:=unit*qty; total:=total+line_total; quantity:=quantity+qty; line_ordinal:=line_ordinal+1;
  if unit>9007199254740991 or line_total>9007199254740991 or total>9007199254740991 or line_ordinal>100 then return public.p2_fail('VALIDATION_ERROR'); end if;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('item_id',item.id,'name',item.name,'variant_id',case when item.price_mode='variants' then variant.id else null end,'variant_name',case when item.price_mode='variants' then variant.name else null end,'base',base,'options',opts,'unit',unit,'qty',qty,'total',line_total,'note',line->'note','ordinal',line_ordinal));
 end loop;
 if line_ordinal=0 then return public.p2_fail('VALIDATION_ERROR'); end if;
 if cmd->>'menuRevision'<>st.menu_revision::text then return public.p2_fail('PRICE_CHANGED'); end if;
 if s.claimed_by_guest_access_id is null then
  update public.table_sessions set claimed_by_guest_access_id=(access_result->>'accessId')::uuid,
   claimed_at=clock_timestamp(),claim_version=claim_version+1,version=version+1 where id=s.id returning * into s;
  insert into public.outbox_events(topic,aggregate_id,version,payload) values('table_session.updated',s.id,s.version,
   jsonb_build_object('aggregateId',s.id,'version',s.version,'type','table_session.updated'));
 end if;
 accepted:=clock_timestamp(); day:=public.p3_service_date(accepted,st.timezone);
 ticket:=public.p3_next_ticket(st.id,day);
 -- Auto-accept Dine-in straight into 'preparing' so it jumps onto Kitchen KDS in FIFO order
 insert into public.orders(store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note,created_at,updated_at)
 values(st.id,'dine_in',s.id,t.id,t.label,'preparing',(cmd->>'clientRequestId')::uuid,ticket,day,accepted,total::bigint,quantity,cmd->>'note',accepted,accepted) returning * into o;
 insert into public.order_items(store_id,order_id,ordinal,item_id,variant_id,variant_name_snapshot,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
 select st.id,o.id,(x->>'ordinal')::integer,(x->>'item_id')::uuid,(x->>'variant_id')::uuid,x->>'variant_name',x->>'name',(x->>'base')::bigint,x->'options',(x->>'unit')::bigint,(x->>'qty')::integer,(x->>'total')::bigint,x->>'note'
 from jsonb_array_elements(snapshots) x;
 result:=public.p3_order_view(o);
 insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
 values(st.id,o.client_request_id,browser_hash,(access_result->>'accessId')::uuid,o.id,fingerprint,result);
 insert into public.order_events(store_id,order_id,event_type,version)
 values(st.id,o.id,'order.created',1),(st.id,o.id,'order.accepted',1),(st.id,o.id,'order.preparing',1);
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
 select event_id,topic,o.id,1,jsonb_build_object('eventId',event_id,'aggregateId',o.id,'version',1,'type',topic)
 from (values('order.created'::text,gen_random_uuid()),('order.accepted'::text,gen_random_uuid()),('order.preparing'::text,gen_random_uuid())) events(topic,event_id);
 return jsonb_build_object('data',result);
end;
$function$;

-- 5. Owner Orders Execute: inline lines/notes/cancellation + 1-tap dine-in complete + serve_items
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
begin
 if action not in('list','claim','ready','complete','serve_items') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='list' then
  allowed:=case view_name when 'queue' then array['accepted','preparing','ready']
   when 'exceptions' then array['pending_payment','payment_exception','accepted','preparing','ready','completed'] when 'history' then array['completed','cancelled'] end;
  if allowed is null or page_size not between 1 and 50 or (status_filter is not null and not status_filter=any(allowed))
   or (type_filter is not null and type_filter not in('dine_in','takeaway')) then return public.p2_fail('VALIDATION_ERROR'); end if;
  retry:=public.p2_rate('owner:'||actor||':read',120);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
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
 perform 1 from public.stores where id=sid for no key update;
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
  if o.version<>(input->>'expectedVersion')::bigint or input->>'expectedVersion' is null
   or (action='ready' and o.status<>'preparing')
   or (action='complete' and (o.status not in('accepted','preparing','ready') or (input->>'type') is distinct from 'dine_in' or o.type<>'dine_in')) then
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

-- 6. Owner Orders Delta Sync: include inline lines, notes, and cancellation eligibility
create or replace function public.p02_owner_orders_sync(input jsonb)
returns jsonb
language plpgsql
set search_path to 'pg_catalog'
set lock_timeout to '3s'
as $function$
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
 with store_orders as materialized (
  select o as ord, o.id, o.type, o.status, o.service_date, o.ticket_no, o.created_at,
   i.id as intent_id, i.status as intent_status, i.expires_at, i.needs_reconciliation, i.amount_vnd as intent_amount,
   coalesce(i.status='exception' or (i.status='succeeded' and i.needs_reconciliation),false) as held
  from public.orders o
  left join public.payment_intents i on i.store_id=o.store_id and i.order_id=o.id and o.type='takeaway'
  where o.store_id=sid
 ), matching as materialized (
  select x.* from store_orders x where x.status=any(allowed)
   and (view_name='history' or (view_name='queue' and not x.held)
    or (view_name='exceptions' and (x.status in('pending_payment','payment_exception') or x.held)))
   and (status_filter is null or x.status=status_filter) and (type_filter is null or x.type=type_filter)
 ), known as materialized (
  select (entry->>0)::uuid id,entry->>1 revision from jsonb_array_elements(input->'known') entry
 ), window_orders as materialized (
  select x.* from matching x
  where case when view_name='queue' then
   (x.service_date,x.ticket_no,x.id)<=((anchor->>'day')::date,(anchor->>'ticket')::bigint,(anchor->>'id')::uuid)
   else (x.created_at,x.id)>=((anchor->>'createdAt')::timestamptz,(anchor->>'id')::uuid) end
 ), payment_context as materialized (
  select x.id,x.ord,x.type,x.status,x.service_date,x.ticket_no,x.created_at,x.intent_status,x.held,
   public.p5_unpaid_order_summary(x.ord) as base,
   settlement.id is not null as session_paid,
   (x.ord).order_source='owner_assisted' and receipt.id is not null and x.intent_id is null as owner_cash,
   (x.ord).order_source='guest_qr' and receipt.id is not null and x.intent_status='succeeded'
    and x.intent_amount=(x.ord).total_vnd and bank.id is null as guest_cash,
   cash.order_id is not null as cash_requested,
   x.status='pending_payment' and x.intent_status='pending'
    and x.expires_at>clock_timestamp() and not x.needs_reconciliation as can_use_cash
  from window_orders x
  left join public.session_settlements settlement on x.type='dine_in' and settlement.table_session_id=(x.ord).table_session_id
   and settlement.status='succeeded'
  left join public.cash_receipts receipt on x.type='takeaway' and receipt.store_id=sid and receipt.order_id=x.id
   and receipt.amount_vnd=(x.ord).total_vnd
  left join public.payments bank on bank.intent_id=x.intent_id
  left join public.takeaway_cash_requests cash on x.type='takeaway' and cash.order_id=x.id
 ), window_rows as materialized (
  select x.id,x.service_date,x.ticket_no,x.created_at,(x.base||case
   when x.type='dine_in' then case when x.session_paid then '{"paymentStatus":"paid"}'::jsonb else '{}'::jsonb end
   when x.owner_cash then jsonb_build_object('table',null,'paymentStatus','paid','paymentReviewRequired',false,
    'orderSource','owner_assisted','paymentMethod','cash',
    'fulfillmentStatus',case when x.status='completed' then 'collected' else x.base->>'fulfillmentStatus' end)
   else jsonb_build_object('table',null,'paymentReviewRequired',x.held,
    'paymentStatus',case x.intent_status when 'succeeded' then 'paid' else x.intent_status end,
    'statusLabel',case x.status when 'pending_payment' then 'Chờ thanh toán'
     when 'payment_exception' then 'Cần đối soát thanh toán' else x.base->>'statusLabel' end,
    'paymentMethod',case when x.guest_cash then 'cash' else 'payos' end,
    'cashPaymentRequested',x.cash_requested,'canRequestCash',x.can_use_cash,'canConfirmCash',x.can_use_cash,
    'fulfillmentStatus',case when x.status in ('pending_payment','payment_exception') then 'awaiting_preparation'
     when x.status='completed' then 'collected' else x.base->>'fulfillmentStatus' end)
  end || public.owner_order_inline_extras(x.ord)) as summary from payment_context x
 ), revisions as materialized (
  select w.*,md5(w.summary::text) revision from window_rows w
 ), metadata as materialized (
  select (select count(*) from matching) total,
   jsonb_build_object('accepted',count(*) filter(where x.status='accepted' and not x.held),
    'preparing',count(*) filter(where x.status='preparing' and not x.held),
    'ready',count(*) filter(where x.status='ready' and not x.held),
    'paymentException',count(*) filter(where x.status='payment_exception' or x.held)) as counts
   from store_orders x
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
  'detail',(select public.c01_owner_order_view(x) from public.orders x where x.store_id=sid and x.id=(input->>'orderId')::uuid),
  'hasMore',exists(select 1 from matching x where case when view_name='queue' then
    (x.service_date,x.ticket_no,x.id)>((anchor->>'day')::date,(anchor->>'ticket')::bigint,(anchor->>'id')::uuid)
    else (x.created_at,x.id)<((anchor->>'createdAt')::timestamptz,(anchor->>'id')::uuid) end),
  'deltaAfter',case when (select count(*) from numbered)>50 then
   (select case when view_name='queue' then jsonb_build_object('day',service_date,'ticket',ticket_no,'id',id)
    else jsonb_build_object('createdAt',created_at,'id',id) end from numbered where n=50) else null end) into result from metadata m;
 return jsonb_build_object('data',result);
end;
$function$;

-- 7. Table Session Settlement: support completeOutstanding=true so cashier "Thanh toán" auto-hides Kitchen tickets
create or replace function public.p5_ordering_session_execute(action text, input jsonb)
returns jsonb
language plpgsql
set search_path to 'pg_catalog'
set lock_timeout to '3s'
as $function$
#variable_conflict use_variable
declare target uuid:=(input->>'sessionId')::uuid; sid uuid:=(input->>'storeId')::uuid;
 actor uuid:=(input->>'ownerId')::uuid; command uuid:=(input->>'requestId')::uuid;
 s public.table_sessions; op public.operation_requests; p public.session_settlements; c public.session_checkout_snapshots;
 o public.orders; bill jsonb; result jsonb; fingerprint text; access_result jsonb; before_status text;
 retry integer; topic text; event_uuid uuid;
begin
 if action='guest_bill' then
  select ts.* into s from public.table_sessions ts join public.qr_codes q on q.table_id=ts.table_id and q.store_id=ts.store_id
   join public.dining_tables t on t.id=ts.table_id and t.store_id=ts.store_id
   join public.guest_access g on g.scope_id=ts.id and g.store_id=ts.store_id
  where q.public_code=input->>'qrCode' and q.type='table' and q.active and q.retired_at is null and t.active
   and ts.status in('open','checkout_pending') and g.browser_context_hash=input->>'browserHash'
   and g.token_hash=encode(extensions.digest((input->>'grantProof')||':'||ts.id::text,'sha256'),'hex') for share of ts;
  if not found then return public.p2_fail('SESSION_REQUIRED'); end if;
  access_result:=public.p3_session_access(s,input->>'browserHash',input->>'grantProof');
  if access_result ? 'error' then return access_result; end if;
  retry:=public.p2_rate('session-bill:'||(input->>'browserHash')||':'||s.id,60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  return jsonb_build_object('data',public.p5_session_bill(s.id));
 end if;
 if action not in('owner_bill','begin_checkout','cancel_checkout','confirm_received') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if actor is null or not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='owner_bill' then
  select * into s from public.table_sessions where id=target and store_id=sid for share;
  if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  retry:=public.p2_rate('owner:'||actor||':read',120);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  return jsonb_build_object('data',public.p5_session_bill(s.id));
 end if;
 if command is null or target is null or input->>'expectedVersion' is null then return public.p2_fail('VALIDATION_ERROR'); end if;
 if action in('begin_checkout','confirm_received') and coalesce(input->>'expectedBillVersion','') !~ '^[a-f0-9]{32}$' then return public.p2_fail('VALIDATION_ERROR'); end if;
 if action='confirm_received' and (coalesce(input->>'paymentMethod','') not in('cash','bank_transfer') or input->'receivedConfirmed' is distinct from 'true'::jsonb) then return public.p2_fail('VALIDATION_ERROR'); end if;
 fingerprint:=encode(extensions.digest(jsonb_build_object('action',action,'body',input-'storeId'-'ownerId'-'requestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
 select * into op from public.operation_requests r where r.store_id=sid and r.request_id=command;
 if found then
  if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
  if op.operation<>'session.'||action or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',op.result_json);
 end if;
 retry:=public.p2_rate('owner:'||actor||':write',30);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 perform 1 from public.stores where id=sid for no key update;
 select * into s from public.table_sessions where id=target and store_id=sid for update;
 if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if s.status='closed' or s.version<>(input->>'expectedVersion')::bigint then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 perform 1 from public.orders x where x.table_session_id=s.id and x.store_id=sid order by x.id for update;
 bill:=public.p5_session_bill(s.id); before_status:=s.status;
 if action in('begin_checkout','confirm_received') and input->>'expectedBillVersion' is distinct from bill->>'billVersion' then return public.p2_fail('BILL_CHANGED'); end if;
 if action='begin_checkout' then
  if s.status<>'open' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  update public.table_sessions set status='checkout_pending' where id=s.id returning * into s;
  bill:=public.p5_session_bill(s.id);
  insert into public.session_checkout_snapshots(store_id,table_session_id,session_version,bill_version,total_vnd,bill,actor_id,request_id)
   values(sid,s.id,s.version,bill->>'billVersion',(bill->>'totalVnd')::bigint,bill,actor,command);
  bill:=public.p5_session_bill(s.id);
 elsif action='cancel_checkout' then
  if s.status<>'checkout_pending' or public.p5_session_paid(s.id) then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  update public.table_sessions set status='open' where id=s.id returning * into s;
  bill:=public.p5_session_bill(s.id);
 else
  if s.status<>'checkout_pending' or public.p5_session_paid(s.id) then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  if (bill->>'outstandingOrders')::bigint>0 then
   if input->'completeOutstanding'='true'::jsonb then
    insert into public.order_item_fulfillments(order_item_id,store_id,order_id,served_by)
     select i.id,sid,x.id,actor
     from public.orders x join public.order_items i on i.order_id=x.id and i.store_id=x.store_id
     where x.table_session_id=s.id and x.store_id=sid and x.type='dine_in' and x.status in('accepted','preparing','ready')
     on conflict(order_item_id) do nothing;
    for o in select * from public.orders where table_session_id=s.id and store_id=sid and type='dine_in' and status in('accepted','preparing','ready') order by id loop
     event_uuid:=gen_random_uuid();
     before_status:=o.status;
     update public.orders set status='completed' where id=o.id returning * into o;
     insert into public.order_events(id,store_id,order_id,event_type,version,actor_id,before_state,after_state)
      values(event_uuid,sid,o.id,'order.completed',o.version,actor,
       jsonb_build_object('status',before_status,'version',o.version-1),
       jsonb_build_object('status','completed','version',o.version));
     insert into public.outbox_events(id,topic,aggregate_id,version,payload)
      values(event_uuid,'order.completed',o.id,o.version,jsonb_build_object('eventId',event_uuid,'aggregateId',o.id,'version',o.version,'type','order.completed'));
    end loop;
    before_status:=s.status;
    bill:=public.p5_session_bill(s.id);
   else
    return public.p2_fail('SESSION_ORDERS_OUTSTANDING');
   end if;
  end if;
  select * into c from public.session_checkout_snapshots where table_session_id=s.id and session_version=s.version and store_id=sid;
  if not found or c.bill_version is distinct from bill->>'billVersion' or c.total_vnd<>(bill->>'totalVnd')::bigint then return public.p2_fail('BILL_CHANGED'); end if;
  insert into public.session_settlements(store_id,table_session_id,checkout_id,total_vnd,bill_version,payment_method,received_confirmed,actor_id,request_id)
   values(sid,s.id,c.id,c.total_vnd,c.bill_version,input->>'paymentMethod',true,actor,command) returning * into p;
  update public.table_sessions set version=version+1 where id=s.id returning * into s;
  for o in update public.orders set status=status where table_session_id=s.id and store_id=sid returning * loop
   perform public.p4_emit(o,'order.payment_updated');
  end loop;
  bill:=public.p5_session_bill(s.id);
 end if;
 insert into public.session_settlement_audit_log(store_id,table_session_id,actor_id,action,request_id,before_status,after_status,session_version,bill_version,total_vnd)
  values(sid,s.id,actor,action,command,before_status,s.status,s.version,bill->>'billVersion',(bill->>'totalVnd')::bigint);
 topic:='table_session.updated';
 event_uuid:=gen_random_uuid();
 insert into public.outbox_events(id,topic,aggregate_id,version,payload) values(event_uuid,topic,s.id,s.version,
  jsonb_build_object('eventId',event_uuid,'aggregateId',s.id,'version',s.version,'type',topic));
 result:=jsonb_build_object('detail',jsonb_build_object('table',bill->'table','session',bill->'session','orders',
  coalesce((select jsonb_agg(value-'lines'-'payment'-'note') from jsonb_array_elements(bill->'orders')),'[]'::jsonb)),
  'bill',bill,'settlement',case when p.id is null then null else jsonb_build_object('id',p.id,'tableSessionId',s.id,
   'totalVnd',p.total_vnd,'paymentMethod',p.payment_method,'status','succeeded','settledAt',p.settled_at) end);
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
  values(sid,command,actor,'session.'||action,fingerprint,result);
 return jsonb_build_object('data',result);
end;
$function$;

-- 8. Zero-Touch KDS Snapshot: filter out served lines & closed sessions, attach station per line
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

  with scope as materialized (
    select public.kds_b01_store() as store_id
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
  select jsonb_build_object('storeId', s.store_id, 'orders', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'ticketNo', a.ticket_no, 'serviceDate', a.service_date, 'type', a.type,
      'tableLabel', a.table_label_snapshot, 'claimedAt', c.claimed_at, 'status', a.status, 'note', a.note,
      'lines', l.items
    ) order by coalesce(c.claimed_at, a.accepted_at), a.service_date, a.ticket_no, a.id)
    from active a
    join lines l on l.order_id = a.id
    left join claims c on c.id = a.id
  ), '[]'::jsonb))
  into result from scope s where s.store_id = sid;
  if not found then return public.p2_fail('FORBIDDEN'); end if;
  return jsonb_build_object('data', result);
end;
$$;

-- 9. Realtime Publisher: fanout order.items_served, order.completed, order.payment_updated, table_session.closed to kitchen:<storeId>
create or replace function public.realtime_publish_batch(batch_size integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
set lock_timeout = '200ms'
as $$
declare
  e public.outbox_events;
  sid uuid;
  kind text;
  envelope jsonb;
  sent integer := 0;
  failed integer := 0;
  skipped integer := 0;
  configured public.realtime_delivery_config;
begin
  if batch_size not between 1 and 500 then raise invalid_parameter_value; end if;
  select * into configured from public.realtime_delivery_config where singleton;
  if not configured.owner_enabled then return jsonb_build_object('enabled', false, 'published', 0); end if;

  for e in
    select * from public.outbox_events
    where published_at is null and skipped_at is null and next_attempt_at <= clock_timestamp()
    order by next_attempt_at, created_at, id
    limit batch_size
    for update skip locked
  loop
    begin
      sid := null;
      kind := null;
      if e.topic in (
        'order.created', 'order.accepted', 'order.preparing', 'order.items_served',
        'order.ready', 'order.completed', 'order.cancelled', 'order.payment_updated',
        'payment.exception', 'payment.review_required', 'payment.expired',
        'payment.instructions', 'pickup.issued'
      ) then
        kind := 'order';
        select store_id into sid from public.orders where id = e.aggregate_id;
      elsif e.topic = 'payment.updated' then
        kind := 'payment_intent';
        select store_id into sid from public.payment_intents where id = e.aggregate_id;
      elsif e.topic in ('table_session.opened', 'table_session.updated', 'table_session.closed', 'table_session.receipt_ready') then
        kind := 'table_session';
        select store_id into sid from public.table_sessions where id = e.aggregate_id;
      elsif e.topic in ('menu.updated', 'store.updated', 'qr.updated') then
        kind := case when e.topic = 'menu.updated' then 'menu' else 'store' end;
        select id into sid from public.stores where id = e.aggregate_id;
      end if;

      if sid is null or e.created_at < configured.installed_at then
        update public.outbox_events
        set skipped_at = clock_timestamp(),
            publication_error = case when e.created_at < configured.installed_at then 'HISTORICAL' else 'UNROUTABLE' end
        where id = e.id;
        skipped := skipped + 1;
        continue;
      end if;

      envelope := jsonb_build_object(
        'eventId', e.id,
        'type', e.topic,
        'aggregateId', e.aggregate_id,
        'aggregateType', kind,
        'version', e.version,
        'occurredAt', e.created_at
      );

      insert into realtime.messages(id, topic, extension, event, private, payload)
      values (gen_random_uuid(), 'owner:' || sid, 'broadcast', 'invalidation', true, envelope);

      if e.topic in (
        'order.preparing', 'order.items_served', 'order.ready',
        'order.completed', 'order.payment_updated', 'table_session.closed'
      ) or (
        e.topic = 'order.cancelled' and exists (
          select 1 from public.order_events a
          where a.id = e.id and a.store_id = sid and a.before_state->>'status' in ('accepted', 'preparing', 'ready')
        )
      ) then
        insert into realtime.messages(id, topic, extension, event, private, payload)
        values (gen_random_uuid(), 'kitchen:' || sid, 'broadcast', 'invalidation', true, envelope);
      end if;

      update public.outbox_events
      set published_at = clock_timestamp(),
          attempt_count = attempt_count + 1,
          publication_error = null
      where id = e.id;
      sent := sent + 1;
    exception when others then
      update public.outbox_events
      set attempt_count = least(attempt_count + 1, 1000000),
          publication_error = 'PUBLISH_FAILED',
          next_attempt_at = clock_timestamp() + make_interval(secs => least(300, power(2, least(e.attempt_count, 8))::integer))
      where id = e.id;
      failed := failed + 1;
    end;
  end loop;

  return jsonb_build_object('enabled', true, 'published', sent, 'failed', failed, 'skipped', skipped);
end;
$$;

revoke all on function
  public.kds_unaccent_lower(text),
  public.kds_resolve_station(text, text, text),
  public.owner_order_inline_extras(public.orders),
  public.p5_unpaid_order_view(public.orders),
  public.p3_order_execute(text, jsonb),
  public.p3_owner_orders_execute(text, jsonb),
  public.p02_owner_orders_sync(jsonb),
  public.p5_ordering_session_execute(text, jsonb),
  public.realtime_publish_batch(integer)
from public, anon, authenticated;

grant execute on function
  public.kds_unaccent_lower(text),
  public.kds_resolve_station(text, text, text),
  public.owner_order_inline_extras(public.orders),
  public.p5_unpaid_order_view(public.orders),
  public.p3_order_execute(text, jsonb),
  public.p3_owner_orders_execute(text, jsonb),
  public.p02_owner_orders_sync(jsonb),
  public.p5_ordering_session_execute(text, jsonb),
  public.realtime_publish_batch(integer)
to service_role;

revoke all on function public.kds_b01_execute(text) from public, anon, authenticated, service_role;
grant execute on function public.kds_b01_execute(text) to authenticated;

notify pgrst, 'reload schema';
commit;
