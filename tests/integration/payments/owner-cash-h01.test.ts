import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { legacyOwnerCashRpc } from "@/server/orders/legacy-owner-cash";
import { claimNextOrder, markOwnerOrderReady, completeOwnerOrder } from "@/server/orders/owner-service";
import { getDailyRevenue } from "@/server/reports/daily-revenue";
import { paymentDatabase } from "@/server/payments/database";
const status = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
if (status.API_URL !== "http://127.0.0.1:15421") throw Error("Historical cash fixtures require local Supabase");
const sql = (input: string) => execFileSync("docker", ["exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1"], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const store = randomUUID(), actor = randomUUID(), category = randomUUID(), item = randomUUID(), order = randomUUID(), key = randomUUID();
const owner = { storeId: store, authUserId: actor };
beforeAll(() => {
 for (const [k,v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY })) vi.stubEnv(k,String(v));
 sql(`insert into public.stores(id,name) values('${store}','Historical H01 fixture');
 insert into auth.users(id,email) values('${actor}','${actor}@example.invalid');
 insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}');
 insert into public.menu_categories(id,store_id,name) values('${category}','${store}','Historical');
 insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','Historical',25000);
 begin;
 insert into public.orders(id,store_id,type,order_source,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count)
 values('${order}','${store}','takeaway','owner_assisted','accepted','${key}',public.p3_next_ticket('${store}',current_date),current_date,clock_timestamp(),25000,1);
 insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
 values('${store}','${order}',1,'${item}','Historical',25000,'[]',25000,1,25000);
 insert into public.cash_receipts(store_id,order_id,actor_id,amount_vnd) values('${store}','${order}','${actor}',25000);
 insert into public.operation_requests(store_id,request_id,actor_id,operation,request_fingerprint,result_json)
 select '${store}','${key}','${actor}','h01.create',repeat('a',64),public.p3_order_view(o) from public.orders o where id='${order}'; commit;`);
});
afterAll(() => {
 sql(`begin; set local session_replication_role=replica;
 delete from public.outbox_events where aggregate_id='${order}'; delete from public.operation_requests where store_id='${store}'; delete from public.order_events where store_id='${store}';
 delete from public.cash_receipts where store_id='${store}'; delete from public.order_items where store_id='${store}'; delete from public.orders where store_id='${store}';
 delete from public.ticket_counters where store_id='${store}'; delete from public.menu_items where store_id='${store}'; delete from public.menu_categories where store_id='${store}';
 delete from public.owner_members where store_id='${store}'; delete from public.stores where id='${store}'; delete from auth.users where id='${actor}'; commit;`);
 vi.unstubAllEnvs();
});
it("retired independent H01 creation/quote/menu cannot write, while historical ambiguous-submit lookup survives", async () => {
 for (const action of ["create","quote","menu"]) {
  const r = await paymentDatabase().rpc("h01_cash_execute", { action, input: { storeId: store, ownerId: actor, requestId: randomUUID() } });
  expect(r.data?.error).toBe("VALIDATION_ERROR");
 }
 expect(sql("select to_regprocedure('public.h01_cash_quote(public.stores,jsonb)') is null")).toBe("t");
 expect(await legacyOwnerCashRpc(owner,"lookup",{requestId:key})).toMatchObject({id:order,paymentMethod:"cash"});
});
it("historical receipt remains immutable, contributes revenue once, and retains scoped READY handoff", async () => {
 const date = sql("select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD')");
 const report = await getDailyRevenue(owner,date,"takeaway"); expect(report.totals.netCollected).toBe(25000);
 expect(await legacyOwnerCashRpc(owner,"reconcile",{businessDate:date})).toEqual([{actorId:actor,businessDate:date,amountVnd:25000,receiptCount:1}]);
 expect(() => sql(`delete from public.cash_receipts where order_id='${order}'`)).toThrow();
 const claimed = await claimNextOrder(owner,{requestId:randomUUID()}); expect(claimed?.id).toBe(order);
 const ready = await markOwnerOrderReady(owner,order,{requestId:randomUUID(),expectedVersion:claimed!.version});
 const command = {type:"owner_cash" as const,requestId:randomUUID(),expectedVersion:ready.version};
 const done = await completeOwnerOrder(owner,order,command); expect(done.status).toBe("completed");
 expect(await completeOwnerOrder(owner,order,command)).toEqual(done);
 await expect(completeOwnerOrder({...owner,storeId:randomUUID()},order,command)).rejects.toMatchObject({code:"FORBIDDEN"});
});
