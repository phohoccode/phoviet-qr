begin;

create or replace function public.hf01_owner_execute(action text,input jsonb) returns jsonb language plpgsql set search_path=pg_catalog set lock_timeout='3s' as $$
#variable_conflict use_variable
declare sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid; target uuid:=(input->>'id')::uuid;
 t public.dining_tables; c public.menu_categories; i public.menu_items; a public.menu_image_assets;
 stamp timestamptz; result jsonb; n integer; event_uuid uuid; v bigint; topic text:='menu.updated';
begin
 if action not in('archive_table','archive_category','archive_item','reserve_image','ready_image','abort_image') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 n:=case when action in('ready_image','abort_image') then 0 else public.p2_rate('owner:'||actor||':write',30) end;
 if n>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',n); end if;
 perform 1 from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 if action='reserve_image' then
  insert into public.menu_image_assets(path,store_id,actor_id,public_url) values(input->>'path',sid,actor,input->>'url') returning * into a;
  return jsonb_build_object('data',jsonb_build_object('expiresAt',a.expires_at));
 elsif action in('ready_image','abort_image') then
  select * into a from public.menu_image_assets where path=input->>'path' and store_id=sid and actor_id=actor for update;
  if not found or a.state<>'uploading' then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  update public.menu_image_assets set state=case action when 'ready_image' then 'ready' else state end,
   expires_at=case action when 'abort_image' then clock_timestamp() else expires_at end where path=a.path;
  return jsonb_build_object('data',true);
 elsif action='archive_table' then
  topic:='qr.updated';
  select * into t from public.dining_tables where id=target and store_id=sid for update;
  if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  stamp:=t.archived_at;
  if stamp is null then
   if exists(select 1 from public.table_sessions s where s.table_id=t.id and s.status in('open','checkout_pending'))
    or exists(select 1 from public.orders o where o.table_id=t.id and o.store_id=sid and
     (o.status not in('completed','cancelled') or (o.status<>'cancelled' and not public.p5_session_paid(o.table_session_id)))) then
    return jsonb_build_object('error','TABLE_IN_USE','details',jsonb_build_object('tableId',target));
   end if;
   stamp:=clock_timestamp();
   update public.qr_codes set active=false,retired_at=stamp where table_id=t.id and store_id=sid and retired_at is null;
   update public.dining_tables set active=false,archived_at=stamp where id=t.id;
  end if;
 elsif action='archive_category' then
  select * into c from public.menu_categories where id=target and store_id=sid for update;
  if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  stamp:=c.archived_at;
  if stamp is null then
   select count(*) into n from public.menu_items where category_id=c.id and store_id=sid and archived_at is null;
   if n>0 then return jsonb_build_object('error','CATEGORY_NOT_EMPTY','details',jsonb_build_object('count',n)); end if;
   stamp:=clock_timestamp(); update public.menu_categories set active=false,archived_at=stamp where id=c.id;
  end if;
 else
  select * into i from public.menu_items where id=target and store_id=sid for update;
  if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
  stamp:=i.archived_at;
  if stamp is null then
   stamp:=clock_timestamp();
   update public.menu_items set active=false,available=false,archived_at=stamp where id=i.id;
   update public.menu_item_options set active=false where item_id=i.id and store_id=sid and active;
  end if;
 end if;
 result:=jsonb_build_object('success',true,'id',target,'archivedAt',stamp);
 -- An archived state is its own idempotency key. Repeats don't emit twice.
 if (action='archive_table' and t.archived_at is null) or (action='archive_category' and c.archived_at is null) or (action='archive_item' and i.archived_at is null) then
  if action='archive_table' then
   update public.stores set updated_at=clock_timestamp() where id=sid;
   insert into public.table_qr_audit_log(store_id,actor_id,operation,entity_id,result_json) values(sid,actor,action,target,result);
  else
   insert into public.menu_audit_log(store_id,actor_id,operation,entity_id,result_json) values(sid,actor,action,target,result);
  end if;
  select version into v from public.stores where id=sid; event_uuid:=gen_random_uuid();
  insert into public.outbox_events(id,topic,aggregate_id,version,payload) values(event_uuid,topic,sid,v,jsonb_build_object('eventId',event_uuid,'aggregateId',sid,'version',v,'type',topic));
 end if;
 return jsonb_build_object('data',result);
end; $$;

notify pgrst,'reload schema';
commit;
