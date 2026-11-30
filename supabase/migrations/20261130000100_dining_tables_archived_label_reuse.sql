-- Allow reusing table labels after a dining table is soft-archived (HF01),
-- and reject archived tables cleanly with RESOURCE_NOT_FOUND in p2_table_qr_execute.
begin;
set local lock_timeout = '3s';

lock table public.dining_tables in share row exclusive mode;

alter table public.dining_tables drop constraint if exists dining_tables_store_label_key;
drop index if exists public.dining_tables_normalized_label;

create unique index dining_tables_normalized_label
  on public.dining_tables (store_id, lower(public.p2_normalize_table_label(label)))
  where archived_at is null;

create or replace function public.p2_table_qr_execute(action text, input jsonb)
 returns jsonb
 language plpgsql
 set search_path to 'pg_catalog'
as $function$
#variable_conflict use_variable
declare
 sid uuid:=(input->>'storeId')::uuid; actor uuid:=(input->>'ownerId')::uuid; command uuid;
 t public.dining_tables; q public.qr_codes; created_q public.qr_codes; op public.operation_requests;
 fingerprint text; result jsonb; grid jsonb; detail jsonb; retry integer; failed_constraint text;
 event_type text; event_id uuid; entity uuid; store_version bigint; is_mutation boolean;
begin
 if action not in('tables','qrs','create_table','update_table','write_qr','rotate_qr') then return public.p2_fail('VALIDATION_ERROR'); end if;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 is_mutation:=action not in('tables','qrs');
 if not is_mutation then
  retry:=public.p2_rate('owner:'||actor||':read',120);
  if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
  if action='qrs' then
   select coalesce(jsonb_agg(public.p2_managed_qr_view(x) order by x.created_at,x.id),'[]'::jsonb) into result from public.qr_codes x where x.store_id=sid;
  else
   if input ? 'tableId' and not exists(select 1 from public.dining_tables where id=(input->>'tableId')::uuid and store_id=sid and archived_at is null) then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
   with rows as materialized (select value from public.p1_managed_table_rows(sid))
   select coalesce((select jsonb_agg(value order by value->>'label',value->>'id') from rows),'[]'::jsonb),
    (select jsonb_build_object('table',jsonb_build_object('id',value->'id','label',value->'label'),'session',value->'session','orders','[]'::jsonb)
     from rows where value->>'id'=input->>'tableId' and value->'session'<>'null'::jsonb) into grid,detail;
   result:=jsonb_build_object('tables',grid,'detail',detail);
  end if;
  return jsonb_build_object('data',result);
 end if;
 command:=(input->>'requestId')::uuid;
 fingerprint:=encode(extensions.digest((jsonb_build_object('operation',action)||(input-'ownerId'-'storeId'-'requestId'))::text,'sha256'),'hex');
 perform pg_advisory_xact_lock(hashtextextended(sid::text||':'||command,0));
 select * into op from public.operation_requests r where r.store_id=sid and r.request_id=command;
 if found then
  if op.actor_id<>actor then return public.p2_fail('FORBIDDEN'); end if;
  if op.operation<>'table_qr.'||action or op.request_fingerprint<>fingerprint then return public.p2_fail('DUPLICATE_REQUEST_CONFLICT'); end if;
  return jsonb_build_object('data',op.result_json);
 end if;
 retry:=public.p2_rate('owner:'||actor||':write',30);
 if retry>0 then return jsonb_build_object('error','RATE_LIMITED','retryAfterSeconds',retry); end if;
 perform 1 from public.stores where id=sid for update;
 if not exists(select 1 from public.owner_members m where m.store_id=sid and m.auth_user_id=actor and m.role='owner') then return public.p2_fail('FORBIDDEN'); end if;
 -- An exception block rolls back the entire resource command, while the limiter
 -- above persists business failures. Never catch unique errors after retiring QR
 -- without rolling back that retirement and its related writes.
 begin
  if action='create_table' then
   insert into public.dining_tables(store_id,label) values(sid,input->>'label') returning * into t;
   insert into public.qr_codes(store_id,type,table_id) values(sid,'table',t.id) returning * into created_q;
   result:=public.p2_managed_table_view(t); entity:=t.id; event_type:='table.created';
  elsif action='update_table' then
   select * into t from public.dining_tables where id=(input->>'id')::uuid and store_id=sid for update;
   if not found or t.archived_at is not null then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
   if t.updated_at<>(input->>'expectedUpdatedAt')::timestamptz then return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','expectedUpdatedAt'); end if;
   if input->>'active'='false' and exists(select 1 from public.table_sessions where table_id=t.id and status in('open','checkout_pending')) then
    return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','activeSession');
   end if;
   update public.dining_tables set label=case when input ? 'label' then input->>'label' else label end,
    active=case when input ? 'active' then (input->>'active')::boolean else active end where id=t.id returning * into t;
   result:=public.p2_managed_table_view(t); entity:=t.id;
   event_type:=case when input->>'active'='false' then 'table.disabled' else 'table.updated' end;
  else
   if action='write_qr' and input->>'action'='create' then
    if input->>'type'='table' then
     select * into t from public.dining_tables where id=(input->>'tableId')::uuid and store_id=sid for update;
     if not found or t.archived_at is not null then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
     if not t.active then return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','tableActive'); end if;
    end if;
    if exists(select 1 from public.qr_codes where store_id=sid and active and type=input->>'type' and table_id is not distinct from (input->>'tableId')::uuid) then
     return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','activeQr');
    end if;
    insert into public.qr_codes(store_id,type,table_id) values(sid,input->>'type',(input->>'tableId')::uuid) returning * into q;
    event_type:='qr.created';
   else
    select * into q from public.qr_codes where id=(input->>'id')::uuid and store_id=sid;
    if not found then return public.p2_fail('RESOURCE_NOT_FOUND'); end if;
    if q.type='table' then
     select * into t from public.dining_tables where id=q.table_id and store_id=sid for update;
    end if;
    select * into q from public.qr_codes where id=q.id and store_id=sid for update;
    if action='rotate_qr' then
     if not coalesce((input->>'confirm')::boolean,false) then return public.p2_fail('VALIDATION_ERROR'); end if;
     if q.updated_at<>(input->>'expectedUpdatedAt')::timestamptz then return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','expectedUpdatedAt'); end if;
     if not q.active or q.retired_at is not null then return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','rotation'); end if;
    elsif q.retired_at is not null and input->>'active'='true' then
     return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','retiredQr');
    end if;
    if q.type='table' then
     if (action='rotate_qr' or input->>'active'='true') and (not t.active or t.archived_at is not null) then return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','tableActive'); end if;
     if (action='rotate_qr' or input->>'active'='false') and exists(select 1 from public.table_sessions where table_id=t.id and status in('open','checkout_pending')) then
      return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','activeSession');
     end if;
    end if;
    if action='rotate_qr' then
     update public.qr_codes set active=false,retired_at=clock_timestamp() where id=q.id;
     insert into public.qr_codes(store_id,type,table_id) values(sid,q.type,q.table_id) returning * into created_q;
     result:=public.p2_managed_qr_view(created_q); event_type:='qr.rotated'; entity:=q.id;
    else
     if q.active is distinct from (input->>'active')::boolean then
      update public.qr_codes set active=(input->>'active')::boolean where id=q.id returning * into q;
     end if;
     event_type:=case when q.active then 'qr.enabled' else 'qr.disabled' end;
    end if;
   end if;
   if result is null then result:=public.p2_managed_qr_view(q); entity:=q.id; end if;
  end if;
  update public.stores set updated_at=clock_timestamp() where id=sid returning version into store_version;
  insert into public.table_qr_audit_log(store_id,actor_id,operation,entity_id,result_json) values(sid,actor,event_type,entity,result);
  if created_q.id is not null then
   insert into public.table_qr_audit_log(store_id,actor_id,operation,entity_id,result_json) values(sid,actor,'qr.created',created_q.id,public.p2_managed_qr_view(created_q));
  end if;
  event_id:=gen_random_uuid();
  insert into public.outbox_events(id,topic,aggregate_id,version,payload) values(event_id,'qr.updated',sid,store_version,
   jsonb_build_object('eventId',event_id,'type','qr.updated','aggregateId',sid,'version',store_version));
  insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
   values(sid,command,actor,'table_qr.'||action,fingerprint,result);
  return jsonb_build_object('data',result);
 exception when unique_violation then
  get stacked diagnostics failed_constraint=constraint_name;
  if failed_constraint in('dining_tables_normalized_label','dining_tables_store_label_key') then return jsonb_build_object('error','VALIDATION_ERROR','field','label'); end if;
  if failed_constraint in('qr_codes_one_active_table','qr_codes_one_active_takeaway') then return jsonb_build_object('error','INVALID_STATE_TRANSITION','field','activeQr'); end if;
  raise;
 end;
end;
$function$;

revoke all on function public.p2_table_qr_execute(text,jsonb) from public,anon,authenticated;
grant execute on function public.p2_table_qr_execute(text,jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
