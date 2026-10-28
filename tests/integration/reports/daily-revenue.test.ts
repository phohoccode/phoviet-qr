import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDineInOrder } from "../../../src/server/orders/service";
import { getOwnerSessionBill, settleSession } from "../../../src/server/table-sessions/billing";
import { getDailyRevenue, dailyRevenueCsv } from "../../../src/server/reports/daily-revenue";
import { hashSecret } from "../../../src/server/security/crypto";
import type { DailyRevenueReport } from "../../../docs/contracts/types";

const status = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
if (status.API_URL !== "http://127.0.0.1:15421") throw Error("Refusing non-local revenue tests");
const args = ["exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1"];
const sql = (input: string) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const store = randomUUID(), actor = randomUUID(), table = randomUUID(), session = randomUUID(), category = randomUUID(), item = randomUUID(), code = randomUUID();
const token = randomBytes(32).toString("base64url"), guest = { token, browserHash: hashSecret(token), grantProof: hashSecret(`qr-guest-grant-v1:${token}`), isNew: false };
const owner = { storeId: store, authUserId: actor };

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = status.PUBLISHABLE_KEY || status.ANON_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = status.SERVICE_ROLE_KEY;
  sql(`insert into auth.users(id) values('${actor}');
    insert into public.stores(id,name,timezone) values('${store}','R01 Revenue Fixture','Asia/Ho_Chi_Minh');
    insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}');
    insert into public.dining_tables(id,store_id,label) values('${table}','${store}','Revenue table');
    insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${session}','${store}','${table}','${"a".repeat(64)}',clock_timestamp()+interval '24 hours');
    insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${table}','${code}');
    insert into public.menu_categories(id,store_id,name) values('${category}','${store}','Revenue category');
    insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','Revenue item',12345);
    insert into public.guest_browser_contexts(token_hash) values('${guest.browserHash}');
    insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at)
      values('${store}','${session}','${hashSecret(`${guest.grantProof}:${session}`)}','${guest.browserHash}',clock_timestamp()+interval '6 hours');`);
});
afterAll(() => sql(`begin;set local session_replication_role=replica;
  delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.table_sessions where store_id='${store}');
  delete from public.payments where store_id='${store}';delete from public.payment_webhook_inbox where event->>'reference' like 'r01-%';delete from public.payment_intents where store_id='${store}';
  delete from public.order_events where store_id='${store}';delete from public.order_requests where store_id='${store}';delete from public.session_receipt_access where store_id='${store}';delete from public.session_receipts where store_id='${store}';delete from public.session_settlement_audit_log where store_id='${store}';delete from public.session_settlements where store_id='${store}';delete from public.session_checkout_snapshots where store_id='${store}';delete from public.order_items where store_id='${store}';delete from public.orders where store_id='${store}';delete from public.ticket_counters where store_id='${store}';delete from public.guest_access where store_id='${store}';delete from public.guest_browser_contexts where token_hash='${guest.browserHash}';delete from public.table_sessions where store_id='${store}';delete from public.qr_codes where store_id='${store}';delete from public.dining_tables where store_id='${store}';delete from public.menu_items where store_id='${store}';delete from public.menu_categories where store_id='${store}';delete from public.owner_members where store_id='${store}';delete from public.stores where id='${store}';delete from auth.users where id='${actor}';commit;`));

it("reports paid dine-in settlement once, ignores unpaid day and reconciles category totals", async () => {
  const order = await createDineInOrder({ qrCode: code, clientRequestId: randomUUID(), menuRevision: sql(`select menu_revision from public.stores where id='${store}'`), items: [{ menuItemId: item, quantity: 2, optionIds: [], note: null }], note: null }, guest);
  sql(`update public.orders set status='completed' where id='${order.id}'`);
  const prepared = await getOwnerSessionBill(owner, session);
  await settleSession(owner, session, { action: "begin_checkout", requestId: randomUUID(), expectedVersion: prepared.session.version, expectedBillVersion: prepared.billVersion });
  const confirmed = await getOwnerSessionBill(owner, session);
  await settleSession(owner, session, { action: "confirm_received", requestId: randomUUID(), expectedVersion: confirmed.session.version, expectedBillVersion: confirmed.billVersion, paymentMethod: "cash", receivedConfirmed: true });
  const paid = await getOwnerSessionBill(owner, session);
  const date = sql(`select to_char(settled_at at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD') from public.session_settlements where table_session_id='${session}'`);
  const report = await getDailyRevenue(owner, date);
  expect(report).toMatchObject({ businessDate: date, timezone: "Asia/Ho_Chi_Minh", currency: "VND", reconciliation: { difference: 0, refundSupport: false } });
  expect(report.totals).toMatchObject({ netCollected: paid.totalVnd, grossItemSales: paid.totalVnd, attributedCategoryNet: paid.totalVnd, unallocatedAdjustments: 0, paidOrderCount: 1, paidSessionCount: 1, quantitySold: 2 });
  expect(report.categories).toEqual([{ categoryId: category, categoryName: "Revenue category", quantity: 2, grossItemSales: paid.totalVnd, attributedNet: paid.totalVnd }]);
  const empty = await getDailyRevenue(owner, date === "2026-10-26" ? "2026-10-27" : "2026-10-26");
  expect(empty.totals.netCollected).toBe(0);
  expect(report.reconciliation.warnings.some(x => x.includes("refundSupport=false"))).toBe(true);
});

it("rejects invalid/cross-store report access and exports UTF-8 CSV safely", async () => {
  await expect(getDailyRevenue(owner, "2026-02-30")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  await expect(getDailyRevenue({ storeId: randomUUID(), authUserId: actor }, "2026-10-26")).rejects.toMatchObject({ code: "FORBIDDEN" });
  const sample: DailyRevenueReport = { businessDate: "2026-10-26", timezone: "Asia/Ho_Chi_Minh", currency: "VND", generatedAt: new Date().toISOString(), sourceOfTruth: "test", totals: { grossItemSales: 1, netCollected: 1, attributedCategoryNet: 1, unallocatedAdjustments: 0, paidOrderCount: 1, paidSessionCount: 0, quantitySold: 1 }, categories: [{ categoryId: null, categoryName: "=unsafe", quantity: 1, grossItemSales: 1, attributedNet: 1 }], channels: [], paymentMethods: [], reconciliation: { difference: 0, warnings: [], refundSupport: false } };
  const csv = dailyRevenueCsv(sample);
  expect(csv.startsWith("\uFEFF")).toBe(true); expect(csv).toContain("'=unsafe"); expect(csv).toContain("grossItemSales");
});

it("uses takeaway paid_at for the business date and does not count a pre-payment order", async () => {
  const takeaway = randomUUID(), intent = randomUUID(), inbox = randomUUID();
  sql(`begin;set local session_replication_role=replica;
    insert into public.orders(id,store_id,type,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,version,created_at,updated_at)
      values('${takeaway}','${store}','takeaway','accepted','${randomUUID()}',9000,'2026-10-27','2026-10-27 00:10:00+07',777,1,1,'2026-10-26 23:55:00+07','2026-10-27 00:10:00+07');
    insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
      values('${store}','${takeaway}',1,'${item}','Revenue item',777,'[]',777,1,777);
    insert into public.payment_intents(id,store_id,order_id,provider,provider_reference,channel_hash,account_number,amount_vnd,currency,status,expires_at,create_attempts,needs_reconciliation,created_at,updated_at)
      values('${intent}','${store}','${takeaway}','payos','r01-${intent}','${'a'.repeat(64)}','1234',777,'VND','succeeded','2026-10-27 01:00:00+07',1,false,'2026-10-26 23:55:00+07','2026-10-27 00:10:00+07');
    insert into public.payment_webhook_inbox(id,provider,event_id,transaction_id,channel_hash,event,evidence,state,attempts,received_at,processed_at)
      values('${inbox}','payos','r01-event-${intent}','r01-tx-${intent}','${'a'.repeat(64)}',jsonb_build_object('reference','r01-${intent}'), '{}'::jsonb,'processed',1,'2026-10-27 00:10:00+07','2026-10-27 00:10:01+07');
    insert into public.payments(id,store_id,intent_id,provider,transaction_id,amount_vnd,currency,inbox_id,paid_at,recorded_at)
      values(gen_random_uuid(),'${store}','${intent}','payos','r01-tx-${intent}',777,'VND','${inbox}','2026-10-27 00:10:00+07','2026-10-27 00:10:01+07');commit;`);
  // The first test intentionally settles a dine-in session on the current
  // business date and the fixture is shared for the file lifetime. Scope this
  // assertion to the takeaway channel so it verifies the paid_at authority
  // without making the result depend on Vitest test order or the dine-in row.
  const report = await getDailyRevenue(owner, "2026-10-27", "takeaway");
  expect(report.totals.netCollected).toBe(777);
  expect(report.totals.paidOrderCount).toBe(1);
  expect(report.channels).toEqual([{ channel: "TAKEAWAY", netCollected: 777, paidOrderCount: 1, grossItemSales: 777, quantitySold: 1 }]);
  expect(report.reconciliation.difference).toBe(0);
});
