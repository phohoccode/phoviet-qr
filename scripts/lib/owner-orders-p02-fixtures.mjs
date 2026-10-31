import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const localStatus = () => {
  const s = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }));
  assert.equal(s.API_URL, 'http://127.0.0.1:15421'); return s;
};
export const sql = query => execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();
export async function fixture(size = 501) {
  assert(Number.isInteger(size) && size >= 0 && size <= 2000);
  const status = localStatus(), store = randomUUID(), category = randomUUID(), item = randomUUID(), table = randomUUID(), session = randomUUID(), grant = randomUUID();
  const browser = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
  const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `p02-${randomUUID()}@example.invalid`, password = randomUUID() + 'aA!9';
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert(!created.error && created.data.user, 'Fixture owner creation failed');
  const actor = created.data.user.id;
  const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await client.auth.signInWithPassword({ email, password }); assert(!login.error && login.data.session);
  const cookie = `sb-127-auth-token=base64-${Buffer.from(JSON.stringify(login.data.session)).toString('base64url')}`;
  sql(`begin;
   insert into public.stores(id,name) values('${store}','P02 disposable');
   insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}');
   insert into public.menu_categories(id,store_id,name) values('${category}','${store}','P02');
   insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','P02 soup',30000);
   insert into public.dining_tables(id,store_id,label) values('${table}','${store}','P02');
   insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${session}','${store}','${table}','${browser}',clock_timestamp()+interval '24 hours');
   insert into public.guest_browser_contexts(token_hash) values('${browser}');
   insert into public.guest_access(id,store_id,scope_id,token_hash,browser_context_hash,expires_at) values('${grant}','${store}','${session}','${browser}','${browser}',clock_timestamp()+interval '24 hours');
   do $f$
   declare v text; n integer; oid uuid; req uuid; state text; kind text; made timestamptz; tick bigint:=0;
   begin
    foreach v in array array['queue','history','exceptions'] loop
     for n in 1..${size} loop
      oid:=gen_random_uuid(); req:=gen_random_uuid(); kind:=case when n%2=0 or v='exceptions' then 'takeaway' else 'dine_in' end;
      state:=case v when 'queue' then (array['accepted','preparing','ready'])[1+((n-1)%3)]
       when 'history' then case when kind='takeaway' or n%5=0 then 'cancelled' else 'completed' end
       else case when n%2=0 then 'payment_exception' else 'pending_payment' end end;
      made:=date_trunc('second',statement_timestamp())-make_interval(secs=>n/3);
      tick:=tick+1;
      insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,created_at,updated_at,note,order_source)
      values(oid,'${store}',kind,case when kind='dine_in' then '${session}'::uuid end,case when kind='dine_in' then '${table}'::uuid end,case when kind='dine_in' then 'P02' end,state,req,
       case when kind='dine_in' or v='queue' then tick end,case when kind='dine_in' or v='queue' then (made at time zone 'Asia/Ho_Chi_Minh')::date end,
       case when kind='dine_in' or v='queue' then made end,30000,1,made,made,'P02 '||v||' '||n,case when kind='takeaway' and v='queue' then 'owner_assisted' else 'guest_qr' end);
      insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
      values('${store}',oid,1,'${item}','P02 soup',30000,'[]',30000,1,30000);
      if kind='dine_in' then
       insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
       values('${store}',req,'${browser}','${grant}',oid,'${browser}','{}');
      elsif v='queue' then
       insert into public.cash_receipts(store_id,order_id,actor_id,amount_vnd) values('${store}',oid,'${actor}',30000);
      else
       insert into public.payment_intents(store_id,order_id,channel_hash,account_number,amount_vnd,status,expires_at,needs_reconciliation)
       values('${store}',oid,'${browser}','00000000',30000,case state when 'cancelled' then 'expired' when 'payment_exception' then 'exception' else 'pending' end,clock_timestamp()+interval '30 days',state='payment_exception');
       insert into public.takeaway_requests(store_id,client_request_id,order_id,browser_context_hash,proof_hash,request_fingerprint,result_json)
       values('${store}',req,oid,'${browser}','${browser}','${browser}','{}');
      end if;
     end loop;
    end loop;
    if ${size}>0 then update public.table_sessions set claimed_by_guest_access_id='${grant}',claimed_at=clock_timestamp(),claim_version=1 where id='${session}'; end if;
   end; $f$;
   set constraints all immediate; commit;`);
  const cleanup = async () => {
    // Generated disposable store only; bypass immutable history solely for fixture cleanup.
    sql(`begin;set local session_replication_role=replica;
      delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}');
      ${['order_events','order_requests','takeaway_requests','takeaway_cash_requests','cash_receipts','pickup_credentials','payment_intents','order_items','orders','ticket_counters','guest_access','table_sessions','dining_tables','menu_items','menu_categories','operation_requests','owner_members'].map(t => `delete from public.${t} where store_id='${store}';`).join('\n')}
      delete from public.stores where id='${store}';delete from public.guest_browser_contexts where token_hash='${browser}';
      delete from public.security_rate_buckets where key_hash=encode(extensions.digest('owner:${actor}:read','sha256'),'hex');commit;`);
    await client.auth.signOut(); await admin.auth.admin.deleteUser(actor);
  };
  return { store, actor, item, table, session, grant, browser, cookie, status, accessToken: login.data.session.access_token, cleanup };
}
