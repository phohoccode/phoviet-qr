import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import { randomUUID, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { fixture, sql } from '../../../scripts/lib/owner-orders-p02-fixtures.mjs';
import { cancelOwnerOrder } from '@/server/orders/cancellation';
import { getOwnerOrders, syncOwnerOrders, markOwnerOrderReady, completeOwnerOrder, claimNextOrder } from '@/server/orders/owner-service';
import { getGuestOrder } from '@/server/orders/service';
import { getOwnerSessionBill, getGuestSessionBill, settleSession } from '@/server/table-sessions/billing';
import { OrdersWindow } from '@/features/owner/orders-window';
import type { CancelOwnerOrderInput } from '@contracts';

let f:Awaited<ReturnType<typeof fixture>>,sequence=0;
const proof=randomBytes(32).toString('hex'),qr=randomUUID();
const owner=()=>({storeId:f.store,authUserId:f.actor});
const guest=()=>({token:proof,browserHash:f.browser,grantProof:proof,isNew:false});
const input=(version=1):CancelOwnerOrderInput=>({requestId:randomUUID(),expectedVersion:version,reasonCode:'OUT_OF_STOCK',note:'Hết món — nội bộ',acknowledgePreparation:true});
const scope=()=>({storeId:f.store,ownerId:f.actor});
function resetRate(){sql(`delete from public.security_rate_buckets where key_hash in(encode(extensions.digest('owner:${f.actor}:write','sha256'),'hex'),encode(extensions.digest('owner:${f.actor}:read','sha256'),'hex'));`);}
function seed(count=1,status='accepted'){
 const ids=Array.from({length:count},()=>randomUUID());
 sql(`begin;${ids.map(id=>{
  const request=randomUUID(),ticket=++sequence;
  return `insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count)
  values('${id}','${f.store}','dine_in','${f.session}','${f.table}','C01','${status}','${request}',${ticket},current_date,clock_timestamp(),30000,1);
  insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
  values('${f.store}','${id}',1,'${f.item}','P02 soup',30000,'[]',30000,1,30000);
  insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
  values('${f.store}','${request}','${f.browser}','${f.grant}','${id}','${f.browser}','{}');`;
 }).join('\n')}update public.table_sessions set claimed_by_guest_access_id='${f.grant}',claimed_at=clock_timestamp(),claim_version=1 where id='${f.session}' and claimed_by_guest_access_id is null;
 set constraints all immediate;commit;`);return ids;
}
const concurrent=(query:string)=>new Promise<string>((resolve,reject)=>{
 const child=execFile('docker',['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d','postgres','-Atq','-v','ON_ERROR_STOP=1'],{windowsHide:true},(err,stdout)=>err?reject(Error('C01 concurrent SQL failed')):resolve(stdout.trim()));child.stdin!.end(query);
});
const rpc=(id:string,command:CancelOwnerOrderInput)=>`select public.p3_owner_order_cancel('${JSON.stringify({...scope(),orderId:id,...command})}'::jsonb);`;
beforeAll(async()=>{
 f=await fixture(0);vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL',f.status.API_URL);vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',f.status.ANON_KEY);vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY',f.status.SERVICE_ROLE_KEY);
 sql(`insert into public.qr_codes(store_id,type,table_id,public_code) values('${f.store}','table','${f.table}','${qr}');
  update public.guest_access set token_hash=encode(extensions.digest('${proof}:${f.session}','sha256'),'hex') where id='${f.grant}';`);
 seed();
});
beforeEach(()=>resetRate());
afterAll(async()=>{
 if(f){sql(`begin;set local session_replication_role=replica;delete from public.session_settlement_audit_log where store_id='${f.store}';delete from public.session_receipt_access where store_id='${f.store}';delete from public.session_receipts where store_id='${f.store}';delete from public.session_settlements where store_id='${f.store}';delete from public.session_checkout_snapshots where store_id='${f.store}';delete from public.qr_codes where store_id='${f.store}';commit;`);await f.cleanup();}vi.unstubAllEnvs();
});

it('cancels accepted/preparing/ready with queryable protected audit, intact tickets/session/rounds and correct bill',async()=>{
 const ids=seed(3),beforeSession=sql(`select to_jsonb(s) from public.table_sessions s where id='${f.session}'`);
 const beforeBill=await getOwnerSessionBill(owner(),f.session);
 for(const [n,status] of ['accepted','preparing','ready'].entries()){
  if(status!=='accepted')sql(`update public.orders set status='${status}' where id='${ids[n]}'`);
  const page=await getOwnerOrders(owner(),{orderId:ids[n]});const original=page.detail!;
  expect(original.cancellation).toMatchObject({canCancel:true,warning:status==='accepted'?null:status==='preparing'?'PREPARATION_STARTED':'READY_TO_SERVE'});
  const result=await cancelOwnerOrder(owner(),ids[n],input(original.version));
  expect(result.order).toMatchObject({id:ids[n],status:'cancelled',version:original.version+1,ticketNo:original.ticketNo,serviceDate:original.serviceDate,acceptedAt:original.acceptedAt,totalVnd:30000,paymentStatus:'unpaid'});
  expect(result.cancellation).toMatchObject({previousStatus:status,cancelledBy:f.actor,reasonCode:'OUT_OF_STOCK',note:'Hết món — nội bộ'});
  expect(result.order.cancellation.record).toEqual(result.cancellation);
  const own=(await getOwnerOrders(owner(),{orderId:ids[n],view:'history'})).detail!;expect(own.cancellation?.record).toEqual(result.cancellation);
 }
 expect(sql(`select to_jsonb(s) from public.table_sessions s where id='${f.session}'`)).toBe(beforeSession);
 const bill=await getOwnerSessionBill(owner(),f.session);expect(bill.totalVnd).toBe(beforeBill.totalVnd-90000);expect(bill.billVersion).not.toBe(beforeBill.billVersion);
 expect(sql(`select count(*) from public.order_events where store_id='${f.store}' and event_type='order.cancelled'`)).toBe('3');
 for(const id of ids){const g=await getGuestOrder(id,guest());expect(g.status).toBe('cancelled');expect(g).not.toHaveProperty('cancellation');expect(JSON.stringify(g)).not.toContain('Hết món — nội bộ');}
 const guestBill=await getGuestSessionBill(qr,guest(),f.session);expect(guestBill.totalVnd).toBe(bill.totalVnd);expect(guestBill.orders.every(o=>!('cancellation' in o))).toBe(true);
 await expect(getGuestOrder(ids[0],{...guest(),browserHash:'b'.repeat(64)})).rejects.toBeDefined();
 await expect(markOwnerOrderReady(owner(),ids[1],{requestId:randomUUID(),expectedVersion:3})).rejects.toMatchObject({code:'INVALID_STATE_TRANSITION'});
 await expect(completeOwnerOrder(owner(),ids[2],{requestId:randomUUID(),expectedVersion:3,type:'dine_in'})).rejects.toMatchObject({code:'INVALID_STATE_TRANSITION'});
});

it('rejects foreign/nonmember, completed, takeaway, stale versions and unacknowledged preparation',async()=>{
 const id=seed()[0];
 await expect(cancelOwnerOrder({...owner(),storeId:randomUUID()},id,input())).rejects.toMatchObject({code:'FORBIDDEN'});
 await expect(cancelOwnerOrder({...owner(),authUserId:randomUUID()},id,input())).rejects.toMatchObject({code:'FORBIDDEN'});
 await expect(cancelOwnerOrder(owner(),randomUUID(),input())).rejects.toMatchObject({code:'ORDER_NOT_FOUND'});
 await expect(cancelOwnerOrder(owner(),id,input(5))).rejects.toMatchObject({code:'ORDER_VERSION_CONFLICT'});
 for(const status of ['preparing','ready']){
  sql(`update public.orders set status='${status}' where id='${id}'`);const version=Number(sql(`select version from public.orders where id='${id}'`));
  await expect(cancelOwnerOrder(owner(),id,{...input(version),acknowledgePreparation:false})).rejects.toMatchObject({code:'VALIDATION_ERROR'});
 }
 sql(`update public.orders set status='completed' where id='${id}'`);
 await expect(cancelOwnerOrder(owner(),id,input(4))).rejects.toMatchObject({code:'INVALID_STATE_TRANSITION'});
 const other=await fixture(1);
 try {const takeaway=sql(`select id from public.orders where store_id='${other.store}' and type='takeaway' limit 1`);
  await expect(cancelOwnerOrder({storeId:other.store,authUserId:other.actor},takeaway,input())).rejects.toMatchObject({code:'INVALID_STATE_TRANSITION'});
  const foreign=JSON.parse(sql(`select public.p3_owner_order_cancel('${JSON.stringify({...scope(),orderId:takeaway,...input()})}')`));expect(foreign.error).toBe('ORDER_NOT_FOUND');
 }finally{await other.cleanup();}
});

it('60 concurrent retries commit one transition/audit/outbox and preserve original result after lost response',async()=>{
 const id=seed()[0],command=input();
 const results=await Promise.all(Array.from({length:60},()=>concurrent(rpc(id,command))));
 expect(new Set(results).size).toBe(1);const result=JSON.parse(results[0]);expect(result.error).toBeUndefined();expect(result.data.order.status).toBe('cancelled');
 expect(sql(`select count(*) from public.order_events where order_id='${id}' and event_type='order.cancelled'`)).toBe('1');
 expect(sql(`select count(*) from public.outbox_events where aggregate_id='${id}' and topic='order.cancelled'`)).toBe('1');
 expect(sql(rpc(id,command))).toBe(results[0]);
 await expect(cancelOwnerOrder(owner(),id,{...command,note:'Khác payload'})).rejects.toMatchObject({code:'DUPLICATE_REQUEST_CONFLICT'});
 await expect(cancelOwnerOrder(owner(),id,input())).rejects.toMatchObject({code:'ORDER_ALREADY_CANCELLED'});
},60000);

it('different cancellation keys and cancel-vs-ready/complete/claim serialize safely with CAS',async()=>{
 const id=seed()[0],results=await Promise.all([concurrent(rpc(id,input())),concurrent(rpc(id,input()))]);
 expect(results.map(r=>JSON.parse(r)).filter(r=>r.data)).toHaveLength(1);expect(results.map(r=>JSON.parse(r)).find(r=>r.error)?.error).toBe('ORDER_ALREADY_CANCELLED');
 for(const action of ['ready','complete','claim']){
  const row=seed(1,action==='ready'?'preparing':action==='complete'?'ready':'accepted')[0];
  // Exhaust older accepted heads so a claim race refers to this exact FIFO head.
  sql(`update public.orders set status='completed' where store_id='${f.store}' and id<>'${row}' and status='accepted'`);
  const mutation=`select public.p3_owner_orders_execute('${action}','${JSON.stringify({...scope(),orderId:row,requestId:randomUUID(),expectedVersion:1,type:'dine_in'})}');`;
  const pair=await Promise.all([concurrent(rpc(row,input())),concurrent(mutation)]);const cancel=JSON.parse(pair[0]);
  const status=sql(`select status from public.orders where id='${row}'`);
  if(cancel.data)expect(status).toBe('cancelled');else{expect(cancel.error).toBe('ORDER_VERSION_CONFLICT');expect(status).toBe(action==='ready'?'ready':action==='complete'?'completed':'preparing');}
 }
 const head=seed()[0],sessionVersion=Number(sql(`select version from public.table_sessions where id='${f.session}'`));
 const closing=`select public.p5_session_lifecycle_execute('close_empty','${JSON.stringify({...scope(),sessionId:f.session,requestId:randomUUID(),expectedVersion:sessionVersion,reason:'empty',confirm:true})}');`;
 const closePair=await Promise.all([concurrent(rpc(head,input())),concurrent(closing)]);
 expect(JSON.parse(closePair[0]).data.order.status).toBe('cancelled');expect(JSON.parse(closePair[1]).error).toBe('SESSION_HAS_ORDERS');
 expect(sql(`select status from public.table_sessions where id='${f.session}'`)).toBe('open');
});

it('rollback on late outbox failure leaves status/version/audit/key unchanged and retry succeeds',async()=>{
 const id=seed()[0],command=input(),fn='c01_failure_'+randomUUID().replaceAll('-','');
 sql(`create function public.${fn}() returns trigger language plpgsql as $$begin if new.aggregate_id='${id}' and new.topic='order.cancelled' then raise exception 'C01 test failure';end if;return new;end;$$;create trigger ${fn} before insert on public.outbox_events for each row execute function public.${fn}();`);
 try {await expect(cancelOwnerOrder(owner(),id,command)).rejects.toMatchObject({code:'INTERNAL_ERROR'});
  expect(sql(`select status||':'||version from public.orders where id='${id}'`)).toBe('accepted:1');expect(sql(`select count(*) from public.order_events where order_id='${id}'`)).toBe('0');
  expect(sql(`select count(*) from public.operation_requests where store_id='${f.store}' and request_id='${command.requestId}'`)).toBe('0');
 } finally{sql(`drop trigger ${fn} on public.outbox_events;drop function public.${fn}();`);}
 expect((await cancelOwnerOrder(owner(),id,command)).order.status).toBe('cancelled');
 expect(()=>sql(`delete from public.order_events where order_id='${id}' and event_type='order.cancelled'`)).toThrow();
 expect(()=>sql(`update public.order_events set after_state='{}' where order_id='${id}' and event_type='order.cancelled'`)).toThrow();
});

it('P02 sync preserves 150-row windows, moves cancellation to history and keeps FIFO/counters',async()=>{
 sql(`update public.orders set status='completed' where store_id='${f.store}' and status in('accepted','preparing','ready')`);
 seed(170);const cache=new OrdersWindow({list:q=>getOwnerOrders(owner(),q),sync:q=>syncOwnerOrders(owner(),q)});
 await cache.refresh();await cache.loadMore();await cache.loadMore();expect(cache.getSnapshot().orders).toHaveLength(150);
 const history=new OrdersWindow({list:q=>getOwnerOrders(owner(),q),sync:q=>syncOwnerOrders(owner(),q)});history.reset({view:'history'});await history.refresh();
 const before=cache.getSnapshot(),target=before.orders[100];await cancelOwnerOrder(owner(),target.id,input(target.version));
 await cache.refresh();expect(cache.getSnapshot().orders).toHaveLength(149);expect(cache.getSnapshot().total).toBe(169);expect(cache.getSnapshot().orders.some(o=>o.id===target.id)).toBe(false);
 await cache.loadMore();expect(cache.getSnapshot().orders).toHaveLength(169);expect(cache.getSnapshot().nextCursor).toBeNull();
 await history.refresh();expect(history.getSnapshot().orders.some(o=>o.id===target.id)).toBe(true);
 expect((await getOwnerOrders(owner(),{view:'exceptions'})).orders).toHaveLength(0);
 expect((await claimNextOrder(owner(),{requestId:randomUUID()}))?.id).toBe(before.orders[0].id);
});

it('blocks expired/checkout/snapshot/unknown financial states, and cancel-vs-checkout does not invalidate a prepared bill',async()=>{
 const [id,other]=seed(2);
 const originalExpiry=sql(`select code_expires_at from public.table_sessions where id='${f.session}'`);
 sql(`update public.table_sessions set code_expires_at=clock_timestamp()-interval '1 second' where id='${f.session}'`);
 await expect(cancelOwnerOrder(owner(),id,input())).rejects.toMatchObject({code:'SESSION_EXPIRED'});
 sql(`update public.table_sessions set code_expires_at='${originalExpiry}' where id='${f.session}'`);
 // A pending/unknown intent attached to any round is conservatively financial evidence.
 const intent=randomUUID();sql(`insert into public.payment_intents(id,store_id,order_id,channel_hash,account_number,amount_vnd) values('${intent}','${f.store}','${id}','${f.browser}','00000000',30000)`);
 await expect(cancelOwnerOrder(owner(),id,input())).rejects.toMatchObject({code:'PAYMENT_REVIEW_REQUIRED'});
 sql(`begin;set local session_replication_role=replica;delete from public.payment_intents where id='${intent}';commit;`);
 const bill=await getOwnerSessionBill(owner(),f.session),begin={...scope(),sessionId:f.session,requestId:randomUUID(),expectedVersion:bill.session.version,expectedBillVersion:bill.billVersion};
 const pair=await Promise.all([concurrent(rpc(id,input())),concurrent(`select public.p5_session_execute('begin_checkout','${JSON.stringify(begin)}');`)]);
 const cancel=JSON.parse(pair[0]),checkout=JSON.parse(pair[1]);expect(Boolean(cancel.data)&&Boolean(checkout.data)).toBe(false);
 if(!checkout.data){expect(cancel.data).toBeDefined();expect(checkout.error).toBe('BILL_CHANGED');
  const now=await getOwnerSessionBill(owner(),f.session);await settleSession(owner(),f.session,{requestId:randomUUID(),action:'begin_checkout',expectedVersion:now.session.version,expectedBillVersion:now.billVersion});
 }
 await expect(cancelOwnerOrder(owner(),other,input())).rejects.toMatchObject({code:'SESSION_CHECKOUT_PENDING'});
 const prepared=await getOwnerSessionBill(owner(),f.session);await settleSession(owner(),f.session,{requestId:randomUUID(),action:'cancel_checkout',expectedVersion:prepared.session.version});
 await expect(cancelOwnerOrder(owner(),other,input())).rejects.toMatchObject({code:'PAYMENT_REVIEW_REQUIRED'});
 const detail=(await getOwnerOrders(owner(),{orderId:other})).detail!;expect(detail.cancellation).toMatchObject({canCancel:false,blockedReason:'PAYMENT_REVIEW_REQUIRED'});
});

it('paid checkout/receipt/closed sessions stay immutable under cancel vs confirm/close races',async()=>{
 const sample=await fixture(3),who={storeId:sample.store,authUserId:sample.actor},context={storeId:sample.store,ownerId:sample.actor};
 const cancelSql=(id:string,command:CancelOwnerOrderInput)=>`select public.p3_owner_order_cancel('${JSON.stringify({...context,orderId:id,...command})}');`;
 try {
  sql(`update public.orders set status='completed' where store_id='${sample.store}' and type='dine_in' and status in('accepted','preparing','ready')`);
  let bill=await getOwnerSessionBill(who,sample.session);
  await settleSession(who,sample.session,{requestId:randomUUID(),action:'begin_checkout',expectedVersion:bill.session.version,expectedBillVersion:bill.billVersion});
  bill=await getOwnerSessionBill(who,sample.session);
  const target=bill.orders.find(o=>o.status==='completed')!,key=input(target.version);
  const confirmation={...context,sessionId:sample.session,requestId:randomUUID(),expectedVersion:bill.session.version,expectedBillVersion:bill.billVersion,paymentMethod:'cash',receivedConfirmed:true};
  const results=await Promise.all([concurrent(cancelSql(target.id,key)),concurrent(`select public.p5_session_execute('confirm_received','${JSON.stringify(confirmation)}');`)]);
  expect(JSON.parse(results[0]).error).toBe('INVALID_STATE_TRANSITION');expect(JSON.parse(results[1]).data.settlement.status).toBe('succeeded');
  bill=await getOwnerSessionBill(who,sample.session);expect(bill.session.paymentStatus).toBe('paid');
  const close={...context,sessionId:sample.session,requestId:randomUUID(),expectedVersion:bill.session.version,confirm:true};
  const closing=await Promise.all([concurrent(cancelSql(target.id,input(bill.orders.find(o=>o.id===target.id)!.version))),concurrent(`select public.p5_session_execute('close','${JSON.stringify(close)}');`)]);
  expect(JSON.parse(closing[0]).error).toBe('INVALID_STATE_TRANSITION');expect(JSON.parse(closing[1]).data.bill.session.status).toBe('closed');
  const receipt=sql(`select bill from public.session_receipts where table_session_id='${sample.session}'`);expect(receipt).not.toBe('');
  await expect(cancelOwnerOrder(who,target.id,input())).rejects.toBeDefined();expect(sql(`select bill from public.session_receipts where table_session_id='${sample.session}'`)).toBe(receipt);
 } finally {
  sql(`begin;set local session_replication_role=replica;delete from public.session_settlement_audit_log where store_id='${sample.store}';delete from public.session_receipt_access where store_id='${sample.store}';delete from public.session_receipts where store_id='${sample.store}';delete from public.session_settlements where store_id='${sample.store}';delete from public.session_checkout_snapshots where store_id='${sample.store}';delete from public.outbox_events where aggregate_id='${sample.session}';commit;`);
  await sample.cleanup();
 }
});
