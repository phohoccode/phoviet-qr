-- MENU VARIANTS I01 additive migration.
begin;
alter table public.menu_items add column price_mode text not null default 'single' check(price_mode in ('single','variants'));
create table public.menu_item_variants (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.stores(id) on delete restrict,
 menu_item_id uuid not null,
 name text not null check(char_length(btrim(name)) between 1 and 120),
 price_vnd bigint not null check(price_vnd between 0 and 9007199254740991),
 sort_order integer not null default 0,
 is_default boolean not null default false,
 is_active boolean not null default true,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 unique(store_id,id),
 constraint menu_item_variants_item_fk foreign key(store_id,menu_item_id) references public.menu_items(store_id,id) on delete restrict
);
create unique index menu_variant_name_key on public.menu_item_variants(store_id,menu_item_id,lower(btrim(name)));
create unique index menu_variant_default_key on public.menu_item_variants(store_id,menu_item_id) where is_active and is_default;
create index menu_variant_item_public on public.menu_item_variants(store_id,menu_item_id,is_active,sort_order);
alter table public.order_items add column variant_id uuid, add column variant_name_snapshot text;
alter table public.order_items add constraint order_items_variant_scope_fk foreign key(store_id,variant_id)
  references public.menu_item_variants(store_id,id) on delete restrict;
alter table public.order_items add constraint order_items_variant_name_check
  check(variant_id is null or char_length(btrim(variant_name_snapshot)) between 1 and 120);
alter table public.menu_item_variants enable row level security;
revoke all on public.menu_item_variants from public,anon,authenticated,service_role;
grant select,insert,update on public.menu_item_variants to service_role;
create or replace function public.p3_normalize_command(command jsonb) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select jsonb_set(command,'{items}',coalesce((select jsonb_agg(case when x ? 'variantId' then x else x||'{"variantId":null}'::jsonb end order by ord) from jsonb_array_elements(command->'items') with ordinality as rows(x,ord)),'[]'::jsonb));
$$;
create or replace function public.menu_variant_touch() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='UPDATE' and (new.id<>old.id or new.store_id<>old.store_id or new.menu_item_id<>old.menu_item_id) then raise check_violation using message='Immutable variant scope'; end if;
 if tg_op='UPDATE' then new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond'); end if;
 return new;
end; $$;
create trigger menu_variant_touch before update on public.menu_item_variants for each row execute function public.menu_variant_touch();
create or replace function public.menu_variant_mode_guard() returns trigger language plpgsql set search_path=pg_catalog as $$
declare target uuid;
begin
 if tg_table_name='menu_items' then target:=coalesce(new.id,old.id);
 else target:=coalesce(new.menu_item_id,old.menu_item_id); end if;
 if exists(select 1 from public.menu_items i where i.id=target and i.price_mode='variants'
   and not exists(select 1 from public.menu_item_variants v where v.menu_item_id=i.id and v.store_id=i.store_id and v.is_active)) then
   raise check_violation using message='Variant priced item requires one active variant';
 end if;
 return null;
end; $$;
create constraint trigger menu_item_variant_mode_guard after insert or update on public.menu_items deferrable initially deferred for each row execute function public.menu_variant_mode_guard();
create constraint trigger menu_variant_item_mode_guard after insert or update or delete on public.menu_item_variants deferrable initially deferred for each row execute function public.menu_variant_mode_guard();
create or replace function public.menu_item_view(i public.menu_items,owner_view boolean) returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',i.id,'categoryId',i.category_id,'name',i.name,'description',i.description,
  'priceVnd',coalesce((select v.price_vnd from public.menu_item_variants v where v.store_id=i.store_id and v.menu_item_id=i.id and v.is_active and v.is_default),i.price_vnd),'priceMode',i.price_mode,
  'imageUrl',i.image_url,'available',i.available,'updatedAt',i.updated_at,
  'variants',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'priceVnd',v.price_vnd,'isDefault',v.is_default,'isActive',v.is_active,'sortOrder',v.sort_order) order by v.sort_order,v.name,v.id)
    from public.menu_item_variants v where v.store_id=i.store_id and v.menu_item_id=i.id and (owner_view or v.is_active)),'[]'::jsonb),
  'options',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'priceDeltaVnd',o.price_delta_vnd,'available',o.active) order by o.sort_order,o.name,o.id)
   from public.menu_item_options o where o.item_id=i.id and o.store_id=i.store_id and (owner_view or o.active)),'[]'::jsonb))
  ||case when owner_view then jsonb_build_object('active',i.active) else '{}'::jsonb end;
$$;

create or replace function public.p2_menu_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog as $$
#variable_conflict use_variable
declare
 sid uuid; actor uuid; entity uuid; command uuid; fingerprint text; op public.operation_requests;
 i public.menu_items; c public.menu_categories; v public.menu_item_variants; result jsonb; resolved jsonb; option_row jsonb; variant_row jsonb; mode text;
 ordinal bigint; rate integer; event_id uuid; store_version bigint;
begin
 if action='public' then
  -- Reuse P2-C01 QR/activity/browser/rate checks under the same DB transaction.
  resolved:=public.p2_execute('resolve',input);
  if resolved ? 'error' then return resolved; end if;
  sid:=(resolved->'data'->'store'->>'id')::uuid;
  return jsonb_build_object('data',public.menu_snapshot(sid,false,false));
 end if;
 if action not in ('owner','category_list','create_category','patch_category','create_item','patch_item') then return public.p2_fail('VALIDATION_ERROR'); end if;
 sid:=(input->>'storeId')::uuid; actor:=(input->>'ownerId')::uuid;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action in ('owner','category_list') then
  rate:=public.p2_rate('owner:'||actor||':read',120);
  if rate>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',rate); end if;
  if action='owner' then return jsonb_build_object('data',public.menu_snapshot(sid,true,coalesce((input->>'includeInactive')::boolean,true))); end if;
  select coalesce(jsonb_agg(public.menu_category_view(x) order by x.sort_order,x.name,x.id),'[]'::jsonb) into result from public.menu_categories x where x.store_id=sid;
  return jsonb_build_object('data',result);
 end if;
 command:=(input->>'requestId')::uuid;
 fingerprint:=encode(extensions.digest((jsonb_build_object('action',action)|| (input-'ownerId'-'storeId'-'requestId'))::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
 select * into op from public.operation_requests r where r.store_id=sid and r.request_id=command;
 if found then
  if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
  if op.operation<>'menu.'||action or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',op.result_json);
 end if;
 rate:=public.p2_rate('owner:'||actor||':write',30);
 if rate>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',rate); end if;
 perform 1 from public.stores where id=sid for update;
 -- Recheck scope after acquiring the admission lock.
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action like '%category' then
  if action='patch_category' then
   select * into c from public.menu_categories where store_id=sid and id=(input->>'id')::uuid for update;
   if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
   if c.updated_at<>(input->>'expectedUpdatedAt')::timestamptz then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  end if;
  if input ? 'name' and exists(select 1 from public.menu_categories where store_id=sid and lower(btrim(name))=lower(btrim(input->>'name')) and id is distinct from c.id) then return public.p2_fail('VALIDATION_ERROR'); end if;
  if action='create_category' then
   insert into public.menu_categories(store_id,name,sort_order,active) values(sid,btrim(input->>'name'),(input->>'sortOrder')::integer,(input->>'active')::boolean) returning * into c;
  else
   update public.menu_categories set name=case when input ? 'name' then btrim(input->>'name') else name end,
    sort_order=case when input ? 'sortOrder' then (input->>'sortOrder')::integer else sort_order end,
    active=case when input ? 'active' then (input->>'active')::boolean else active end where id=c.id returning * into c;
  end if;
  entity:=c.id; result:=public.menu_category_view(c);
 else
  if action='patch_item' then
   select * into i from public.menu_items where store_id=sid and id=(input->>'id')::uuid for update;
   if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
   if i.updated_at<>(input->>'expectedUpdatedAt')::timestamptz then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
  end if;
  if action='create_item' or input ? 'categoryId' then
   select * into c from public.menu_categories where store_id=sid and id=(input->>'categoryId')::uuid;
   if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
   if not c.active then return public.p2_fail('VALIDATION_ERROR'); end if;
  end if;
  -- Validate the entire replacement before touching any item/option/variant rows.
  mode:=coalesce(input->>'priceMode',case when action='patch_item' then i.price_mode else 'single' end);
  if mode not in ('single','variants') then return public.p2_fail('VALIDATION_ERROR'); end if;
  if mode='single' and action='create_item' and not (input ? 'priceVnd') then return public.p2_fail('VALIDATION_ERROR'); end if;
  if input ? 'variants' then
   if jsonb_typeof(input->'variants')<>'array' or jsonb_array_length(input->'variants')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
   if (select count(*)<>count(distinct lower(btrim(x->>'name'))) from jsonb_array_elements(input->'variants') x) then return public.p2_fail('VALIDATION_ERROR'); end if;
   if exists(select 1 from jsonb_array_elements(input->'variants') x where btrim(x->>'name')='' or (x->>'priceVnd')::numeric not between 0 and 9007199254740991 or trunc((x->>'priceVnd')::numeric)<>(x->>'priceVnd')::numeric) then return public.p2_fail('VALIDATION_ERROR'); end if;
   if mode='variants' and (select count(*) from jsonb_array_elements(input->'variants') x where coalesce((x->>'isActive')::boolean,false))<1 then return public.p2_fail('VALIDATION_ERROR'); end if;
   if mode='variants' and (select count(*) from jsonb_array_elements(input->'variants') x where coalesce((x->>'isActive')::boolean,false) and coalesce((x->>'isDefault')::boolean,false))<>1 then return public.p2_fail('VALIDATION_ERROR'); end if;
  end if;
  if input ? 'options' then
   if (select count(*)<>count(distinct x->>'id') from jsonb_array_elements(input->'options') x where x ? 'id') then return public.p2_fail('VALIDATION_ERROR'); end if;
   for option_row in select value from jsonb_array_elements(input->'options') loop
    if option_row ? 'id' and (action='create_item' or not exists(select 1 from public.menu_item_options where id=(option_row->>'id')::uuid and item_id=i.id and store_id=sid)) then return public.p2_fail('VALIDATION_ERROR'); end if;
   end loop;
  end if;
  if action='create_item' then
   insert into public.menu_items(store_id,category_id,name,description,price_vnd,price_mode,image_url,available,active)
    values(sid,c.id,btrim(input->>'name'),input->>'description',coalesce(nullif(input->>'priceVnd','')::bigint,0),mode,input->>'imageUrl',(input->>'available')::boolean,(input->>'active')::boolean) returning * into i;
  else
   update public.menu_items set category_id=case when input ? 'categoryId' then (input->>'categoryId')::uuid else category_id end,
    name=case when input ? 'name' then btrim(input->>'name') else name end,
    description=case when input ? 'description' then input->>'description' else description end,
    price_vnd=case when input ? 'priceVnd' then (input->>'priceVnd')::bigint else price_vnd end,
    price_mode=mode,
    image_url=case when input ? 'imageUrl' then input->>'imageUrl' else image_url end,
    available=case when input ? 'available' then (input->>'available')::boolean else available end,
    active=case when input ? 'active' then (input->>'active')::boolean else active end where id=i.id returning * into i;
  end if;
  if input ? 'variants' then
   update public.menu_item_variants set is_active=false where menu_item_id=i.id and store_id=sid
    and id not in(select (x->>'id')::uuid from jsonb_array_elements(input->'variants') x where x ? 'id');
   for variant_row in select value from jsonb_array_elements(input->'variants') loop
    if variant_row ? 'id' then
     update public.menu_item_variants set name=btrim(variant_row->>'name'),price_vnd=(variant_row->>'priceVnd')::bigint,
       is_default=coalesce((variant_row->>'isDefault')::boolean,false),is_active=coalesce((variant_row->>'isActive')::boolean,false),
       sort_order=coalesce((variant_row->>'sortOrder')::integer,0)
      where id=(variant_row->>'id')::uuid and menu_item_id=i.id and store_id=sid;
    else
     insert into public.menu_item_variants(store_id,menu_item_id,name,price_vnd,is_default,is_active,sort_order)
      values(sid,i.id,btrim(variant_row->>'name'),(variant_row->>'priceVnd')::bigint,
        coalesce((variant_row->>'isDefault')::boolean,false),coalesce((variant_row->>'isActive')::boolean,false),coalesce((variant_row->>'sortOrder')::integer,0));
    end if;
   end loop;
  end if;
  if i.price_mode='variants' and not exists(select 1 from public.menu_item_variants where menu_item_id=i.id and store_id=sid and is_active) then
   return public.p2_fail('VALIDATION_ERROR');
  end if;
  if input ? 'options' then
   update public.menu_item_options set active=false where item_id=i.id and store_id=sid and active
    and id not in(select (x->>'id')::uuid from jsonb_array_elements(input->'options') x where x ? 'id');
   for option_row,ordinal in select value,ordinality from jsonb_array_elements(input->'options') with ordinality loop
    if option_row ? 'id' then
     update public.menu_item_options set name=btrim(option_row->>'name'),price_delta_vnd=(option_row->>'priceDeltaVnd')::bigint,
      active=(option_row->>'available')::boolean,sort_order=ordinal::integer where id=(option_row->>'id')::uuid and item_id=i.id and store_id=sid;
    else
     insert into public.menu_item_options(store_id,item_id,name,price_delta_vnd,active,sort_order)
      values(sid,i.id,btrim(option_row->>'name'),(option_row->>'priceDeltaVnd')::bigint,(option_row->>'available')::boolean,ordinal::integer);
    end if;
   end loop;
  end if;
  entity:=i.id; result:=public.menu_item_view(i,true);
 end if;
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json) values(sid,command,actor,'menu.'||action,fingerprint,result);
 insert into public.menu_audit_log(store_id,actor_id,operation,entity_id,result_json) values(sid,actor,action,entity,result);
 select version into store_version from public.stores where id=sid;
 event_id:=gen_random_uuid();
 insert into public.outbox_events(id,topic,aggregate_id,version,payload) values(event_id,'menu.updated',sid,store_version,
  jsonb_build_object('eventId',event_id,'aggregateId',sid,'version',store_version,'type','menu.updated'));
 return jsonb_build_object('data',result);
end; $$;
create or replace function public.p3_order_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog as $$
#variable_conflict use_variable
declare
 browser_hash text:=input->>'browserHash'; proof text:=input->>'grantProof'; cmd jsonb:=input->'command';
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
  -- Check membership before exposing expired/current session state to outsiders.
  if not exists(select 1 from public.guest_access where scope_id=o.table_session_id and store_id=o.store_id and browser_context_hash=browser_hash
    and token_hash=encode(extensions.digest(proof||':'||o.table_session_id::text,'sha256'),'hex')) then return public.p2_fail('ORDER_NOT_FOUND'); end if;
  select * into s from public.table_sessions where id=o.table_session_id and store_id=o.store_id for share;
  access_result:=public.p3_session_access(s,browser_hash,proof);
  if access_result ? 'error' then return access_result; end if;
  retry:=public.p2_rate('order-read:'||browser_hash||':'||o.id,60);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  -- Lock order after session, then fetch a fresh projection for future transitions.
  select * into o from public.orders where id=o.id for share;
  result:=public.p3_order_view(o);
  if coalesce((input->>'includePickup')::boolean,false) then
   if not exists(select 1 from public.order_requests where order_id=o.id and browser_context_hash=browser_hash and guest_access_id=(access_result->>'accessId')::uuid) then return public.p2_fail('FORBIDDEN'); end if;
   result:=jsonb_build_object('order',result,'pickup',null);
  end if;
  return jsonb_build_object('data',result);
 end if;
 -- Locator is not a permission. Keep retired rows locatable for authenticated replay.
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
 -- Uniform order: command advisory -> store -> table -> QR -> session -> grant -> rate -> counter/order.
 -- Serialize menu/settings writes without blocking FK KEY SHARE checks during
 -- a concurrent session close. FOR UPDATE here creates a store/session FK cycle.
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
 if not st.accepting_orders then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
 -- All validation happens before any counter/order/resource writes. Options are optional/additive.
 for line in select value from jsonb_array_elements(cmd->'items') loop
  select i.* into item from public.menu_items i join public.menu_categories c on c.store_id=i.store_id and c.id=i.category_id
   where i.id=(line->>'menuItemId')::uuid and i.store_id=st.id and i.active and i.available and c.active;
  if not found then return public.p2_fail('OUT_OF_STOCK'); end if;
  opts:='[]';
  if item.price_mode='variants' then
   if not (line ? 'variantId') or line->>'variantId' is null then return public.p2_fail('VARIANT_REQUIRED'); end if;
   select * into variant from public.menu_item_variants where id=(line->>'variantId')::uuid and menu_item_id=item.id and store_id=st.id and is_active;
   if not found then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=variant.price_vnd; unit:=base;
  else
   if line ? 'variantId' and line->>'variantId' is not null then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=item.price_vnd; unit:=base;
  end if;
  qty:=(line->>'quantity')::integer;
  if qty not between 1 and 99 or jsonb_array_length(line->'optionIds')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
  for oid in select value from jsonb_array_elements(line->'optionIds') loop
   select * into opt from public.menu_item_options where id=(oid#>>'{}')::uuid and item_id=item.id and store_id=st.id and active;
   if not found or exists(select 1 from jsonb_array_elements(opts) x where x->>'menu_option_id'=opt.id::text) then return public.p2_fail('VALIDATION_ERROR'); end if;
   opts:=opts||jsonb_build_array(jsonb_build_object('menu_option_id',opt.id,'name',opt.name,'price_delta_vnd',opt.price_delta_vnd));
   unit:=unit+opt.price_delta_vnd;
  end loop;
  line_total:=unit*qty; total:=total+line_total; quantity:=quantity+qty; line_ordinal:=line_ordinal+1;
  if unit>9007199254740991 or line_total>9007199254740991 or total>9007199254740991 or line_ordinal>100 then return public.p2_fail('VALIDATION_ERROR'); end if;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('item_id',item.id,'name',item.name,'variant_id',case when item.price_mode='variants' then variant.id else null end,'variant_name',case when item.price_mode='variants' then variant.name else null end,'base',base,'options',opts,'unit',unit,'qty',qty,'total',line_total,'note',line->'note','ordinal',line_ordinal));
 end loop;
 if line_ordinal=0 then return public.p2_fail('VALIDATION_ERROR'); end if;
 -- Availability/option errors precede stale revision, per R04. Zero VND dine-in is valid; no provider involved.
 if cmd->>'menuRevision'<>st.menu_revision::text then return public.p2_fail('PRICE_CHANGED'); end if;
 accepted:=clock_timestamp(); day:=public.p3_service_date(accepted,st.timezone);
 ticket:=public.p3_next_ticket(st.id,day);
 insert into public.orders(store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note,created_at,updated_at)
 values(st.id,'dine_in',s.id,t.id,t.label,'accepted',(cmd->>'clientRequestId')::uuid,ticket,day,accepted,total::bigint,quantity,cmd->>'note',accepted,accepted) returning * into o;
 insert into public.order_items(store_id,order_id,ordinal,item_id,variant_id,variant_name_snapshot,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
 select st.id,o.id,(x->>'ordinal')::integer,(x->>'item_id')::uuid,(x->>'variant_id')::uuid,x->>'variant_name',x->>'name',(x->>'base')::bigint,x->'options',(x->>'unit')::bigint,(x->>'qty')::integer,(x->>'total')::bigint,x->>'note'
 from jsonb_array_elements(snapshots) x;
 result:=public.p3_order_view(o);
 insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
 values(st.id,o.client_request_id,browser_hash,(access_result->>'accessId')::uuid,o.id,fingerprint,result);
 insert into public.order_events(store_id,order_id,event_type,version) values(st.id,o.id,'order.created',1),(st.id,o.id,'order.accepted',1);
 insert into public.outbox_events(id,topic,aggregate_id,version,payload)
 select event_id,topic,o.id,1,jsonb_build_object('eventId',event_id,'aggregateId',o.id,'version',1,'type',topic)
 from (values('order.created'::text,gen_random_uuid()),('order.accepted'::text,gen_random_uuid())) events(topic,event_id);
 return jsonb_build_object('data',result);
end; $$;
create or replace function public.p4_checkout(input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare browser_hash text:=input->>'browserHash'; proof text:=input->>'grantProof'; cmd jsonb:=input->'command';
 q public.qr_codes; st public.stores; o public.orders; r public.takeaway_requests;
 item public.menu_items; opt public.menu_item_options; variant public.menu_item_variants; line jsonb; oid jsonb; opts jsonb; snapshots jsonb:='[]';
 result jsonb; fingerprint text; retry integer; qty integer; line_ordinal integer:=0;
 unit numeric; base numeric; line_total numeric; total numeric:=0; quantity integer:=0;
begin
 cmd:=public.p3_normalize_command(cmd);
 if browser_hash is null or browser_hash !~ '^[a-f0-9]{64}$' or proof is null or proof !~ '^[a-f0-9]{64}$'
  or not exists(select 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp()) then return public.p2_fail('UNAUTHORIZED'); end if;
 select * into q from public.qr_codes where public_code=cmd->>'qrCode';
 if not found then return public.p2_fail('INVALID_QR'); end if;
 if q.type<>'takeaway' then return public.p2_fail('INVALID_STATE_TRANSITION'); end if;
 if q.store_id is distinct from (input->>'configuredStoreId')::uuid then return public.p2_fail('PAYMENT_PROVIDER_UNAVAILABLE'); end if;
 fingerprint:=encode(extensions.digest((cmd-'clientRequestId')::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended('order:'||q.store_id::text||':'||(cmd->>'clientRequestId'),0));
 select * into r from public.takeaway_requests where store_id=q.store_id and client_request_id=(cmd->>'clientRequestId')::uuid;
 if found then
  if r.browser_context_hash<>browser_hash or r.proof_hash<>encode(extensions.digest(proof||':'||r.order_id::text,'sha256'),'hex') then return public.p2_fail('FORBIDDEN'); end if;
  if r.access_expires_at<=clock_timestamp() then return public.p2_fail('UNAUTHORIZED'); end if;
  if r.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',r.result_json);
 end if;
 if exists(select 1 from public.orders where store_id=q.store_id and client_request_id=(cmd->>'clientRequestId')::uuid) then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
 select * into st from public.stores where id=q.store_id for no key update;
 select * into q from public.qr_codes where id=q.id and active and retired_at is null for share;
 if not found then return public.p2_fail('INVALID_QR'); end if;
 perform 1 from public.guest_browser_contexts where token_hash=browser_hash and expires_at>clock_timestamp() for share;
 if not found then return public.p2_fail('UNAUTHORIZED'); end if;
 retry:=public.p2_rate('takeaway-create:'||browser_hash||':'||st.id,10);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 retry:=public.p2_rate('takeaway-create-store:'||st.id,300);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 if not st.accepting_orders then return public.p2_fail('STORE_NOT_ACCEPTING_ORDERS'); end if;
 for line in select value from jsonb_array_elements(cmd->'items') loop
  select i.* into item from public.menu_items i join public.menu_categories c on c.store_id=i.store_id and c.id=i.category_id
   where i.id=(line->>'menuItemId')::uuid and i.store_id=st.id and i.active and i.available and c.active;
  if not found then return public.p2_fail('OUT_OF_STOCK'); end if;
  opts:='[]';
  if item.price_mode='variants' then
   if not (line ? 'variantId') or line->>'variantId' is null then return public.p2_fail('VARIANT_REQUIRED'); end if;
   select * into variant from public.menu_item_variants where id=(line->>'variantId')::uuid and menu_item_id=item.id and store_id=st.id and is_active;
   if not found then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=variant.price_vnd; unit:=base;
  else
   if line ? 'variantId' and line->>'variantId' is not null then return public.p2_fail('VARIANT_UNAVAILABLE'); end if;
   base:=item.price_vnd; unit:=base;
  end if;
  qty:=(line->>'quantity')::integer;
  if qty not between 1 and 99 or jsonb_array_length(line->'optionIds')>50 then return public.p2_fail('VALIDATION_ERROR'); end if;
  for oid in select value from jsonb_array_elements(line->'optionIds') loop
   select * into opt from public.menu_item_options where id=(oid#>>'{}')::uuid and item_id=item.id and store_id=st.id and active;
   if not found or exists(select 1 from jsonb_array_elements(opts) x where x->>'menu_option_id'=opt.id::text) then return public.p2_fail('VALIDATION_ERROR'); end if;
   opts:=opts||jsonb_build_array(jsonb_build_object('menu_option_id',opt.id,'name',opt.name,'price_delta_vnd',opt.price_delta_vnd));
   unit:=unit+opt.price_delta_vnd;
  end loop;
  line_total:=unit*qty; total:=total+line_total; quantity:=quantity+qty; line_ordinal:=line_ordinal+1;
  if unit>9007199254740991 or line_total>9007199254740991 or total>9007199254740991 or line_ordinal>100 then return public.p2_fail('VALIDATION_ERROR'); end if;
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('item_id',item.id,'name',item.name,'variant_id',case when item.price_mode='variants' then variant.id else null end,'variant_name',case when item.price_mode='variants' then variant.name else null end,'base',base,'options',opts,'unit',unit,'qty',qty,'total',line_total,'note',line->'note','ordinal',line_ordinal));
 end loop;
 if line_ordinal=0 then return public.p2_fail('VALIDATION_ERROR'); end if;
 -- Availability/option errors precede stale revision, per R04. Zero VND dine-in is valid; no provider involved.
 if cmd->>'menuRevision'<>st.menu_revision::text then return public.p2_fail('PRICE_CHANGED'); end if;

 if total<=0 then return public.p2_fail('VALIDATION_ERROR'); end if;
 insert into public.orders(store_id,type,status,client_request_id,total_vnd,item_count,note)
 values(st.id,'takeaway','pending_payment',(cmd->>'clientRequestId')::uuid,total,quantity,cmd->>'note') returning * into o;
 insert into public.order_items(store_id,order_id,ordinal,item_id,variant_id,variant_name_snapshot,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
 select st.id,o.id,(x->>'ordinal')::integer,(x->>'item_id')::uuid,(x->>'variant_id')::uuid,x->>'variant_name',x->>'name',(x->>'base')::bigint,x->'options',(x->>'unit')::bigint,(x->>'qty')::integer,(x->>'total')::bigint,x->>'note'
 from jsonb_array_elements(snapshots) x;

 insert into public.payment_intents(store_id,order_id,amount_vnd,channel_hash,account_number)
 values(st.id,o.id,total,input->>'channelHash',input->>'accountNumber');
 result:=public.p3_order_view(o);
 insert into public.takeaway_requests(store_id,client_request_id,order_id,browser_context_hash,proof_hash,request_fingerprint,result_json)
 values(st.id,o.client_request_id,o.id,browser_hash,encode(extensions.digest(proof||':'||o.id::text,'sha256'),'hex'),fingerprint,result);
 perform public.p4_emit(o,'order.created');
 return jsonb_build_object('data',result);
end; $$;
create or replace function public.p5_unpaid_order_view(o public.orders) returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',o.id,'storeId',o.store_id,'type',o.type,'tableSessionId',o.table_session_id,
 'table',jsonb_build_object('id',o.table_id,'label',o.table_label_snapshot),
 'status',o.status,'statusLabel',case o.status when 'accepted' then 'Chờ làm' when 'preparing' then 'Đang làm' when 'ready' then 'Sẵn sàng' when 'completed' then 'Đã giao' else 'Đã hủy' end,
 'ticketNo',o.ticket_no,'serviceDate',o.service_date,'acceptedAt',o.accepted_at,
 'paymentStatus','unpaid','fulfillmentStatus',case o.status when 'accepted' then 'awaiting_preparation' when 'completed' then 'served' else o.status end,
 'totalVnd',o.total_vnd,'itemCount',o.item_count,'createdAt',o.created_at,'updatedAt',o.updated_at,'version',o.version,'note',o.note,
 'lines',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'menuItemId',i.item_id,'name',i.name_snapshot,'variantId',i.variant_id,'variantName',i.variant_name_snapshot,'baseUnitPriceVnd',i.base_unit_price_vnd,
  'options',coalesce((select jsonb_agg(jsonb_build_object('menuOptionId',x->>'menu_option_id','name',x->>'name','priceDeltaVnd',(x->>'price_delta_vnd')::bigint) order by ordinal)
   from jsonb_array_elements(i.options_snapshot) with ordinality as opts(x,ordinal)),'[]'::jsonb),
  'unitPriceVnd',i.unit_price_vnd,'quantity',i.qty,'lineTotalVnd',i.line_total_vnd,'note',i.note) order by i.ordinal)
  from public.order_items i where i.order_id=o.id),'[]'::jsonb),
 'payment',jsonb_build_object('kind','table_session','tableSessionId',o.table_session_id,'intentId',null,'intentStatus',null,
  'status','unpaid','statusLabel','Chưa thanh toán','amountVnd',o.total_vnd,'currency','VND','updatedAt',o.updated_at,'reconciliationRequired',false));
$$;
create or replace function public.p5_bill_version(sid uuid) returns text language sql stable set search_path=pg_catalog as $$
 select md5(coalesce(jsonb_agg(jsonb_build_object('id',o.id,'cancelled',o.status='cancelled','totalVnd',o.total_vnd,
  'lines',(select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name_snapshot,'variantId',i.variant_id,'variantName',i.variant_name_snapshot,'base',i.base_unit_price_vnd,'options',i.options_snapshot,'unit',i.unit_price_vnd,'quantity',i.qty,'total',i.line_total_vnd) order by i.ordinal) from public.order_items i where i.order_id=o.id and i.store_id=o.store_id)) order by o.id),'[]'::jsonb)::text) from public.orders o where o.table_session_id=sid and o.type='dine_in';
$$;
revoke all on function public.p3_normalize_command(jsonb),public.menu_variant_touch(),public.menu_variant_mode_guard() from public,anon,authenticated;
grant execute on function public.p3_normalize_command(jsonb),public.menu_variant_touch(),public.menu_variant_mode_guard() to service_role;
commit;
