import { execFileSync } from "node:child_process";
import { createECDH, randomBytes, randomUUID } from "node:crypto";
import { beforeAll, afterAll, beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { PayOS } from "@payos/node";
import { createCustomerOrder, receivePayosWebhook } from "@/server/payments/service";
import { createDineInOrder } from "@/server/orders/service";
import { claimNextOrder, getOwnerOrders, markOwnerOrderReady } from "@/server/orders/owner-service";
import { openTableSession, verifyTableSession } from "@/server/table-sessions/service";
import { requestTakeawayCash, confirmTakeawayCash } from "@/server/payments/takeaway-cash";
import { hashSecret } from "@/server/security/crypto";
import { pushRpc } from "@/server/push/database";
import { currentPushDevice, queuePushTest, removePushDevice, updatePushPreferences } from "@/server/push/service";
import { pushHash, sealSubscription, subscriptionAad } from "@/server/push/crypto";
import { dispatchPushBatch } from "@/server/push/dispatcher";
import * as transport from "@/server/push/transport";
import type { PushOwner } from "@/server/push/service";
import type { OrderDetail } from "@contracts";
import type { GuestRequestContext } from "@/server/security/request-context";

const status=JSON.parse(execFileSync(process.execPath,["node_modules/supabase/dist/supabase.js","status","-o","json"],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}));
if(status.API_URL!=="http://127.0.0.1:15421")throw Error("P01 requires disposable local Supabase");
const sql=(input:string)=>execFileSync("docker",["exec","-i","supabase_db_qr-ordering-p1c02-local","psql","-U","postgres","-d","postgres","-Atq","-v","ON_ERROR_STOP=1"],{input,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
const store=randomUUID(),otherStore=randomUUID(),actor=randomUUID(),otherActor=randomUUID(),ses=randomUUID(),ses2=randomUUID(),otherSes=randomUUID();
const category=randomUUID(),item=randomUUID(),qr=randomUUID(),table=randomUUID(),tableQr=randomUUID();
const owner:PushOwner={storeId:store,authUserId:actor,sessionId:ses};
const token=randomBytes(32).toString("base64url"),token2=randomBytes(32).toString("base64url");
const guests:GuestRequestContext[]=[],txs:string[]=[],testIds:string[]=[];
const bankAccount="12345678",checksumKey="P01_TEST_ONLY_NOT_REAL";
const sdk=new PayOS({clientId:"TEST_ONLY",apiKey:"TEST_ONLY",checksumKey,logLevel:"off"});
const admin=createClient(status.API_URL,status.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const claimed=()=>JSON.parse(sql(`select coalesce(json_agg(id),'[]') from public.push_notification_deliveries where status='inflight' and subscription_id in(select id from public.owner_push_subscriptions where store_id='${store}')`));
function guest(){const t=randomBytes(32).toString("base64url"),g={token:t,browserHash:hashSecret(t),grantProof:hashSecret(`qr-guest-grant-v1:${t}`),isNew:false};guests.push(g);sql(`insert into public.guest_browser_contexts(token_hash) values('${g.browserHash}')`);return g;}
function subscription(){const ec=createECDH("prime256v1");ec.generateKeys();return {endpoint:`https://fcm.googleapis.com/fcm/send/P01_TEST_ONLY_${randomUUID()}`,expirationTime:null,keys:{p256dh:ec.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")}};}
async function register(o=owner,t=token,value=subscription()){
 const deviceHash=pushHash(t),endpointHash=pushHash(value.endpoint),sealed=sealSubscription(value,subscriptionAad(o.storeId,o.authUserId,deviceHash,endpointHash));
 return pushRpc("push_owner_execute","upsert",{ownerId:o.authUserId,storeId:o.storeId,sessionId:o.sessionId,deviceHash,endpointHash,subscriptionCiphertext:sealed.artifact,encryptionKeyId:sealed.keyId,vapidKeyId:"v1",expirationAt:null});
}
function command(code=qr){return {qrCode:code,clientRequestId:randomUUID(),menuRevision:sql(`select menu_revision from public.stores where id='${store}'`),items:[{menuItemId:item,quantity:1,optionIds:[],note:null}],note:null};}
async function pending(){const g=guest();return {g,order:await createCustomerOrder(command(),g)};}
async function bank(o:OrderDetail,extra:Record<string,unknown>={}){const r=JSON.parse(sql(`select json_build_object('reference',provider_reference,'link',provider_link_id) from public.payment_intents where order_id='${o.id}'`));const data={orderCode:Number(r.reference),amount:o.totalVnd,description:"P01 fixture",accountNumber:bankAccount,reference:randomUUID(),transactionDateTime:sql("select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI:SS')"),currency:"VND",paymentLinkId:r.link??randomBytes(16).toString("hex"),code:"00",...extra};txs.push(data.reference);return {code:"00",success:true,data,signature:await sdk.crypto.createSignatureFromObj(data,checksumKey)};}
const dispatch=(action:string,input:Record<string,unknown>={})=>pushRpc<unknown>("push_dispatch_execute",action,{vapidKeyId:"v1",...input});
const events=(order:string)=>JSON.parse(sql(`select coalesce(json_agg(json_build_object('id',event_id,'type',event_type)),'[]') from public.push_events where aggregate_id='${order}'`));
beforeAll(()=>{
 const vapid=webpush.generateVAPIDKeys();
 for(const [k,v] of Object.entries({NEXT_PUBLIC_SUPABASE_URL:status.API_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY||status.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:status.SERVICE_ROLE_KEY,WEB_PUSH_ENABLED:"true",VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey,VAPID_SUBJECT:"mailto:p01@example.invalid",VAPID_KEY_ID:"v1",WEB_PUSH_ENCRYPTION_KEYS:JSON.stringify({v1:randomBytes(32).toString("base64")}),PAYOS_STORE_ID:store,PAYOS_CLIENT_ID:"TEST_ONLY",PAYOS_API_KEY:"TEST_ONLY",PAYOS_CHECKSUM_KEY:checksumKey,PAYOS_ACCOUNT_NUMBER:bankAccount,PAYMENT_RETURN_ORIGIN:"https://test.invalid",PICKUP_ENCRYPTION_KEYS:JSON.stringify({v1:randomBytes(32).toString("base64")}),PICKUP_HMAC_KEYS:JSON.stringify({v1:randomBytes(32).toString("base64")}),TABLE_SESSION_ENCRYPTION_KEYS:JSON.stringify({v1:randomBytes(32).toString("base64")}),TABLE_PIN_HMAC_KEYS:JSON.stringify({v1:randomBytes(32).toString("base64")})}))vi.stubEnv(k,String(v));
 sql(`notify pgrst,'reload schema';insert into public.stores(id,name) values('${store}','P01 disposable'),('${otherStore}','P01 other');
 insert into auth.users(id,email) values('${actor}','${actor}@example.invalid'),('${otherActor}','${otherActor}@example.invalid');
 insert into auth.sessions(id,user_id) values('${ses}','${actor}'),('${ses2}','${actor}'),('${otherSes}','${otherActor}');
 insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}'),('${otherStore}','${otherActor}');
 insert into public.qr_codes(store_id,type,public_code) values('${store}','takeaway','${qr}');
 insert into public.menu_categories(id,store_id,name) values('${category}','${store}','P01');
 insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','P01 guest-controlled <script>',25000);
 insert into public.dining_tables(id,store_id,label) values('${table}','${store}','P01');
 insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${table}','${tableQr}');`);
});
beforeEach(()=>{
 vi.restoreAllMocks();
 sql(`delete from public.security_rate_buckets where key_hash in(select encode(extensions.digest(k,'sha256'),'hex') from unnest(array['push:${actor}:test','push:${actor}:get','push:${actor}:upsert','push:${actor}:preferences','push:${actor}:remove','owner:${actor}:write','owner:${actor}:read','b02:${store}:${actor}','takeaway-create-store:${store}']) k);
 update public.push_notification_deliveries set status='dead',lease_token=null,lease_until=null where subscription_id in(select id from public.owner_push_subscriptions where store_id='${store}');`);
});
afterAll(()=>{
 vi.restoreAllMocks();
 sql(`begin;set local session_replication_role=replica;
 delete from public.push_notification_deliveries where event_id in(select event_id from public.push_events where store_id in('${store}','${otherStore}'));
 delete from public.push_events where store_id in('${store}','${otherStore}');delete from public.owner_push_subscriptions where store_id in('${store}','${otherStore}');
 delete from public.push_event_consumptions where event_id in(select id from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}'));
 delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.payment_intents where store_id='${store}') or aggregate_id in(select id from public.table_sessions where store_id='${store}');
 delete from public.payment_reconciliation_events where store_id='${store}';delete from public.takeaway_cash_requests where store_id='${store}';delete from public.cash_receipts where store_id='${store}';delete from public.payments where store_id='${store}';
 delete from public.payment_webhook_inbox where transaction_id in('${txs.join("','")}');delete from public.pickup_attempt_log where store_id='${store}';delete from public.pickup_credentials where store_id='${store}';
 delete from public.operation_requests where store_id='${store}';delete from public.order_events where store_id='${store}';delete from public.order_requests where store_id='${store}';delete from public.takeaway_requests where store_id='${store}';delete from public.payment_intents where store_id='${store}';delete from public.order_items where store_id='${store}';delete from public.orders where store_id='${store}';delete from public.ticket_counters where store_id='${store}';
 delete from public.session_code_deliveries where session_id in(select id from public.table_sessions where store_id='${store}');delete from public.guest_access where store_id='${store}';delete from public.table_sessions where store_id='${store}';delete from public.dining_tables where store_id='${store}';
 delete from public.qr_codes where store_id='${store}';delete from public.menu_items where store_id='${store}';delete from public.menu_categories where store_id='${store}';
 delete from public.owner_members where store_id in('${store}','${otherStore}');delete from public.stores where id in('${store}','${otherStore}');delete from auth.sessions where user_id in('${actor}','${otherActor}');delete from auth.users where id in('${actor}','${otherActor}');delete from public.guest_browser_contexts where token_hash in('${guests.map(g=>g.browserHash).join("','")}');commit;`);
 vi.unstubAllEnvs();
});
it("denies guest/authenticated table and RPC bypass; enforces owner/store and active session",async()=>{
 for(const role of ["anon","authenticated"]){for(const table of ["owner_push_subscriptions","push_events","push_notification_deliveries"])expect(()=>sql(`begin;set local role ${role};select * from public.${table};rollback;`)).toThrow();expect(()=>sql(`begin;set local role ${role};select public.push_owner_execute('get','{}');rollback;`)).toThrow();}
 await expect(register({...owner,storeId:otherStore})).rejects.toMatchObject({code:"FORBIDDEN"});await expect(register({...owner,sessionId:otherSes})).rejects.toMatchObject({code:"UNAUTHORIZED"});
});
it("upserts idempotently, supports independent devices, hides capabilities and removes current device only",async()=>{
 const value=subscription();await register(owner,token,value);await register(owner,token,value);await register({...owner,sessionId:ses2},token2);
 expect(sql(`select count(*) from public.owner_push_subscriptions where owner_id='${actor}'`)).toBe("2");
 const state=await currentPushDevice(owner,token);expect(state.status).toBe("active");expect(JSON.stringify(state)).not.toContain(value.endpoint);expect(JSON.stringify(state)).not.toContain("p256dh");
 await expect(register({...owner,storeId:otherStore,authUserId:otherActor,sessionId:otherSes},randomBytes(32).toString("base64url"),value)).rejects.toMatchObject({code:"SUBSCRIPTION_CONFLICT"});
 await removePushDevice(owner,token);await removePushDevice(owner,token);expect((await currentPushDevice({...owner,sessionId:ses2},token2)).status).toBe("active");await register(owner,token);
});
it("queues fixed-content tests only for current device, dedupes retry and rate limits new tests",async()=>{
 const id=randomUUID(),a=await queuePushTest(owner,token,id);testIds.push(a.eventId);expect(await queuePushTest(owner,token,id)).toEqual(a);
 expect(sql(`select count(*) from public.push_notification_deliveries where event_id='${a.eventId}'`)).toBe("1");
 await expect(queuePushTest(owner,null,randomUUID())).rejects.toMatchObject({code:"SUBSCRIPTION_REQUIRED"});
 await queuePushTest(owner,token,randomUUID());await expect(queuePushTest(owner,token,randomUUID())).rejects.toMatchObject({code:"RATE_LIMITED"});
});
it("dine-in new round emits one alert each; accepted/created replay does not duplicate push",async()=>{
 await register(owner,token);await register({...owner,sessionId:ses2},token2);
 const g=guest(),opened=await openTableSession(owner,table,{requestId:randomUUID()});await verifyTableSession(tableQr,opened.sessionCredential.sessionCode,g);
 const cmd=command(tableQr),first=await createDineInOrder(cmd,g);expect(await createDineInOrder(cmd,g)).toEqual(first);
 const round=await createDineInOrder(command(tableQr),g);await dispatch("materialize");await dispatch("materialize");
 expect(events(first.id)).toEqual([{id:expect.any(String),type:"dine_in_order"}]);expect(events(round.id)).toHaveLength(1);
 expect(sql(`select count(*) from public.push_notification_deliveries where event_id='${events(first.id)[0].id}'`)).toBe("2");
});
it("cash pending is waiting-only, zero FIFO; owner concurrent confirmation suppresses new-order alert",async()=>{
 const {g,order}=await pending(),request={requestId:randomUUID()};await requestTakeawayCash(order.id,request,g);await requestTakeawayCash(order.id,request,g);
 await dispatch("materialize");const queued=events(order.id);expect(queued.map((e:{type:string})=>e.type)).toEqual(["cash_requested"]);
 expect(sql(`select ticket_no is null from public.orders where id='${order.id}'`)).toBe("t");expect(sql(`select count(*) from public.cash_receipts where order_id='${order.id}'`)).toBe("0");
 const key={requestId:randomUUID(),receivedConfirmed:true as const};const results=await Promise.all(Array.from({length:20},()=>confirmTakeawayCash(order.id,key,owner)));expect(new Set(results.map(r=>r.ticketNo)).size).toBe(1);
 await dispatch("materialize");expect(events(order.id)).toEqual(queued);const jobs=await dispatch("claim") as Array<{eventId:string}>;expect(jobs.some(j=>j.eventId===queued[0].id)).toBe(false);
});
it("canonical kitchen-ready event respects the separate default-off device preference",async()=>{
 await register(owner,token);await register({...owner,sessionId:ses2},token2);
 await updatePushPreferences(owner,token,{kitchenUpdates:true});
 const preparing=await claimNextOrder(owner,{requestId:randomUUID()});expect(preparing).not.toBeNull();
 const ready=await markOwnerOrderReady(owner,preparing!.id,{requestId:randomUUID(),expectedVersion:preparing!.version});
 expect(ready.status).toBe("ready");await dispatch("materialize");
 const event=events(ready.id).find((e:{type:string})=>e.type==="kitchen_ready");expect(event).toBeDefined();
 expect(sql(`select count(*) from public.push_notification_deliveries where event_id='${event.id}'`)).toBe("1");
 expect(sql(`select s.device_hash from public.push_notification_deliveries d join public.owner_push_subscriptions s on s.id=d.subscription_id where event_id='${event.id}'`)).toBe(pushHash(token));
 await updatePushPreferences(owner,token,{kitchenUpdates:false});
});
it("verified amount mismatch produces a generic review alert with no paid/FIFO admission",async()=>{
 const {order}=await pending();const body=await bank(order,{amount:order.totalVnd+1000});
 await receivePayosWebhook(body);await receivePayosWebhook(body);await dispatch("materialize");
 expect(events(order.id).map((e:{type:string})=>e.type)).toEqual(["payment_review"]);
 expect(sql(`select status||':'||(ticket_no is null)::text from public.orders where id='${order.id}'`)).toBe("payment_exception:true");
});
it("verified payOS 20x webhook retries produce one accepted alert and never one for initial unpaid order",async()=>{
 const {order}=await pending();await dispatch("materialize");expect(events(order.id)).toEqual([]);const body=await bank(order);
 await Promise.all(Array.from({length:20},()=>receivePayosWebhook(body)));await dispatch("materialize");await dispatch("materialize");
 expect(events(order.id).map((e:{type:string})=>e.type)).toEqual(["takeaway_paid"]);
 expect(sql(`select count(*) from public.payments p join public.payment_intents i on i.id=p.intent_id where i.order_id='${order.id}'`)).toBe("1");
});
it("review hold after bank admission suppresses a queued paid alert and respects payment-alert device preference",async()=>{
 await updatePushPreferences(owner,token,{paymentAlerts:false});
 const {order}=await pending();await receivePayosWebhook(await bank(order));await dispatch("materialize");
 const ticket=sql(`select ticket_no from public.orders where id='${order.id}'`);expect(ticket).not.toBe("");
 await receivePayosWebhook(await bank(order,{amount:order.totalVnd+1000}));await dispatch("materialize");
 const review=events(order.id).find((e:{type:string})=>e.type==="payment_review");expect(review).toBeDefined();
 expect(sql(`select count(*) from public.push_notification_deliveries where event_id='${review.id}'`)).toBe("1");
 expect(sql(`select s.device_hash from public.push_notification_deliveries d join public.owner_push_subscriptions s on s.id=d.subscription_id where event_id='${review.id}'`)).toBe(pushHash(token2));
 const jobs=await dispatch("claim") as Array<{eventId:string}>;
 expect(jobs.some(j=>j.eventId===review.id)).toBe(true);
 const paid=events(order.id).find((e:{type:string})=>e.type==="takeaway_paid");expect(jobs.some(j=>j.eventId===paid.id)).toBe(false);
 expect(sql(`select ticket_no from public.orders where id='${order.id}'`)).toBe(ticket);
 await updatePushPreferences(owner,token,{paymentAlerts:true});
});
it("atomic fanout claims are unique across competing workers; crashed lease recovers and stale token cannot finish",async()=>{
 const {eventId}=await queuePushTest(owner,token,randomUUID());const claims=await Promise.all(Array.from({length:10},()=>dispatch("claim"))) as Array<Array<{deliveryId:string;leaseToken:string;eventId:string}>>;
 const all=claims.flat().filter(j=>j.eventId===eventId);expect(all).toHaveLength(1);const original=all[0];
 sql(`update public.push_notification_deliveries set lease_until=clock_timestamp()-interval '1 second' where id='${original.deliveryId}'`);
 const recovered=(await dispatch("claim") as typeof all).find(j=>j.eventId===eventId)!;expect(recovered.leaseToken).not.toBe(original.leaseToken);
 expect(await dispatch("success",{...original,providerStatus:201})).toBe(false);expect(await dispatch("success",{...recovered,providerStatus:201})).toBe(true);
 expect(sql(`select attempt_count from public.push_notification_deliveries where id='${original.deliveryId}'`)).toBe("2");
});
it("429 Retry-After/backoff bounded, 410 removes only affected device, never deletes business data",async()=>{
 const {eventId}=await queuePushTest(owner,token,randomUUID());const job=(await dispatch("claim") as Array<{eventId:string}>).find(j=>j.eventId===eventId)!;
 await dispatch("failure",{...job,providerStatus:429,error:"RATE_LIMITED",terminal:false,retryAfter:300});
 expect(Number(sql(`select extract(epoch from next_attempt_at-clock_timestamp())::int from public.push_notification_deliveries where event_id='${eventId}'`))).toBeGreaterThan(290);
 sql(`update public.push_notification_deliveries set next_attempt_at=clock_timestamp() where event_id='${eventId}'`);
 const retry=(await dispatch("claim") as Array<{eventId:string}>).find(j=>j.eventId===eventId)!;await dispatch("failure",{...retry,providerStatus:410,error:"PROVIDER_410",terminal:true});
 expect((await currentPushDevice(owner,token)).status).toBe("revoked");expect((await currentPushDevice({...owner,sessionId:ses2},token2)).status).toBe("active");
 await register(owner,token);
});
it("rechecks preference/membership/session revocation after claim; a second device session remains valid",async()=>{
 await register(owner,token);const {eventId}=await queuePushTest(owner,token,randomUUID());const job=(await dispatch("claim") as Array<{eventId:string;subscriptionUpdatedAt:string}>).find(j=>j.eventId===eventId)!;
 expect(await dispatch("authorize",job)).toBe(true);
 sql(`delete from public.owner_members where store_id='${store}' and auth_user_id='${actor}'`);expect(await dispatch("authorize",job)).toBe(false);sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}')`);
 sql(`update auth.sessions set not_after=clock_timestamp()-interval '1 second' where id='${ses}'`);expect(await dispatch("authorize",job)).toBe(false);expect((await currentPushDevice({...owner,sessionId:ses2},token2)).status).toBe("active");sql(`update auth.sessions set not_after=null where id='${ses}'`);
 await updatePushPreferences(owner,token,{orders:false});expect(await dispatch("authorize",job)).toBe(false);await updatePushPreferences(owner,token,{orders:true});
});
it("key rotation blocks old subscriptions and cleanup prunes only transport capability",async()=>{
 expect(await pushRpc("push_owner_execute","get",{ownerId:actor,storeId:store,sessionId:ses,deviceHash:pushHash(token),vapidKeyId:"v2"})).toMatchObject({status:"resubscribe_required"});
 await dispatch("cleanup",{vapidKeyId:"v2"});expect((await currentPushDevice(owner,token)).status).toBe("resubscribe_required");await register(owner,token);await register({...owner,sessionId:ses2},token2);
});
it("dispatcher transport failure leaves order visible and retryable; mock provider acceptance is not real delivery",async()=>{
 const {g,order}=await pending();await requestTakeawayCash(order.id,{requestId:randomUUID()},g);
 const {order:paid}=await pending();await receivePayosWebhook(await bank(paid));
 const waitingBefore=await getOwnerOrders(owner,{view:"exceptions",orderId:order.id});
 const queueBefore=await getOwnerOrders(owner,{view:"queue",orderId:paid.id});
 expect(waitingBefore.orders.some(o=>o.id===order.id)).toBe(true);expect(queueBefore.orders.some(o=>o.id===paid.id)).toBe(true);
 expect(waitingBefore.detail?.id).toBe(order.id);expect(queueBefore.detail?.id).toBe(paid.id);
 const send=vi.spyOn(transport,"sendWebPush").mockRejectedValue(Error("PRIVATE_ENDPOINT_MUST_NOT_LOG"));const r=await dispatchPushBatch();expect(r.retry).toBeGreaterThan(0);
 expect(sql(`select status from public.orders where id='${order.id}'`)).toBe("pending_payment");expect(send).toHaveBeenCalled();
 for(const [view,id,before]of[["exceptions",order.id,waitingBefore],["queue",paid.id,queueBefore]]as const){
  const reloaded=await getOwnerOrders(owner,{view,orderId:id});
  expect(reloaded.orders.some(o=>o.id===id)).toBe(true);expect(reloaded.detail).toEqual(before.detail);expect(reloaded.counts).toEqual(before.counts);
 }
 sql(`update public.push_notification_deliveries set next_attempt_at=clock_timestamp() where status='retry' and subscription_id in(select id from public.owner_push_subscriptions where store_id='${store}')`);
 send.mockResolvedValue({status:201,retryAfter:null});expect((await dispatchPushBatch()).providerAccepted).toBeGreaterThan(0);
 expect((await getOwnerOrders(owner,{view:"exceptions",orderId:order.id})).detail).toEqual(waitingBefore.detail);
 expect((await getOwnerOrders(owner,{view:"queue",orderId:paid.id})).detail).toEqual(queueBefore.detail);
});
it("Supabase local logout deletes only current Auth session, preventing closed-tab dispatch",async()=>{
 const email=`p01-${randomUUID()}@example.invalid`,password=randomUUID()+"aA!9";const made=await admin.auth.admin.createUser({email,password,email_confirm:true});if(made.error)throw Error("Auth fixture failed");
 const id=made.data.user!.id;
 try {
  const clients=[0,1].map(()=>createClient(status.API_URL,status.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}}));
  const logins=await Promise.all(clients.map(c=>c.auth.signInWithPassword({email,password})));expect(logins.every(r=>!r.error)).toBe(true);
  const sessionIds=logins.map(r=>JSON.parse(Buffer.from(r.data.session!.access_token.split(".")[1],"base64url").toString()).session_id);
  expect(sessionIds[0]).not.toBe(sessionIds[1]);expect((await clients[0].auth.signOut({scope:"local"})).error).toBeNull();
  expect(sql(`select public.push_session_valid('${id}','${sessionIds[0]}'),public.push_session_valid('${id}','${sessionIds[1]}')`)).toBe("f|t");
 } finally {await admin.auth.admin.deleteUser(id);}
});
it("quotas resist concurrent registration and active endpoints are unique",async()=>{
 const o={...owner,authUserId:otherActor,sessionId:otherSes,storeId:otherStore};
 const results=await Promise.allSettled(Array.from({length:15},()=>register(o,randomBytes(32).toString("base64url"))));
 expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(10);expect(sql(`select count(*) from public.owner_push_subscriptions where owner_id='${otherActor}' and status='active'`)).toBe("10");
 expect(claimed()).toEqual([]);
});
it("Auth account deletion removes only its transport capabilities without blocking deletion",async()=>{
 const uid=randomUUID(),sessionId=randomUUID(),device=randomBytes(32).toString("base64url");
 sql(`insert into auth.users(id,email) values('${uid}','${uid}@example.invalid');insert into auth.sessions(id,user_id) values('${sessionId}','${uid}');insert into public.owner_members(store_id,auth_user_id) values('${store}','${uid}')`);
 try {
  const o={authUserId:uid,sessionId,storeId:store};await register(o,device);const {eventId}=await queuePushTest(o,device,randomUUID());
  const otherBefore=sql(`select count(*) from public.owner_push_subscriptions where owner_id='${actor}'`);
  // Membership has its own application lifecycle. Remove it before Auth deletion.
  sql(`delete from public.owner_members where auth_user_id='${uid}';delete from auth.users where id='${uid}'`);
  expect(sql(`select count(*) from public.owner_push_subscriptions where owner_id='${uid}'`)).toBe("0");
  expect(sql(`select count(*) from public.push_notification_deliveries where event_id='${eventId}'`)).toBe("0");
  expect(sql(`select count(*) from public.owner_push_subscriptions where owner_id='${actor}'`)).toBe(otherBefore);
 } finally {sql(`delete from public.owner_members where auth_user_id='${uid}';delete from auth.users where id='${uid}'`);}
});
it("stops after six transport attempts, expires pending alerts and prunes only transport metadata",async()=>{
 await register(owner,token);const {eventId}=await queuePushTest(owner,token,randomUUID());
 for(let i=1;i<=6;i++){
  const job=(await dispatch("claim") as Array<{eventId:string;attempt:number}>).find(j=>j.eventId===eventId)!;
  expect(job.attempt).toBe(i);await dispatch("failure",{...job,error:"TEMPORARY",providerStatus:503,terminal:false});
  sql(`update public.push_notification_deliveries set next_attempt_at=clock_timestamp() where event_id='${eventId}'`);
 }
 expect(sql(`select status||':'||attempt_count from public.push_notification_deliveries where event_id='${eventId}'`)).toBe("dead:6");
 expect((await dispatch("claim") as Array<{eventId:string}>).some(j=>j.eventId===eventId)).toBe(false);
 const expired=await queuePushTest(owner,token,randomUUID());sql(`update public.push_events set expires_at=clock_timestamp()-interval '1 second' where event_id='${expired.eventId}'`);
 expect((await dispatch("claim") as Array<{eventId:string}>).some(j=>j.eventId===expired.eventId)).toBe(false);
 expect(sql(`select status from public.push_notification_deliveries where event_id='${expired.eventId}'`)).toBe("dead");
 const before=sql(`select (select count(*) from public.orders where store_id='${store}')||':'||(select count(*) from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}'))`);
 sql(`update public.push_events set expires_at=clock_timestamp()-interval '31 days' where event_id in('${eventId}','${expired.eventId}')`);await dispatch("cleanup");
 expect(sql(`select count(*) from public.push_events where event_id in('${eventId}','${expired.eventId}')`)).toBe("0");
 expect(sql(`select (select count(*) from public.orders where store_id='${store}')||':'||(select count(*) from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}'))`)).toBe(before);
});
