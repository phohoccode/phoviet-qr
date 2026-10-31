import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);
assert.match(readFileSync('supabase/config.toml', 'utf8'), /^project_id\s*=\s*"qr-ordering-p1c02-local"/m);
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, 'http://127.0.0.1:15421');
const status = JSON.parse(execFileSync(process.execPath,
  ['node_modules/supabase/dist/supabase.js', '--workdir', process.cwd(), 'status', '-o', 'json'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }));
assert.equal(status.API_URL, 'http://127.0.0.1:15421');
const storeId = process.env.OWNER_BOOTSTRAP_STORE_ID;
assert.match(storeId ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const marker = 'LOCAL-PAGINATION-V1';
const sql = input => execFileSync('docker',
  ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'],
  { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();

// A single transaction, with all FK/check/deferred triggers enabled. Reruns do
// not duplicate fixtures or change orders the user has already interacted with.
sql(`begin;
select pg_advisory_xact_lock(hashtextextended('${marker}:${storeId}',0));
do $seed$
declare
 sid uuid := '${storeId}'; st public.stores; product public.menu_items;
 fixture_table uuid; fixture_session uuid; grant_id uuid;
 browser_hash text := encode(extensions.gen_random_bytes(32),'hex');
 order_id uuid; request_id uuid; group_name text; order_status text;
 created timestamptz; day date; ticket bigint; quantity integer; existing integer;
begin
 select * into strict st from public.stores where id=sid for no key update;
 if not exists(select 1 from public.owner_members where store_id=sid) then
  raise exception 'Configured local store has no owner';
 end if;
 select count(*) into existing from public.orders where store_id=sid and note like '${marker} | %';
 if existing=300 then return; end if;
 if existing<>0 then raise exception 'Unexpected partial fixture batch: %',existing; end if;
 select * into product from public.menu_items where store_id=sid and price_vnd>0 order by available desc,sort_order,id limit 1;
 if not found then raise exception 'Configured local store needs one existing menu item with a positive price'; end if;

 insert into public.dining_tables(store_id,label) values(sid,'TEST tải đơn') returning id into fixture_table;
 insert into public.table_sessions(store_id,table_id,code_hash,code_expires_at)
 values(sid,fixture_table,encode(extensions.gen_random_bytes(32),'hex'),clock_timestamp()+interval '30 days')
 returning id into fixture_session;
 insert into public.guest_browser_contexts(token_hash) values(browser_hash);
 insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at)
 values(sid,fixture_session,encode(extensions.gen_random_bytes(32),'hex'),browser_hash,clock_timestamp()+interval '30 days')
 returning id into grant_id;

 foreach group_name in array array['queue','history','exceptions'] loop
  for n in 1..100 loop
   order_id:=gen_random_uuid(); request_id:=gen_random_uuid(); quantity:=1+(n%3);
   created:=statement_timestamp()-make_interval(mins=>n*5)-case when group_name='history' then interval '1 day' else interval '0' end;
   order_status:=case group_name when 'queue' then (array['accepted','preparing','ready'])[1+((n-1)%3)]
    when 'history' then case when n%5=0 then 'cancelled' else 'completed' end else 'payment_exception' end;
   day:=null; ticket:=null;
   if group_name<>'exceptions' then
    day:=public.p3_service_date(created,st.timezone);
    -- Reconcile the counter before allocating, including any prior manual seeds.
    insert into public.ticket_counters(store_id,service_date,last_ticket)
     select sid,day,greatest(coalesce(max(ticket_no),0),1) from public.orders where store_id=sid and service_date=day
     on conflict(store_id,service_date) do update set last_ticket=greatest(ticket_counters.last_ticket,excluded.last_ticket);
    ticket:=public.p3_next_ticket(sid,day);
   end if;
   insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,
    ticket_no,service_date,accepted_at,total_vnd,item_count,note,created_at,updated_at)
   values(order_id,sid,case when group_name='exceptions' then 'takeaway' else 'dine_in' end,
    case when group_name<>'exceptions' then fixture_session end,case when group_name<>'exceptions' then fixture_table end,
    case when group_name<>'exceptions' then 'TEST tải đơn' end,order_status,request_id,ticket,day,
    case when group_name<>'exceptions' then created end,product.price_vnd*quantity,quantity,
    '${marker} | '||group_name||' | '||lpad(n::text,3,'0'),created,created);
   insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
   values(sid,order_id,1,product.id,product.name,product.price_vnd,'[]',product.price_vnd,quantity,product.price_vnd*quantity);
   if group_name='exceptions' then
    -- Exception intents are inert: no pending payment worker or gateway call.
    insert into public.payment_intents(store_id,order_id,channel_hash,account_number,amount_vnd,status,needs_reconciliation,created_at,updated_at)
    values(sid,order_id,encode(extensions.gen_random_bytes(32),'hex'),'0000000000',product.price_vnd*quantity,'exception',true,created,created);
    insert into public.takeaway_requests(store_id,client_request_id,order_id,browser_context_hash,proof_hash,request_fingerprint,result_json)
    values(sid,request_id,order_id,browser_hash,encode(extensions.gen_random_bytes(32),'hex'),encode(extensions.gen_random_bytes(32),'hex'),'{}');
   else
    insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
    values(sid,request_id,browser_hash,grant_id,order_id,encode(extensions.gen_random_bytes(32),'hex'),public.p3_order_view((select o from public.orders o where o.id=order_id)));
   end if;
  end loop;
 end loop;
 update public.table_sessions set claimed_by_guest_access_id=grant_id,claimed_at=clock_timestamp(),claim_version=1 where id=fixture_session;
end;
$seed$;
set constraints all immediate;
commit;`);

// Verify the real owner list RPC: walk its cursor, check deduplication and
// presence of every fixture, and resolve a detail from each view.
const verification = JSON.parse(sql(`do $verify$
declare sid uuid:='${storeId}'; actor uuid; view_name text; page jsonb; after_key jsonb;
 seen uuid[]; fixture_count integer; page_count integer; first_id uuid;
begin
 select auth_user_id into strict actor from public.owner_members where store_id=sid limit 1;
 foreach view_name in array array['queue','history','exceptions'] loop
  seen:='{}'; after_key:=null; page_count:=0;
  loop
   page:=public.p3_owner_orders_execute('list',jsonb_build_object('storeId',sid,'ownerId',actor,'query',
    jsonb_build_object('view',view_name,'limit',50)||case when after_key is null then '{}'::jsonb else jsonb_build_object('after',after_key) end));
   if page ? 'error' then raise exception 'Owner list verification failed: %',page; end if;
   if jsonb_array_length(page->'data'->'orders')>50 then raise exception 'Page size exceeded'; end if;
   seen:=seen||array(select (o->>'id')::uuid from jsonb_array_elements(page->'data'->'orders') o);
   page_count:=page_count+1; after_key:=nullif(page->'data'->'after','null'::jsonb);
   exit when after_key is null;
   if page_count>100 then raise exception 'Pagination did not terminate'; end if;
  end loop;
  if cardinality(seen)<>(select count(distinct x) from unnest(seen) x) then raise exception 'Duplicate IDs across pages'; end if;
  select count(*),min(id::text)::uuid into fixture_count,first_id from public.orders where id=any(seen) and note like '${marker} | '||view_name||' | %';
  if fixture_count<>100 then raise exception 'Expected 100 fixtures in %, found %',view_name,fixture_count; end if;
  page:=public.p3_owner_orders_execute('list',jsonb_build_object('storeId',sid,'ownerId',actor,'query',jsonb_build_object('view',view_name,'limit',1,'orderId',first_id)));
  if page ? 'error' or jsonb_array_length(page->'data'->'detail'->'lines')<>1 then raise exception 'Order detail verification failed'; end if;
 end loop;
end;
$verify$;
select jsonb_build_object('storeId','${storeId}','marker','${marker}','fixtures',
 (select jsonb_object_agg(view_name,n) from(select split_part(note,' | ',2) view_name,count(*) n from public.orders
 where store_id='${storeId}' and note like '${marker} | %' group by 1) groups),
 'statusCounts',(select jsonb_object_agg(status,n) from(select status,count(*) n from public.orders
 where store_id='${storeId}' group by status) counts));`));
console.log(JSON.stringify({ ...verification, paginationVerified: true, detailVerified: true }, null, 2));
