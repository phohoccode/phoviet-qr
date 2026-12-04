import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PayOS } from "@payos/node";
import { createCustomerOrder, getCustomerPayment, getTakeawayOrder, receivePayosWebhook, provisionPayment, syncCustomerPayosCancellation, renewCustomerPayment } from "@/server/payments/service";
import { requestTakeawayCash, confirmTakeawayCash } from "@/server/payments/takeaway-cash";
import { PayosGateway } from "@/server/payments/payos";
import { paymentDatabase, paymentRpc } from "@/server/payments/database";
import { getOwnerOrders, syncOwnerOrders, markOwnerOrderReady, completeOwnerOrder } from "@/server/orders/owner-service";
import { getDailyRevenue } from "@/server/reports/daily-revenue";
import { hashSecret } from "@/server/security/crypto";
import { paymentUiFromOrder } from "@/features/realtime/payment-snapshot";
import type { GuestRequestContext } from "@/server/security/request-context";
import type { OrderDetail } from "@contracts";

const status = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
if (status.API_URL !== "http://127.0.0.1:15421") throw Error("B02 requires disposable local Supabase only");
const sql = (input: string) => execFileSync("docker", ["exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1"], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const store = randomUUID(), actor = randomUUID(), category = randomUUID(), item = randomUUID(), qr = randomUUID();
const outsider = randomUUID(), otherStore = randomUUID();
const owner = { storeId: store, authUserId: actor };
const bankAccount = "12345678", checksumKey = "B02_TEST_ONLY_NOT_REAL";
const sdk = new PayOS({ clientId: "TEST_ONLY", apiKey: "TEST_ONLY", checksumKey, logLevel: "off" });
const devices: GuestRequestContext[] = [], txs: string[] = [];
const command = () => ({ requestId: randomUUID(), receivedConfirmed: true as const });
function guest() {
  const token = randomBytes(32).toString("base64url"), g = { token, browserHash: hashSecret(token), grantProof: hashSecret(`qr-guest-grant-v1:${token}`), isNew: false };
  devices.push(g); sql(`insert into public.guest_browser_contexts(token_hash) values('${g.browserHash}')`); return g;
}
async function pending() {
  const g = guest();
  const order = await createCustomerOrder({ qrCode: qr, clientRequestId: randomUUID(), menuRevision: sql(`select menu_revision from public.stores where id='${store}'`), items: [{ menuItemId: item, quantity: 2, optionIds: [], note: null }], note: null }, g);
  if (order.payment.kind !== "takeaway") throw Error("takeaway expected");
  return { g, order, intentId: order.payment.intentId };
}
async function bankEvent(o: OrderDetail) {
  const row = JSON.parse(sql(`select json_build_object('reference',provider_reference,'link',provider_link_id) from public.payment_intents where order_id='${o.id}'`));
  const data = { orderCode: Number(row.reference), amount: o.totalVnd, description: "B02 fixture", accountNumber: bankAccount, reference: randomUUID(), transactionDateTime: sql("select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI:SS')"), currency: "VND", paymentLinkId: row.link ?? randomBytes(16).toString("hex"), code: "00" };
  txs.push(data.reference); return { code: "00", success: true, data, signature: await sdk.crypto.createSignatureFromObj(data, checksumKey) };
}
const count = (table: string, id: string) => Number(sql(`select count(*) from public.${table} where order_id='${id}'`));
beforeAll(() => {
  for (const [key, value] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY, PAYOS_STORE_ID: store, PAYOS_CLIENT_ID: "TEST_ONLY", PAYOS_API_KEY: "TEST_ONLY", PAYOS_CHECKSUM_KEY: checksumKey, PAYOS_ACCOUNT_NUMBER: bankAccount, PAYMENT_RETURN_ORIGIN: "https://test.invalid", PICKUP_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString("base64") }), PICKUP_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString("base64") }) })) vi.stubEnv(key, String(value));
  sql(`notify pgrst,'reload schema'; insert into public.stores(id,name) values('${store}','B02 disposable'),('${otherStore}','B02 other');
   insert into auth.users(id,email) values('${actor}','${actor}@example.invalid'),('${outsider}','${outsider}@example.invalid');
   insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}'),('${otherStore}','${outsider}');
   insert into public.qr_codes(store_id,type,public_code) values('${store}','takeaway','${qr}');
   insert into public.menu_categories(id,store_id,name) values('${category}','${store}','B02');
   insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','B02 fixture',25000);`);
});
beforeEach(() => {
  vi.restoreAllMocks();
  sql(`delete from public.security_rate_buckets where key_hash in(select encode(extensions.digest(k,'sha256'),'hex') from unnest(array['owner:${actor}:write','owner:${actor}:read','b02:${store}:${actor}','takeaway-create-store:${store}']) k)`);
});
afterAll(() => {
  vi.restoreAllMocks();
  sql(`begin; set local session_replication_role=replica;
   delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.payment_intents where store_id='${store}');
   delete from public.payment_reconciliation_events where store_id='${store}'; delete from public.takeaway_cash_requests where store_id='${store}';
   delete from public.operation_requests where store_id='${store}'; delete from public.order_events where store_id='${store}';
   delete from public.pickup_attempt_log where store_id='${store}'; delete from public.pickup_credentials where store_id='${store}';
   delete from public.cash_receipts where store_id='${store}'; delete from public.payments where store_id='${store}';
   delete from public.payment_webhook_inbox where transaction_id in('${txs.join("','")}');
   delete from public.takeaway_payment_renewals where store_id='${store}'; delete from public.takeaway_requests where store_id='${store}';
   delete from public.payment_intents where store_id='${store}'; delete from public.order_items where store_id='${store}'; delete from public.orders where store_id='${store}';
   delete from public.ticket_counters where store_id='${store}'; delete from public.qr_codes where store_id='${store}'; delete from public.menu_items where store_id='${store}'; delete from public.menu_categories where store_id='${store}';
   delete from public.owner_members where store_id in('${store}','${otherStore}'); delete from public.stores where id in('${store}','${otherStore}'); delete from auth.users where id in('${actor}','${outsider}');
   delete from public.guest_browser_contexts where token_hash in('${devices.map(g => g.browserHash).join("','")}'); commit;`);
  vi.unstubAllEnvs();
});

it("persists cash request on the same pending order; reload/private reads preserve capability and never pay or issue FIFO", async () => {
  const { order, g, intentId } = await pending(), input = { requestId: randomUUID() };
  expect(await requestTakeawayCash(order.id, input, g)).toMatchObject({ id: order.id, status: "pending_payment", cashPaymentRequested: true, ticketNo: null });
  expect(await requestTakeawayCash(order.id, input, g)).toMatchObject({ id: order.id, cashPaymentRequested: true });
  expect(await getTakeawayOrder(order.id, g, false)).toMatchObject({ cashPaymentRequested: true, paymentStatus: "pending" });
  expect(await getCustomerPayment(intentId, g)).toMatchObject({ cashPaymentRequested: true, status: "pending", checkoutUrl: null });
  expect(count("cash_receipts", order.id)).toBe(0);
  await expect(requestTakeawayCash(order.id, input, guest())).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
  await expect(requestTakeawayCash(order.id, { ...input, paid: true }, g)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  const prepareSpy = vi.spyOn(PayosGateway.prototype, "createPayment");
  await provisionPayment(intentId); expect(prepareSpy).not.toHaveBeenCalled();
});

it("owner confirms same order, admits straight into FIFO preparing queue, completes without 6-digit code and records revenue once", async () => {
  const { order, g, intentId } = await pending(), key = command();
  const before = await getOwnerOrders(owner, { view: "exceptions", orderId: order.id });
  expect(before.detail).toMatchObject({ canConfirmCash: true, status: "pending_payment" });
  const paid = await confirmTakeawayCash(order.id, key, owner);
  const refreshedWindow = await syncOwnerOrders(owner, { view: 'exceptions', endCursor: before.endCursor!, known: Object.entries(before.rowRevisions) });
  expect(refreshedWindow.removedIds).toContain(order.id);
  expect(refreshedWindow.orders.some(o => o.id === order.id)).toBe(false);
  expect(refreshedWindow.total).toBe(before.total - 1);
  expect(paid).toMatchObject({ id: order.id, status: "preparing", statusLabel: "Đang làm", paymentStatus: "paid", paymentMethod: "cash", payment: { kind: "takeaway", intentId, status: "paid", intentStatus: "succeeded" } });
  expect(paymentUiFromOrder(paid)).toBe("paid");
  expect(await getCustomerPayment(intentId, g)).toMatchObject({ status: "paid", paymentMethod: "cash" });
  expect(await getTakeawayOrder(order.id, g, false)).toMatchObject({ id: order.id, status: "preparing", paymentStatus: "paid", ticketNo: paid.ticketNo });
  expect((await getOwnerOrders(owner, { view: "exceptions" })).orders.some(o => o.id === order.id)).toBe(false);
  expect((await getOwnerOrders(owner, { view: "queue", status: "preparing" })).orders.some(o => o.id === order.id)).toBe(true);
  expect((await getOwnerOrders(owner, { view: "queue", status: "accepted" })).orders.some(o => o.id === order.id)).toBe(false);
  expect(count("cash_receipts", order.id)).toBe(1);
  expect(sql(`select count(*) from public.payments where intent_id='${intentId}'`)).toBe("0");
  expect(sql(`select count(*) from public.order_events where order_id='${order.id}' and event_type='order.preparing'`)).toBe("1");
  expect(sql(`select count(*) from public.outbox_events where aggregate_id='${order.id}' and topic='order.accepted'`)).toBe("1");
  expect(sql(`select count(*) from public.outbox_events where aggregate_id='${order.id}' and topic='order.preparing'`)).toBe("1");
  expect(sql(`select count(*) from public.outbox_events where aggregate_id='${intentId}' and topic='payment.updated'`)).toBe("1");
  expect(sql(`select count(*) from public.pickup_credentials where order_id='${order.id}'`)).toBe("0");
  const ready = await markOwnerOrderReady(owner, order.id, { requestId: randomUUID(), expectedVersion: paid.version });
  await expect(completeOwnerOrder(owner, order.id, { type: "owner_cash", requestId: randomUUID(), expectedVersion: ready.version })).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  const completed = await completeOwnerOrder(owner, order.id, { type: "takeaway", requestId: randomUUID(), expectedVersion: ready.version });
  expect(completed.status).toBe("completed");
  expect(await confirmTakeawayCash(order.id, key, owner)).toEqual(paid);
  await expect(confirmTakeawayCash(order.id, command(), owner)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
});

for (const concurrency of [20, 50]) it(`${concurrency} concurrent same-key confirmations commit one receipt/ticket/semantic accepted event`, async () => {
  const { order } = await pending(), key = command();
  const results = await Promise.all(Array.from({ length: concurrency }, () => confirmTakeawayCash(order.id, key, owner)));
  expect(new Set(results.map(o => o.id))).toEqual(new Set([order.id]));
  expect(new Set(results.map(o => o.ticketNo)).size).toBe(1); expect(count("cash_receipts", order.id)).toBe(1);
  expect(sql(`select count(*) from public.order_events where order_id='${order.id}' and event_type='order.accepted'`)).toBe("1");
  expect((await confirmTakeawayCash(order.id, key, owner)).id).toBe(order.id);
  const other = await pending();
  await expect(confirmTakeawayCash(other.order.id, key, owner)).rejects.toMatchObject({ code: "DUPLICATE_REQUEST_CONFLICT" });
});

it("50 distinct keys racing one order yield one success and 49 safe conflicts", async () => {
  const { order } = await pending();
  const results = await Promise.allSettled(Array.from({ length: 50 }, () => confirmTakeawayCash(order.id, command(), owner)));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(r => r.status === "rejected")).toHaveLength(49);
  expect(count("cash_receipts", order.id)).toBe(1);
});

it("scopes owner membership, rejects spoofed amount/paid and denies guest RPC/table access", async () => {
  const { order } = await pending();
  await expect(confirmTakeawayCash(order.id, command(), { storeId: otherStore, authUserId: outsider })).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
  await expect(confirmTakeawayCash(order.id, command(), { ...owner, authUserId: outsider })).rejects.toMatchObject({ code: "FORBIDDEN" });
  for (const extra of [{ amountVnd: 1 }, { paid: true }, { storeId: otherStore }, { receivedConfirmed: false }]) await expect(confirmTakeawayCash(order.id, { ...command(), ...extra }, owner)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  for (const role of ["anon", "authenticated"]) {
    expect(() => sql(`begin; set local role ${role}; select public.b02_cash_execute('confirm','{}'); rollback;`)).toThrow();
    for (const table of ["takeaway_cash_requests", "cash_receipts", "payment_reconciliation_events"]) expect(() => sql(`begin; set local role ${role}; select * from public.${table}; rollback;`)).toThrow();
  }
  expect(count("cash_receipts", order.id)).toBe(0);
});

it("rejects dine-in without creating cash, intent, FIFO or events", async () => {
  const table = randomUUID(), session = randomUUID(), order = randomUUID(), access = randomUUID(), browserHash = "c".repeat(64);
  sql(`begin;
   insert into public.guest_browser_contexts(token_hash) values('${browserHash}');
   insert into public.dining_tables(id,store_id,label) values('${table}','${store}','B02 dine-in');
   insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${session}','${store}','${table}','${"a".repeat(64)}',clock_timestamp()+interval '1 hour');
   insert into public.guest_access(id,store_id,scope_id,token_hash,browser_context_hash,expires_at) values('${access}','${store}','${session}','${"d".repeat(64)}','${browserHash}',clock_timestamp()+interval '1 hour');
   insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count)
    values('${order}','${store}','dine_in','${session}','${table}','B02 dine-in','accepted','${randomUUID()}',public.p3_next_ticket('${store}',current_date),current_date,clock_timestamp(),25000,1);
   insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
    values('${store}','${randomUUID()}','${browserHash}','${access}','${order}','${"e".repeat(64)}','{}');
   update public.table_sessions set claimed_by_guest_access_id='${access}',claimed_at=clock_timestamp(),claim_version=1 where id='${session}';
   insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
    values('${store}','${order}',1,'${item}','B02 dine-in',25000,'[]',25000,1,25000); commit;`);
  try {
    await expect(confirmTakeawayCash(order, command(), owner)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
    expect(count("cash_receipts", order)).toBe(0); expect(count("payment_intents", order)).toBe(0);
    expect(sql(`select count(*) from public.outbox_events where aggregate_id='${order}'`)).toBe("0");
  } finally {
    sql(`begin; set local session_replication_role=replica; delete from public.order_items where order_id='${order}'; delete from public.order_requests where order_id='${order}'; delete from public.orders where id='${order}'; delete from public.guest_access where id='${access}'; delete from public.guest_browser_contexts where token_hash='${browserHash}'; delete from public.table_sessions where id='${session}'; delete from public.dining_tables where id='${table}'; commit;`);
  }
});

it("blocks expired, cancelled, review-held and provider-paid/partial/uncertain/in-flight cases without cash writes", async () => {
  for (const state of ["expired", "cancelled", "review", "inflight", "unknown", "partial"]) {
    const { order, intentId } = await pending();
    if (state === "expired") sql(`begin; set local session_replication_role=replica; update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${intentId}'; commit;`);
    if (state === "cancelled") sql(`update public.orders set status='cancelled' where id='${order.id}'`);
    if (state === "review") sql(`update public.payment_intents set needs_reconciliation=true where id='${intentId}'`);
    if (["inflight", "unknown", "partial"].includes(state)) sql(`update public.payment_intents set create_attempts=1,lease_until=${state === "inflight" ? "clock_timestamp()+interval '30 seconds'" : "null"} where id='${intentId}'`);
    const cancel = vi.spyOn(PayosGateway.prototype, "cancelUnpaidPayment").mockImplementation(async () => { if (state === "unknown") throw Error("uncertain"); return false; });
    await expect(confirmTakeawayCash(order.id, command(), owner)).rejects.toMatchObject({ code: ["expired", "cancelled"].includes(state) ? "INVALID_STATE_TRANSITION" : "PAYMENT_REVIEW_REQUIRED" });
    expect(count("cash_receipts", order.id)).toBe(0); cancel.mockRestore();
  }
});

it("cancels issued QR before cash, freezes future provisioning, preserves safe same-key recovery", async () => {
  const { order, g, intentId } = await pending();
  sql(`update public.payment_intents set create_attempts=1,provider_link_id='${"b".repeat(32)}',checkout_url='https://pay.payos.vn/web/${"b".repeat(32)}' where id='${intentId}'`);
  const cancel = vi.spyOn(PayosGateway.prototype, "cancelUnpaidPayment").mockResolvedValue(true);
  const key = command(); await requestTakeawayCash(order.id, { requestId: randomUUID() }, g);
  expect(await confirmTakeawayCash(order.id, key, owner)).toMatchObject({ id: order.id, paymentMethod: "cash" });
  expect(cancel).toHaveBeenCalledWith(expect.any(String), 50000, "b".repeat(32));
  await confirmTakeawayCash(order.id, key, owner); expect(cancel).toHaveBeenCalledTimes(1);
});

it("blocks wrong provider channel after a credential/store rotation without invoking cancel", async () => {
  const { order, intentId } = await pending();
  sql(`update public.payment_intents set create_attempts=1 where id='${intentId}'`);
  const cancel = vi.spyOn(PayosGateway.prototype, "cancelUnpaidPayment").mockResolvedValue(true);
  vi.stubEnv("PAYOS_CLIENT_ID", "ROTATED_TEST_CHANNEL");
  try { await expect(confirmTakeawayCash(order.id, command(), owner)).rejects.toMatchObject({ code: "PAYMENT_REVIEW_REQUIRED" }); }
  finally { vi.stubEnv("PAYOS_CLIENT_ID", "TEST_ONLY"); }
  expect(cancel).not.toHaveBeenCalled(); expect(count("cash_receipts", order.id)).toBe(0);
});

it("bank wins first: cash conflicts and no cash receipt/revenue is inserted", async () => {
  const { order } = await pending(); await receivePayosWebhook(await bankEvent(order));
  await expect(confirmTakeawayCash(order.id, command(), owner)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  expect(count("cash_receipts", order.id)).toBe(0);
});

it("cash wins first: signed late bank transfer retained in reconciliation, one ticket/sale and review hold", async () => {
  const { order, intentId, g } = await pending(); await confirmTakeawayCash(order.id, command(), owner);
  const event = await bankEvent(order);
  expect(await receivePayosWebhook(event)).toMatchObject({ outcome: "recorded_exception" });
  expect(await receivePayosWebhook(event)).toMatchObject({ outcome: "duplicate" });
  expect(sql(`select count(*) from public.payments where intent_id='${intentId}'`)).toBe("0");
  expect(count("cash_receipts", order.id)).toBe(1); expect(count("payment_reconciliation_events", order.id)).toBe(1);
  expect(sql(`select reason from public.payment_reconciliation_events where order_id='${order.id}'`)).toBe("CASH_BANK_DOUBLE_PAYMENT");
  expect(sql(`select count(*) from public.outbox_events where aggregate_id='${order.id}' and topic='order.accepted'`)).toBe("1");
  const held = await getTakeawayOrder(order.id, g, false); expect(held).toMatchObject({ paymentStatus: "paid", paymentReviewRequired: true });
  expect(paymentUiFromOrder(held!)).toBe("review_required");
});

it("simultaneous signed bank/cash contention has exactly one settlement, no duplicate admission", async () => {
  for (let index = 0; index < 6; index++) {
    const { order, intentId } = await pending(), event = await bankEvent(order);
    await Promise.allSettled([confirmTakeawayCash(order.id, command(), owner), receivePayosWebhook(event)]);
    expect(Number(sql(`select (select count(*) from public.cash_receipts where order_id='${order.id}')+(select count(*) from public.payments where intent_id='${intentId}')`))).toBe(1);
    expect(sql(`select count(*) from public.order_events where order_id='${order.id}' and event_type='order.accepted'`)).toBe("1");
    expect(sql(`select state from public.payment_webhook_inbox where transaction_id='${event.data.reference}'`)).toMatch(/^(processed|exception)$/);
  }
});

it("rolls back receipt, paid, ticket and outbox when final operation write fails; retry recovers", async () => {
  const { order, intentId } = await pending(), key = command();
  sql(`create function public.b02_test_fail() returns trigger language plpgsql as $$begin if new.store_id='${store}' and new.operation='b02.confirm_cash' then raise exception 'B02_ROLLBACK'; end if; return new; end$$; create trigger b02_test_fail before insert on public.operation_requests for each row execute function public.b02_test_fail();`);
  try { await expect(confirmTakeawayCash(order.id, key, owner)).rejects.toBeDefined(); }
  finally { sql("drop trigger b02_test_fail on public.operation_requests; drop function public.b02_test_fail();"); }
  expect(count("cash_receipts", order.id)).toBe(0);
  expect(sql(`select status from public.payment_intents where id='${intentId}'`)).toBe("pending");
  expect(sql(`select ticket_no is null from public.orders where id='${order.id}'`)).toBe("t");
  expect(sql(`select count(*) from public.outbox_events where aggregate_id='${order.id}' and topic='order.accepted'`)).toBe("0");
  expect((await confirmTakeawayCash(order.id, key, owner)).id).toBe(order.id);
});

it("existing pending order settles after store/channel pause as payOS does; no new checkout bypass", async () => {
  const { order } = await pending(); sql(`update public.stores set accepting_orders=false,accept_takeaway=false where id='${store}'`);
  try {
    expect(await confirmTakeawayCash(order.id, command(), owner)).toMatchObject({ paymentStatus: "paid" });
    await expect(pending()).rejects.toMatchObject({ code: "STORE_NOT_ACCEPTING_ORDERS" });
  } finally { sql(`update public.stores set accepting_orders=true,accept_takeaway=true where id='${store}'`); }
});

it("dine-in and takeaway cash orders interleave uniformly in preparing FIFO queue", async () => {
  const table = randomUUID(), session = randomUUID(), tableQr = randomUUID(), dineId = randomUUID(), access = randomUUID(), br = "d".repeat(64);
  const { order: tk1 } = await pending();
  const tk1Paid = await confirmTakeawayCash(tk1.id, command(), owner);
  sql(`begin;
   insert into public.guest_browser_contexts(token_hash) values('${br}');
   insert into public.dining_tables(id,store_id,label) values('${table}','${store}','FIFO B02');
   insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${table}','${tableQr}');
   insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${session}','${store}','${table}','${"a".repeat(64)}',clock_timestamp()+interval '1 hour');
   insert into public.guest_access(id,store_id,scope_id,token_hash,browser_context_hash,expires_at) values('${access}','${store}','${session}','${"e".repeat(64)}','${br}',clock_timestamp()+interval '1 hour');
   update public.table_sessions set claimed_by_guest_access_id='${access}',claimed_at=clock_timestamp(),claim_version=1 where id='${session}';
   insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count)
    values('${dineId}','${store}','dine_in','${session}','${table}','FIFO B02','preparing','${randomUUID()}',public.p3_next_ticket('${store}',public.p3_service_date(clock_timestamp(),'Asia/Ho_Chi_Minh')),public.p3_service_date(clock_timestamp(),'Asia/Ho_Chi_Minh'),clock_timestamp(),25000,1);
   insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
    values('${store}','${randomUUID()}','${br}','${access}','${dineId}','${"f".repeat(64)}','{}');
   insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
    values('${store}','${dineId}',1,'${item}','B02 dine-in',25000,'[]',25000,1,25000); commit;`);
  const { order: tk2 } = await pending();
  const tk2Paid = await confirmTakeawayCash(tk2.id, command(), owner);
  try {
    const queue = await getOwnerOrders(owner, { view: "queue", status: "preparing" });
    const fifoIds = queue.orders.filter(o => [tk1.id, dineId, tk2.id].includes(o.id)).map(o => o.id);
    expect(fifoIds).toEqual([tk1.id, dineId, tk2.id]);
    expect(tk2Paid.ticketNo!).toBeGreaterThan(tk1Paid.ticketNo!);
  } finally {
    sql(`begin; set local session_replication_role=replica;
     delete from public.outbox_events where aggregate_id in('${tk1.id}','${tk2.id}','${dineId}');
     delete from public.order_events where order_id in('${tk1.id}','${tk2.id}','${dineId}');
     delete from public.operation_requests where store_id='${store}' and operation like 'owner_order.%';
     delete from public.order_items where order_id='${dineId}';
     delete from public.order_requests where order_id='${dineId}';
     delete from public.orders where id='${dineId}';
     delete from public.guest_access where id='${access}';
     delete from public.guest_browser_contexts where token_hash='${br}';
     delete from public.table_sessions where id='${session}';
     delete from public.qr_codes where store_id='${store}' and table_id='${table}';
     delete from public.dining_tables where id='${table}';
     commit;`);
  }
});

it("cash/payOS daily totals aggregate each receipt/payment once; bank reconciliation is not another sale", async () => {
  const date = sql("select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD')");
  const expectedCash = Number(sql(`select coalesce(sum(amount_vnd),0) from public.cash_receipts where store_id='${store}'`));
  const expectedBank = Number(sql(`select coalesce(sum(amount_vnd),0) from public.payments where store_id='${store}'`));
  const report = await getDailyRevenue(owner, date, "takeaway");
  expect(report.totals.netCollected).toBe(expectedCash + expectedBank);
  expect(report.paymentMethods.find(m => m.method === "CASH")?.netCollected).toBe(expectedCash);
  expect(report.paymentMethods.filter(m => m.method !== "CASH").reduce((sum, m) => sum + m.netCollected, 0)).toBe(expectedBank);
  expect(report.reconciliation.difference).toBe(0);
});

it("DB commit invariant rejects a second bank settlement on an already cash-paid order", async () => {
  const { order, intentId } = await pending(); await confirmTakeawayCash(order.id, command(), owner);
  const event = await bankEvent(order); const gateway = new PayosGateway();
  const parsed = gateway.parseEvent(await gateway.verifyWebhook(event));
  const { data } = await paymentDatabase().rpc("p4_ingest", { input: { event: parsed, evidence: event, channelHash: hashSecret("TEST_ONLY") } });
  expect(() => sql(`insert into public.payments(store_id,intent_id,provider,transaction_id,amount_vnd,currency,inbox_id,paid_at) values('${store}','${intentId}','payos','${parsed.transactionId}',50000,'VND','${data.data.id}',clock_timestamp())`)).toThrow();
  await paymentRpc("p4_process", { event_uuid: data.data.id });
});

it("blocks new cash takeaway requests when store profile disables enableCashTakeaway", async () => {
  const { order, g } = await pending();
  sql(`update public.stores set profile_config = coalesce(profile_config, '{}'::jsonb) || jsonb_build_object('features', coalesce(profile_config->'features', '{}'::jsonb) || '{"enableCashTakeaway": false}'::jsonb) where id='${store}'`);
  try {
    await expect(
      requestTakeawayCash(order.id, { requestId: randomUUID() }, g),
    ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  } finally {
    sql(`update public.stores set profile_config = coalesce(profile_config, '{}'::jsonb) || jsonb_build_object('features', coalesce(profile_config->'features', '{}'::jsonb) || '{"enableCashTakeaway": true}'::jsonb) where id='${store}'`);
  }
  expect(
    await requestTakeawayCash(order.id, { requestId: randomUUID() }, g),
  ).toMatchObject({ id: order.id, cashPaymentRequested: true });
});

it("syncCustomerPayosCancellation cancels non-cash PayOS link orders for renewal while preserving cash-requested orders", async () => {
  const { order: bankOrder, g: g1, intentId: intent1 } = await pending();
  const ref1 = sql(`select provider_reference from public.payment_intents where id='${intent1}'`);
  vi.spyOn(PayosGateway.prototype, "createPayment").mockResolvedValueOnce({
    paymentLinkId: "0123456789abcdef0123456789abcdef",
    checkoutUrl: "https://pay.payos.vn/web/0123456789abcdef0123456789abcdef",
    qrPayload: "QR_TEST_1",
    accountNumber: bankAccount,
  });
  await provisionPayment(intent1);

  vi.spyOn(PayosGateway.prototype, "getPaymentStatus").mockResolvedValueOnce({
    reference: ref1,
    amountVnd: bankOrder.totalVnd,
    paymentLinkId: "0123456789abcdef0123456789abcdef",
    status: "CANCELLED",
  });
  const cancelled = await syncCustomerPayosCancellation(intent1, g1);
  expect(cancelled).toMatchObject({ id: bankOrder.id, status: "cancelled", paymentStatus: "expired" });
  const renewed = await renewCustomerPayment(intent1, g1);
  expect(renewed.id).not.toBe(bankOrder.id);
  expect(renewed.status).toBe("pending_payment");

  // Cash-requested order must remain pending_payment even if PayOS link is observed CANCELLED
  const { order: cashOrder, g: g2, intentId: intent2 } = await pending();
  vi.spyOn(PayosGateway.prototype, "createPayment").mockResolvedValueOnce({
    paymentLinkId: "fedcba9876543210fedcba9876543210",
    checkoutUrl: "https://pay.payos.vn/web/fedcba9876543210fedcba9876543210",
    qrPayload: "QR_TEST_2",
    accountNumber: bankAccount,
  });
  await provisionPayment(intent2);
  await requestTakeawayCash(cashOrder.id, { requestId: randomUUID() }, g2);
  const preserved = await syncCustomerPayosCancellation(intent2, g2);
  expect(preserved).toMatchObject({ id: cashOrder.id, status: "pending_payment", cashPaymentRequested: true });
  // Even direct reconcile-triggered cancel_provider must keep cash-requested order intact
  expect(await paymentRpc("p4_cancel_provider_payment", { input: { intentId: intent2, channelHash: hashSecret("TEST_ONLY") } })).toMatchObject({ ok: true, cancelled: false });
  expect(await getTakeawayOrder(cashOrder.id, g2, false)).toMatchObject({ id: cashOrder.id, status: "pending_payment", cashPaymentRequested: true });
});
