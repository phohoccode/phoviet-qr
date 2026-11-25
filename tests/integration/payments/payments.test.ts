import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, beforeEach, afterAll, expect, it, vi } from "vitest";
import { PayOS } from "@payos/node";
import { createCustomerOrder, getCustomerPayment, getTakeawayOrder, receivePayosWebhook, provisionPayment, renewCustomerPayment } from "../../../src/server/payments/service";
import { PayosGateway } from "../../../src/server/payments/payos";
import { paymentRpc } from "../../../src/server/payments/database";
import { hashSecret } from "../../../src/server/security/crypto";
import { createDineInOrder } from "../../../src/server/orders/service";
import type { GuestRequestContext } from "../../../src/server/security/request-context";
import { getOwnerOrders, syncOwnerOrders, markOwnerOrderReady, completeOwnerOrder } from "../../../src/server/orders/owner-service";
import type { CreateOrderV1Input, OrderDetail } from "../../../docs/contracts/types";

// TEST ONLY. Local Docker DB + signed fixture events, never provider network.
// Run serially with HTTP scripts: reconcile can recover deliberately failed
// receipts between rollback assertions in a concurrent test process.
const status = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
if (status.API_URL !== "http://127.0.0.1:15421") throw Error("Refusing non-local payment tests");
const sql = (input: string) => execFileSync("docker", ["exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1"], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const store = randomUUID(), qr = randomUUID(), category = randomUUID(), item = randomUUID(), actor = randomUUID(), table = randomUUID(), session = randomUUID(), tableQr = randomUUID();
const checksumKey = "TEST_ONLY_PAYMENT_CHECKSUM_NOT_A_REAL_KEY", account = "12345678";
const sdk = new PayOS({ clientId: "TEST_ONLY_CLIENT", apiKey: "TEST_ONLY_API", checksumKey, logLevel: "off" });
const owner = { storeId: store, authUserId: actor };
const secondActor = randomUUID();
const secondOwner = { storeId: store, authUserId: secondActor };
const devices: GuestRequestContext[] = [];
const transactionIds: string[] = [];
function device(persist = true) {
  const token = randomBytes(32).toString("base64url");
  const context = { token, browserHash: hashSecret(token), grantProof: hashSecret(`qr-guest-grant-v1:${token}`), isNew: false };
  devices.push(context);
  if (persist) sql(`insert into public.guest_browser_contexts(token_hash) values('${context.browserHash}')`);
  return context;
}
function cmd(extra: Partial<CreateOrderV1Input> = {}): CreateOrderV1Input {
  return { qrCode: qr, clientRequestId: randomUUID(), menuRevision: sql(`select menu_revision from public.stores where id='${store}'`),
    items: [{ menuItemId: item, quantity: 2, optionIds: [], note: null }], note: null, ...extra };
}
const count = (relation: string) => Number(sql(`select count(*) from public.${relation} where store_id='${store}'`));
const intent = (o: OrderDetail) => { if (o.payment.kind !== "takeaway") throw Error("Expected takeaway"); return o.payment.intentId; };
const reference = (o: OrderDetail) => Number(sql(`select provider_reference from public.payment_intents where id='${intent(o)}'`));
async function webhook(o: OrderDetail, extra: Record<string, unknown> = {}) {
  const data = { orderCode: reference(o), amount: o.totalVnd, description: "QR ORDER", accountNumber: account,
    reference: randomUUID(), transactionDateTime: sql("select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI:SS')"),
    currency: "VND", paymentLinkId: randomBytes(16).toString("hex"), code: "00", desc: "success", ...extra };
  transactionIds.push(String(data.reference));
  return { code: "00", success: true, data, signature: await sdk.crypto.createSignatureFromObj(data, checksumKey) };
}
beforeAll(() => {
  for (const [key, value] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY, PAYOS_STORE_ID: store, PAYOS_CLIENT_ID: "TEST_ONLY_CLIENT", PAYOS_API_KEY: "TEST_ONLY_API", PAYOS_CHECKSUM_KEY: checksumKey,
    PAYOS_ACCOUNT_NUMBER: account, PAYMENT_RETURN_ORIGIN: "https://test.invalid",
    PICKUP_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString("base64") }),
    PICKUP_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString("base64") }) })) vi.stubEnv(key, String(value));
  sql(`notify pgrst,'reload schema';
   insert into public.stores(id,name) values('${store}','P4 TEST ONLY');
   insert into auth.users(id,email) values('${actor}','${actor}@test.invalid');
   insert into auth.users(id,email) values('${secondActor}','${secondActor}@test.invalid');
   insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}');
   insert into public.owner_members(store_id,auth_user_id) values('${store}','${secondActor}');
   insert into public.dining_tables(id,store_id,label) values('${table}','${store}','Test');
   insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${session}','${store}','${table}','${"a".repeat(64)}',clock_timestamp()+interval '24 hours');
   insert into public.qr_codes(store_id,type,public_code,table_id) values('${store}','takeaway','${qr}',null),('${store}','table','${tableQr}','${table}');
   insert into public.menu_categories(id,store_id,name) values('${category}','${store}','Menu');
   insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','Coffee',35000);`);
});
beforeEach(() => {
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN_ENABLED", "false");
  vi.stubEnv("OWNER_TAKEAWAY_QUICK_PIN", "");
  sql(`delete from public.security_rate_buckets where key_hash in(select encode(extensions.digest(k,'sha256'),'hex') from unnest(array['pickup-owner:${actor}','pickup-command:${actor}','owner:${actor}:write','owner:${actor}:read']) k)`);
});
afterAll(() => {
  sql(`begin;set local session_replication_role=replica;
   delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.payment_intents where store_id='${store}');
   delete from public.operation_requests where store_id='${store}';delete from public.order_events where store_id='${store}';
   delete from public.pickup_attempt_log where store_id='${store}';delete from public.pickup_credentials where store_id='${store}';
   delete from public.payments where store_id='${store}';delete from public.payment_webhook_inbox where transaction_id in('${transactionIds.join("','")}');
   delete from public.takeaway_payment_renewals where store_id='${store}';
   delete from public.payment_intents where store_id='${store}';delete from public.takeaway_requests where store_id='${store}';
   delete from public.order_requests where store_id='${store}';delete from public.order_items where store_id='${store}';delete from public.orders where store_id='${store}';
   delete from public.ticket_counters where store_id='${store}';delete from public.guest_access where store_id='${store}';delete from public.table_sessions where store_id='${store}';
   delete from public.qr_codes where store_id='${store}';delete from public.dining_tables where store_id='${store}';
   delete from public.menu_item_options where store_id='${store}';delete from public.menu_items where store_id='${store}';delete from public.menu_categories where store_id='${store}';
   delete from public.owner_members where store_id='${store}';delete from public.stores where id='${store}';delete from auth.users where id in('${actor}','${secondActor}');
   delete from public.guest_browser_contexts where token_hash in('${devices.map(d => d.browserHash).join("','")}');commit;`);
  vi.unstubAllEnvs();
});
it("pending snapshot has integer server price, scoped capability, no session or FIFO, immutable same-key replay", async () => {
  const guest = device(), input = cmd(), before = count("orders");
  const o = await createCustomerOrder(input, guest);
  expect(o).toMatchObject({ type: "takeaway", status: "pending_payment", ticketNo: null, totalVnd: 70000, tableSessionId: null, table: null, paymentStatus: "pending" });
  expect(o.payment).toMatchObject({ checkoutUrl: null, qrPayload: null, amountVnd: 70000 });
  expect(count("orders")).toBe(before + 1); expect(count("ticket_counters")).toBe(0);
  const retries = await Promise.all(Array.from({ length: 20 }, () => createCustomerOrder(input, guest)));
  retries.forEach(r => expect(r).toEqual(o));
  await expect(createCustomerOrder({ ...input, note: "changed" }, guest)).rejects.toMatchObject({ code: "DUPLICATE_REQUEST_CONFLICT" });
  await expect(getCustomerPayment(intent(o), device())).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
  expect(await getCustomerPayment(intent(o), guest)).toMatchObject({ status: "pending" });
  expect((await getOwnerOrders(owner)).orders).toHaveLength(0);
});
it("20 concurrent verified duplicate webhooks create exactly one ledger and one shared ticket", async () => {
  const guest = device(), input = cmd(), o = await createCustomerOrder(input, guest), body = await webhook(o), before = count("payments");
  const pendingWindow = await getOwnerOrders(owner, { view: 'exceptions' });
  const result = await Promise.all(Array.from({ length: 20 }, () => receivePayosWebhook(body)));
  expect(result.filter(r => r.outcome === "accepted")).toHaveLength(1);
  const paidWindow = await syncOwnerOrders(owner, { view: 'exceptions', endCursor: pendingWindow.endCursor!, known: Object.entries(pendingWindow.rowRevisions) });
  expect(paidWindow.removedIds).toContain(o.id);
  expect(paidWindow.total).toBe(pendingWindow.total - 1);
  expect(count("payments")).toBe(before + 1);
  expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "preparing", ticketNo: 1, paymentStatus: "paid" });
  expect(await createCustomerOrder(input, guest)).toEqual(o);
  const duplicateTx = { ...body.data, description: "changed delivery" };
  expect(await receivePayosWebhook({ ...body, data: duplicateTx, signature: await sdk.crypto.createSignatureFromObj(duplicateTx, checksumKey) })).toMatchObject({ outcome: "duplicate" });
  expect(sql(`select last_ticket from public.ticket_counters where store_id='${store}'`)).toBe("1");
  expect(sql(`select count(*) from public.pickup_credentials where order_id='${o.id}'`)).toBe("0");
  expect(sql(`select count(*) from public.order_events where order_id='${o.id}' and event_type='order.preparing'`)).toBe("1");
});

it("50 concurrent checkouts remain outside FIFO and never share reference/intent/order", async () => {
  const setupStarted = performance.now();
  const queueBefore = (await getOwnerOrders(owner)).orders.map(o => ({ id: o.id, status: o.status }));
  // The old setup launched Docker/psql twice per buyer, consuming the 30s
  // test budget before the actual load. Batch only fixture creation, preserving
  // all 50 independent principals and simultaneous real checkout requests.
  const template = cmd();
  const inputs = Array.from({ length: 50 }, () => ({ input: { ...template, clientRequestId: randomUUID() }, guest: device(false) }));
  sql(`insert into public.guest_browser_contexts(token_hash) values ${inputs.map(({ guest }) => `('${guest.browserHash}')`).join(",")}`);
  const setupMs = performance.now() - setupStarted;
  const before = count("orders");
  const latencies: number[] = [], started = performance.now();
  const orders = await Promise.all(inputs.map(async ({ input, guest }) => {
    const sent = performance.now();
    try { return await createCustomerOrder(input, guest); }
    finally { latencies.push(performance.now() - sent); }
  }));
  latencies.sort((a, b) => a - b);
  mkdirSync("docs/reports/evidence", { recursive: true });
  writeFileSync("docs/reports/evidence/I02_FIX01_PAYMENT_CHECKOUT50_TIMINGS.json", JSON.stringify({
    environment: "LOCAL_ONLY Docker PostgreSQL + PostgREST + Node22; no provider IO",
    concurrency: 50, successes: orders.length, applicationRetries: 0,
    setupMs: Math.round(setupMs), requestDurationMs: Math.round(performance.now() - started),
    p50Ms: Math.round(latencies[24]), p95Ms: Math.round(latencies[47]),
  }, null, 2) + "\n");
  expect(new Set(orders.map(o => o.id)).size).toBe(50); expect(new Set(orders.map(intent)).size).toBe(50);
  expect(count("orders")).toBe(before + 50); expect(orders.every(o => o.ticketNo === null)).toBe(true);
  expect(sql(`select count(distinct provider_reference)=count(*) from public.payment_intents where store_id='${store}'`)).toBe("t");
  // Pending takeaway orders stay outside the owner FIFO until verified payment.
  expect((await getOwnerOrders(owner)).orders.map(o => ({ id: o.id, status: o.status }))).toEqual(queueBefore);
});
it("mismatch/late/unknown evidence never issues tickets, failure cannot downgrade paid", async () => {
  for (const extra of [{ amount: 1 }, { currency: "USD" }]) {
    const guest = device(), o = await createCustomerOrder(cmd(), guest);
    expect(await receivePayosWebhook(await webhook(o, extra))).toMatchObject({ outcome: "recorded_exception" });
    expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "payment_exception", ticketNo: null });
  }
  const guest = device(), o = await createCustomerOrder(cmd(), guest);
  // TEST ONLY clock fixture. Evidence immutability remains enabled for all runtime roles.
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${intent(o)}';commit;`);
  await paymentRpc("p4_payment_execute", { action: "expire", input: { intentId: intent(o) } });
  expect(await getCustomerPayment(intent(o), guest)).toMatchObject({ status: "expired" });
  expect(await receivePayosWebhook(await webhook(o))).toMatchObject({ outcome: "recorded_exception" });
  expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "payment_exception", ticketNo: null });
  expect(await receivePayosWebhook(await webhook(o, { orderCode: 9000000000000000 }))).toMatchObject({ outcome: "recorded_exception" });
  expect(sql(`select last_ticket from public.ticket_counters where store_id='${store}'`)).toBe("1");
});
it("processing fault persists inbox, rolls back payment/ticket/outbox then succeeds on exact retry", async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest), body = await webhook(o), before = count("payments");
  sql(`create function public.p4_test_failure() returns trigger language plpgsql as $$ begin if new.id='${o.id}' and new.status='preparing' then raise exception 'TEST ONLY'; end if;return new;end; $$;
    create trigger p4_test_failure before update on public.orders for each row execute function public.p4_test_failure();`);
  try { await expect(receivePayosWebhook(body)).rejects.toMatchObject({ code: "INTERNAL_ERROR" }); }
  finally { sql("drop trigger p4_test_failure on public.orders;drop function public.p4_test_failure()"); }
  expect(count("payments")).toBe(before);
  expect(sql(`select state from public.payment_webhook_inbox where transaction_id='${body.data.reference}'`)).toBe("failed");
  expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "pending_payment", ticketNo: null });
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=(select received_at+interval '1 microsecond' from public.payment_webhook_inbox where transaction_id='${body.data.reference}') where id='${intent(o)}';commit;`);
  await paymentRpc("p4_payment_execute", { action: "expire", input: { intentId: intent(o) } });
  expect(await getCustomerPayment(intent(o), guest)).toMatchObject({ status: "pending" });
  expect(await receivePayosWebhook(body)).toMatchObject({ outcome: "accepted" });
  expect(count("payments")).toBe(before + 1);
});
it("TEST ONLY provider timeout preserves reference; retry recovers signed status/link without a second create or paid transition", async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest), id = intent(o), ref = reference(o);
  const recoveredLink = randomBytes(16).toString("hex");
  const create = vi.spyOn(PayosGateway.prototype, "createPayment").mockRejectedValue(Error("TEST ONLY provider timeout after remote commit"));
  const query = vi.spyOn(PayosGateway.prototype, "getPaymentStatus").mockResolvedValue({ status: "PENDING", amountVnd: o.totalVnd, reference: String(ref), paymentLinkId: recoveredLink });
  try {
    await provisionPayment(id);
    expect(await getCustomerPayment(id, guest)).toMatchObject({ status: "pending", checkoutUrl: null });
    expect(sql(`select create_attempts from public.payment_intents where id='${id}'`)).toBe("1");
    sql(`update public.payment_intents set lease_until=clock_timestamp()-interval '1 second' where id='${id}'`);
    await provisionPayment(id);
    expect(create).toHaveBeenCalledTimes(1); expect(query).toHaveBeenCalledWith(String(ref));
    expect(await getCustomerPayment(id, guest)).toMatchObject({ status: "pending", checkoutUrl: `https://pay.payos.vn/web/${recoveredLink}`, qrPayload: null });
    expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "pending_payment", ticketNo: null });
    expect(reference(o)).toBe(ref);
  } finally { create.mockRestore(); query.mockRestore(); }
});
it("TEST ONLY 20 concurrent provisioning calls share durable lease and never hold DB locks across provider IO", async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest), id = intent(o);
  const create = vi.spyOn(PayosGateway.prototype, "createPayment").mockImplementation(async () => {
    // The provider callback can take the admission lock because prepare already committed.
    sql(`begin;set local lock_timeout='500ms';select id from public.stores where id='${store}' for no key update;commit;`);
    return { paymentLinkId: randomBytes(16).toString("hex"), accountNumber: account, checkoutUrl: "https://pay.payos.vn/web/TEST_ONLY", qrPayload: "TEST_ONLY_NOT_A_PAYMENT_QR" };
  });
  try { await Promise.all(Array.from({ length: 20 }, () => provisionPayment(id))); expect(create).toHaveBeenCalledTimes(1); }
  finally { create.mockRestore(); }
  expect(await getCustomerPayment(id, guest)).toMatchObject({ status: "pending", qrPayload: "TEST_ONLY_NOT_A_PAYMENT_QR" });
});
it("merchant/link mismatch and signed failure cannot accept or downgrade; evidence/intent fields cannot be rewritten", async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest), id = intent(o);
  expect(await receivePayosWebhook(await webhook(o, { accountNumber: "99999999" }))).toMatchObject({ outcome: "recorded_exception" });
  expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "pending_payment", ticketNo: null });
  expect(await receivePayosWebhook(await webhook(o))).toMatchObject({ outcome: "accepted" });
  expect(await receivePayosWebhook(await webhook(o, { code: "99", paymentLinkId: sql(`select provider_link_id from public.payment_intents where id='${id}'`) }))).toMatchObject({ outcome: "ignored" });
  expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "preparing", paymentStatus: "paid" });
  expect(() => sql(`update public.payment_intents set amount_vnd=1 where id='${id}'`)).toThrow();
  expect(() => sql(`update public.payment_webhook_inbox set event='{}' where event->>'reference'='${reference(o)}'`)).toThrow();
  expect(() => sql(`update public.orders set ticket_no=ticket_no+1 where id='${o.id}'`)).toThrow();
});
it("provider configuration, store binding, zero price and stale menu fail before creating a payment", async () => {
  const guest = device(), before = count("orders");
  vi.stubEnv("PAYOS_API_KEY", "");
  try { await expect(createCustomerOrder(cmd(), guest)).rejects.toMatchObject({ code: "PAYMENT_PROVIDER_UNAVAILABLE" }); }
  finally { vi.stubEnv("PAYOS_API_KEY", "TEST_ONLY_API"); }
  vi.stubEnv("PAYOS_STORE_ID", randomUUID());
  try { await expect(createCustomerOrder(cmd(), guest)).rejects.toMatchObject({ code: "PAYMENT_PROVIDER_UNAVAILABLE" }); }
  finally { vi.stubEnv("PAYOS_STORE_ID", store); }
  await expect(createCustomerOrder(cmd({ menuRevision: "stale" }), guest)).rejects.toMatchObject({ code: "PRICE_CHANGED" });
  sql(`update public.menu_items set price_vnd=0 where id='${item}'`);
  try { await expect(createCustomerOrder(cmd(), guest)).rejects.toMatchObject({ code: "VALIDATION_ERROR" }); }
  finally { sql(`update public.menu_items set price_vnd=35000 where id='${item}'`); }
  expect(count("orders")).toBe(before);
});
it("server-observed underpayment cannot issue a ticket and becomes reconciliation exception at expiry", async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest), id = intent(o);
  await paymentRpc("p4_payment_execute", { action: "observe", input: { intentId: id, channelHash: hashSecret("TEST_ONLY_CLIENT"), status: "UNDERPAID" } });
  expect(await getCustomerPayment(id, guest)).toMatchObject({ status: "pending" });
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${id}';commit;`);
  await paymentRpc("p4_payment_execute", { action: "expire", input: { intentId: id } });
  expect(await getCustomerPayment(id, guest)).toMatchObject({ status: "exception", reconciliationRequired: true });
  expect(await getTakeawayOrder(o.id, guest, false)).toMatchObject({ status: "payment_exception", ticketNo: null });
});

it("expired takeaway renewal creates one new order/intent and keeps late-payment evidence isolated", async () => {
  const guest = device(), original = await createCustomerOrder(cmd(), guest), originalIntent = intent(original);
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${originalIntent}';commit;`);
  await paymentRpc("p4_payment_execute", { action: "expire", input: { intentId: originalIntent } });
  const replacement = await renewCustomerPayment(originalIntent, guest);
  expect(replacement).toMatchObject({ type: "takeaway", status: "pending_payment", totalVnd: original.totalVnd, paymentStatus: "pending" });
  expect(replacement.id).not.toBe(original.id);
  expect(intent(replacement)).not.toBe(originalIntent);
  const same = await Promise.all(Array.from({ length: 6 }, () => renewCustomerPayment(originalIntent, guest)));
  expect(new Set(same.map(order => order.id))).toEqual(new Set([replacement.id]));
  expect(Number(sql(`select count(*) from public.takeaway_payment_renewals where source_intent_id='${originalIntent}'`))).toBe(1);
  expect(Number(sql(`select count(*) from public.payment_intents where order_id in('${original.id}','${replacement.id}')`))).toBe(2);
  expect(reference(replacement)).not.toBe(reference(original));
  const link = randomBytes(16).toString('hex');
  const create = vi.spyOn(PayosGateway.prototype, 'createPayment').mockResolvedValue({
    paymentLinkId: link, accountNumber: account, checkoutUrl: `https://pay.payos.vn/web/${link}`, qrPayload: 'TEST_ONLY_RENEWED_QR',
  });
  try { await provisionPayment(intent(replacement)); } finally { create.mockRestore(); }
  expect(await getCustomerPayment(intent(replacement), guest)).toMatchObject({ status: 'pending', qrPayload: 'TEST_ONLY_RENEWED_QR' });
  expect(Date.parse(replacement.payment.kind === 'takeaway' ? replacement.payment.expiresAt : '')).toBeGreaterThan(Date.now());
  expect(await receivePayosWebhook(await webhook(original))).toMatchObject({ outcome: 'recorded_exception' });
  expect((await getTakeawayOrder(original.id, guest, false))?.ticketNo).toBeNull();
  expect(await getTakeawayOrder(replacement.id, guest, false)).toMatchObject({ status: 'pending_payment', ticketNo: null });
  expect(await receivePayosWebhook(await webhook(replacement, { paymentLinkId: link }))).toMatchObject({ outcome: 'accepted' });
});

it('renewal rejects foreign/expired grants and provider evidence; valid intents are reused and RPC is service-only', async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest);
  await expect(renewCustomerPayment(intent(o), device())).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  expect((await renewCustomerPayment(intent(o), guest)).id).toBe(o.id);
  await paymentRpc('p4_payment_execute', { action: 'observe', input: { intentId: intent(o), channelHash: hashSecret('TEST_ONLY_CLIENT'), status: 'UNDERPAID' } });
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${intent(o)}';commit;`);
  await expect(renewCustomerPayment(intent(o), guest)).rejects.toMatchObject({ code: 'PAYMENT_REVIEW_REQUIRED' });
  sql(`update public.takeaway_requests set access_expires_at=clock_timestamp()-interval '1 second' where order_id='${o.id}'`);
  await expect(renewCustomerPayment(intent(o), guest)).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  expect(sql("select has_function_privilege('anon','public.p4_renew_payment(jsonb)','execute'),has_function_privilege('authenticated','public.p4_renew_payment(jsonb)','execute'),has_function_privilege('service_role','public.p4_renew_payment(jsonb)','execute')")).toBe('f|f|t');
});

it('renewal revalidates price, availability and admission without committing partial orders', async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest);
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${intent(o)}';commit;`);
  const before = count('orders');
  sql(`update public.menu_items set price_vnd=price_vnd+1000 where id='${item}'`);
  try { await expect(renewCustomerPayment(intent(o), guest)).rejects.toMatchObject({ code: 'PRICE_CHANGED' }); }
  finally { sql(`update public.menu_items set price_vnd=price_vnd-1000 where id='${item}'`); }
  expect(count('orders')).toBe(before);
  sql(`update public.menu_items set available=false where id='${item}'`);
  try { await expect(renewCustomerPayment(intent(o), guest)).rejects.toMatchObject({ code: 'OUT_OF_STOCK' }); }
  finally { sql(`update public.menu_items set available=true where id='${item}'`); }
  sql(`update public.stores set accepting_orders=false where id='${store}'`);
  try { await expect(renewCustomerPayment(intent(o), guest)).rejects.toMatchObject({ code: 'STORE_NOT_ACCEPTING_ORDERS' }); }
  finally { sql(`update public.stores set accepting_orders=true where id='${store}'`); }
  expect(count('orders')).toBe(before);
  expect((await renewCustomerPayment(intent(o), guest)).id).not.toBe(o.id);
});

it('renewal waits for an unprocessed verified webhook instead of asking the buyer to pay twice', async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest), body = await webhook(o);
  const gateway = new PayosGateway();
  const event = gateway.parseEvent(await gateway.verifyWebhook(body));
  await paymentRpc('p4_ingest', { input: { event, evidence: body, channelHash: hashSecret('TEST_ONLY_CLIENT') } });
  sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where id='${intent(o)}';commit;`);
  const before = count('orders');
  await expect(renewCustomerPayment(intent(o), guest)).rejects.toMatchObject({ code: 'PAYMENT_REVIEW_REQUIRED' });
  expect(count('orders')).toBe(before);
});
it("mixed dine-in/takeaway share admission order, preparing FIFO queue and ready; pause does not reject already funded intent", async () => {
  const guest = device(), pending = await createCustomerOrder(cmd(), guest);
  sql(`insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at)
    values('${store}','${session}','${hashSecret(`${guest.grantProof}:${session}`)}','${guest.browserHash}',clock_timestamp()+interval '6 hours')`);
  const dine = await createDineInOrder(cmd({ qrCode: tableQr }), guest);
  expect(dine.status).toBe("preparing");
  sql(`update public.stores set accepting_orders=false where id='${store}'`);
  try { expect(await receivePayosWebhook(await webhook(pending))).toMatchObject({ outcome: "accepted" }); }
  finally { sql(`update public.stores set accepting_orders=true where id='${store}'`); }
  const take = await getTakeawayOrder(pending.id, guest, false) as OrderDetail;
  expect(take.status).toBe("preparing");
  expect(take.ticketNo).toBe(dine.ticketNo! + 1);
  const queue = await getOwnerOrders(owner, { view: "queue", status: "preparing" });
  expect(queue.orders.filter(o => o.type === "takeaway").every(o => o.paymentStatus === "paid")).toBe(true);
  const firstTakeaway = queue.orders.find(o => o.id === take.id)!;
  const ready = await markOwnerOrderReady(owner, firstTakeaway.id, { requestId: randomUUID(), expectedVersion: firstTakeaway.version });
  expect(ready.status).toBe("ready");
});

async function tracking(o: OrderDetail, guest: GuestRequestContext): Promise<OrderDetail> {
  const view = await getTakeawayOrder(o.id, guest, false);
  if (!view) throw Error("Expected takeaway order");
  return view;
}
async function paid() {
  const guest = device(), pending = await createCustomerOrder(cmd(), guest), body = await webhook(pending);
  await receivePayosWebhook(body);
  const order = await tracking(pending, guest);
  expect(order.status).toBe("preparing");
  expect(order.ticketNo).toBeGreaterThanOrEqual(1);
  return { guest, order, body };
}
async function ready(o: OrderDetail) {
  return markOwnerOrderReady(owner, o.id, { requestId: randomUUID(), expectedVersion: o.version });
}
const complete = (o: OrderDetail, requestId = randomUUID()) => completeOwnerOrder(owner, o.id,
  { requestId, expectedVersion: o.version, type: "takeaway" });
const state = (o: OrderDetail) => sql(`select status from public.orders where id='${o.id}'`);

it("takeaway completion enforces store/actor ownership, READY state, payment hold and version gates without pickup code", async () => {
  const p = await paid();
  await expect(completeOwnerOrder(owner, p.order.id, { requestId: randomUUID(), expectedVersion: p.order.version, type: "owner_cash" }))
    .rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  await expect(complete(p.order)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  const o = await ready(p.order);
  await expect(completeOwnerOrder(owner, o.id, { requestId: randomUUID(), expectedVersion: o.version, type: "owner_cash" }))
    .rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  const unpaidPending = await createCustomerOrder(cmd(), device());
  expect(() => sql(`update public.orders set status='completed' where id='${unpaidPending.id}'`)).toThrow();
  await expect(complete({ ...o, version: o.version - 1 })).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });

  const elsewhere = randomUUID(), stranger = randomUUID();
  sql(`insert into auth.users(id) values('${stranger}');insert into public.stores(id,name) values('${elsewhere}','FIX01 foreign');insert into public.owner_members(store_id,auth_user_id) values('${elsewhere}','${stranger}')`);
  const input = { requestId: randomUUID(), expectedVersion: o.version, type: "takeaway" as const };
  try {
    await expect(completeOwnerOrder({ storeId: elsewhere, authUserId: stranger }, o.id, input)).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
    await expect(completeOwnerOrder({ storeId: store, authUserId: stranger }, o.id, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(completeOwnerOrder(owner, randomUUID(), input)).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
    await expect(completeOwnerOrder(owner, "invalid", input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  } finally { sql(`delete from public.owner_members where store_id='${elsewhere}';delete from public.stores where id='${elsewhere}';delete from auth.users where id='${stranger}'`); }

  sql(`update public.payment_intents set needs_reconciliation=true where order_id='${o.id}'`);
  try {
    await expect(complete(o)).rejects.toMatchObject({ code: "PAYMENT_REVIEW_REQUIRED" });
  } finally { sql(`update public.payment_intents set needs_reconciliation=false where order_id='${o.id}'`); }

  await expect(completeOwnerOrder(owner, o.id, { requestId: randomUUID(), expectedVersion: o.version, type: "dine_in" })).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  expect(state(o)).toBe("ready");

  const guest = device(), dineTable = randomUUID(), dineSession = randomUUID(), dineQr = randomUUID();
  sql(`insert into public.dining_tables(id,store_id,label) values('${dineTable}','${store}','Takeaway isolated dine-in');
    insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${dineSession}','${store}','${dineTable}','${"a".repeat(64)}',clock_timestamp()+interval '24 hours');
    insert into public.qr_codes(store_id,type,public_code,table_id) values('${store}','table','${dineQr}','${dineTable}');
    insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at) values('${store}','${dineSession}','${hashSecret(`${guest.grantProof}:${dineSession}`)}','${guest.browserHash}',clock_timestamp()+interval '6 hours')`);
  const dine = await createDineInOrder(cmd({ qrCode: dineQr }), guest);
  await expect(complete(dine)).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });
  expect((await complete(o)).status).toBe("completed");
  await expect(complete(o)).rejects.toMatchObject({ code: "ORDER_ALREADY_COMPLETED" });
});

it("takeaway completion stays backward-compatible with historical pickup_credentials rows", async () => {
  const p = await paid(), o = await ready(p.order);
  const legacyCipher = JSON.stringify({ iv: "A".repeat(16), tag: `${"A".repeat(22)}==`, ciphertext: "A".repeat(8) });
  sql(`insert into public.pickup_credentials(order_id,store_id,code_hash,code_ciphertext,encryption_key_id,hmac_key_id,expires_at)
   values('${o.id}','${store}','${"a".repeat(64)}','${legacyCipher}'::jsonb,'v1','v1',clock_timestamp()+interval '1 hour')`);
  const completed = await complete(o);
  expect(completed.status).toBe("completed");
  expect(sql(`select verified_by='${actor}' and verified_at=completed_at from public.pickup_credentials where order_id='${o.id}'`)).toBe("t");
});
it("takeaway completion: 20 same-key completes, replay, conflict and 20 distinct-key concurrent races", async () => {
  const p = await paid(), o = await ready(p.order), request = randomUUID();
  const results = await Promise.all(Array.from({ length: 20 }, () => complete(o, request)));
  results.forEach(r => expect(r).toEqual(results[0]));
  expect(results[0]).toMatchObject({ status: "completed", paymentStatus: "paid", fulfillmentStatus: "collected", version: o.version + 1 });
  expect(await complete(o, request)).toEqual(results[0]);
  await expect(complete({ ...o, version: o.version + 1 }, request)).rejects.toMatchObject({ code: "DUPLICATE_REQUEST_CONFLICT" });
  await expect(complete(o)).rejects.toMatchObject({ code: "ORDER_ALREADY_COMPLETED" });
  expect(sql(`select count(*) from public.order_events where order_id='${o.id}' and event_type='order.completed'`)).toBe("1");
  expect(sql(`select count(*) from public.outbox_events where aggregate_id='${o.id}' and topic='order.completed'`)).toBe("1");

  const next = await paid(), nextReady = await ready(next.order);
  const races = await Promise.allSettled(Array.from({ length: 20 }, () => complete(nextReady)));
  expect(races.filter(r => r.status === "fulfilled")).toHaveLength(1);
  races.filter(r => r.status === "rejected").forEach(r => expect(r.reason).toMatchObject({ code: "ORDER_ALREADY_COMPLETED" }));
});

it("takeaway completion replay belongs to the initiating owner and rechecks current membership", async () => {
  const p = await paid(), o = await ready(p.order), requestId = randomUUID();
  const input = { requestId, expectedVersion: o.version, type: "takeaway" as const };
  const completed = await completeOwnerOrder(owner, o.id, input);
  await expect(completeOwnerOrder(secondOwner, o.id, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
  sql(`delete from public.owner_members where store_id='${store}' and auth_user_id='${actor}'`);
  try { await expect(completeOwnerOrder(owner, o.id, input)).rejects.toMatchObject({ code: "FORBIDDEN" }); }
  finally { sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${actor}')`); }
  expect(await completeOwnerOrder(owner, o.id, input)).toEqual(completed);
});

it("takeaway completion fault at outbox rolls back cleanly and same key then succeeds", async () => {
  const p = await paid(), o = await ready(p.order), request = randomUUID();
  sql(`create function public.pickup_test_failure() returns trigger language plpgsql as $$ begin if new.aggregate_id='${o.id}' and new.topic='order.completed' then raise exception 'TEST ONLY'; end if;return new;end; $$;
    create trigger pickup_test_failure before insert on public.outbox_events for each row execute function public.pickup_test_failure();`);
  try { await expect(complete(o, request)).rejects.toMatchObject({ code: "INTERNAL_ERROR" }); }
  finally { sql("drop trigger pickup_test_failure on public.outbox_events;drop function public.pickup_test_failure()"); }
  expect(state(o)).toBe("ready");
  expect(sql(`select count(*) from public.operation_requests where store_id='${store}' and request_id='${request}'`)).toBe("0");
  expect(sql(`select count(*) from public.order_events where order_id='${o.id}' and event_type='order.completed'`)).toBe("0");
  expect((await complete(o, request)).status).toBe("completed");
});

it("C04: a paid order held for extra payment leaves queue, exposes review, blocks ready and preserves ticket", async () => {
  const p = await paid();
  const extra = await webhook(p.order, { paymentLinkId: p.body.data.paymentLinkId });
  expect(await receivePayosWebhook(extra)).toMatchObject({ outcome: "recorded_exception" });
  const view = await tracking(p.order, p.guest);
  expect(view).toMatchObject({ status: "preparing", ticketNo: p.order.ticketNo, paymentReviewRequired: true,
    payment: { status: "paid", reconciliationRequired: true } });
  expect((await getOwnerOrders(owner)).orders.some(o => o.id === p.order.id)).toBe(false);
  expect((await getOwnerOrders(owner, { view: "exceptions" })).orders.some(o => o.id === p.order.id)).toBe(true);
  await expect(markOwnerOrderReady(owner, p.order.id, { requestId: randomUUID(), expectedVersion: view.version }))
    .rejects.toMatchObject({ code: "PAYMENT_REVIEW_REQUIRED" });
  const unclaimed = await paid();
  await receivePayosWebhook(await webhook(unclaimed.order, { paymentLinkId: unclaimed.body.data.paymentLinkId }));
  const eligible = await paid();
  expect((await ready(eligible.order)).status).toBe("ready");
  expect(sql(`select count(*) from public.order_events where order_id='${p.order.id}' and event_type='payment.review_required'`)).toBe("1");
  await receivePayosWebhook(extra);
  expect(sql(`select count(*) from public.order_events where order_id='${p.order.id}' and event_type='payment.review_required'`)).toBe("1");
});
it("C04: provisional provider PAID observation is cleared by authoritative verified payment", async () => {
  const guest = device(), o = await createCustomerOrder(cmd(), guest);
  await paymentRpc("p4_payment_execute", { action: "observe", input: { intentId: intent(o), channelHash: hashSecret("TEST_ONLY_CLIENT"), status: "PAID" } });
  await receivePayosWebhook(await webhook(o));
  expect(await tracking(o, guest)).toMatchObject({ status: "preparing", paymentReviewRequired: false,
    payment: { status: "paid", reconciliationRequired: false } });
  await paymentRpc("p4_payment_execute", { action: "observe", input: { intentId: intent(o), channelHash: hashSecret("TEST_ONLY_CLIENT"), status: "PAID" } });
  expect(await tracking(o, guest)).toMatchObject({ paymentReviewRequired: false });
});

it("C04: inactive counter, table QR, tampered prices, quantity, availability and foreign options cannot create takeaway", async () => {
  const guest = device(), before = count("orders"), option = randomUUID();
  sql(`update public.qr_codes set active=false where public_code='${qr}'`);
  try { await expect(createCustomerOrder(cmd(), guest)).rejects.toMatchObject({ code: "INVALID_QR" }); }
  finally { sql(`update public.qr_codes set active=true where public_code='${qr}'`); }
  await expect(createCustomerOrder(cmd({ qrCode: tableQr }), guest)).rejects.toMatchObject({ code: "SESSION_REQUIRED" });
  await expect(createCustomerOrder({ ...cmd(), totalVnd: 1 } as CreateOrderV1Input, guest)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  await expect(createCustomerOrder(cmd({ items: [{ menuItemId: item, quantity: 100, optionIds: [], note: null }] }), guest)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  await expect(createCustomerOrder(cmd({ items: [{ menuItemId: item, quantity: 1, optionIds: [randomUUID()], note: null }] }), guest)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  sql(`update public.menu_items set available=false where id='${item}'`);
  try { await expect(createCustomerOrder(cmd(), guest)).rejects.toMatchObject({ code: "OUT_OF_STOCK" }); }
  finally { sql(`update public.menu_items set available=true where id='${item}'`); }
  expect(count("orders")).toBe(before);
  sql(`insert into public.menu_item_options(id,store_id,item_id,name,price_delta_vnd) values('${option}','${store}','${item}','Extra',7000)`);
  const order = await createCustomerOrder(cmd({ items: [{ menuItemId: item, quantity: 3, optionIds: [option], note: null }] }), guest);
  expect(order).toMatchObject({ type: "takeaway", totalVnd: 126000, itemCount: 3, ticketNo: null });
});

it("C04: faults before ledger and before/after acceptance outbox leave no partial commit and retry safely", async () => {
  for (const point of ["ledger", "before_outbox", "after_outbox"]) {
    const guest = device(), order = await createCustomerOrder(cmd(), guest), body = await webhook(order);
    const relation = point === "ledger" ? "payments" : "outbox_events";
    const condition = point === "ledger" ? `new.intent_id='${intent(order)}'` : `new.aggregate_id='${order.id}' and new.topic='order.accepted'`;
    sql(`create function public.c04_test_failure() returns trigger language plpgsql as $$ begin if ${condition} then raise exception 'TEST ONLY';end if;return new;end; $$;
      create trigger c04_test_failure ${point === "after_outbox" ? "after" : "before"} insert on public.${relation} for each row execute function public.c04_test_failure();`);
    try { await expect(receivePayosWebhook(body)).rejects.toMatchObject({ code: "INTERNAL_ERROR" }); }
    finally { sql(`drop trigger c04_test_failure on public.${relation};drop function public.c04_test_failure();`); }
    expect(sql(`select count(*) from public.payments where intent_id='${intent(order)}'`)).toBe("0");
    expect(sql(`select count(*) from public.outbox_events where (aggregate_id='${order.id}' and topic='order.accepted') or (aggregate_id='${intent(order)}' and topic='payment.updated')`)).toBe("0");
    expect(sql(`select count(*) from public.order_events where order_id='${order.id}' and event_type='order.accepted'`)).toBe("0");
    expect(await getTakeawayOrder(order.id, guest, false)).toMatchObject({ status: "pending_payment", ticketNo: null });
    expect(await receivePayosWebhook(body)).toMatchObject({ outcome: "accepted" });
    expect(sql(`select count(*) from public.payments where intent_id='${intent(order)}'`)).toBe("1");
  }
});

it("C04: 100 simultaneous mixed real DB acceptances share unique ordered tickets (LOCAL ONLY)", async () => {
  const fixtures = [];
  for (let n = 0; n < 50; n++) {
    // Each dine-in attempt must use its own table/session. Reusing the global
    // session (already claimed by an earlier test) made all 50 attempts fail
    // TABLE_IN_USE and did not exercise mixed acceptance load.
    const dineTable = randomUUID(), dineSession = randomUUID(), dineQr = randomUUID();
    sql(`insert into public.dining_tables(id,store_id,label) values('${dineTable}','${store}','C04-${n + 1}');
      insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at)
        values('${dineSession}','${store}','${dineTable}','${"b".repeat(64)}',clock_timestamp()+interval '24 hours');
      insert into public.qr_codes(store_id,type,public_code,table_id)
        values('${store}','table','${dineQr}','${dineTable}');`);
    const guest = device(), takeawayCommand = cmd(), pending = await createCustomerOrder(takeawayCommand, guest);
    const dineCommand = cmd({ qrCode: dineQr });
    sql(`insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at)
      values('${store}','${dineSession}','${hashSecret(`${guest.grantProof}:${dineSession}`)}','${guest.browserHash}',clock_timestamp()+interval '6 hours')`);
    fixtures.push({ guest, command: dineCommand, pending, event: await webhook(pending) });
  }
  const counterBefore = Number(sql(`select last_ticket from public.ticket_counters where store_id='${store}'`));
  const latencies: number[] = [], ids = fixtures.map(f => f.pending.id);
  const started = performance.now();
  const actions = fixtures.flatMap(f => [async () => {
    expect(await receivePayosWebhook(f.event)).toMatchObject({ outcome: "accepted" });
  }, async () => { ids.push((await createDineInOrder(f.command, f.guest)).id); }]);
  const results = await Promise.allSettled(actions.map(async action => {
    const start = performance.now(); try { await action(); } finally { latencies.push(performance.now() - start); }
  }));
  const durationMs = performance.now() - started;
  const failures = results.filter(r => r.status === "rejected");
  const metrics = { environment: "LOCAL_ONLY Docker PostgreSQL + PostgREST + Node22, signed TEST ONLY payOS fixtures; no provider IO",
    concurrency: 100, dineIn: 50, takeaway: 50, attempts: 100, successes: results.length - failures.length,
    errors: failures.length, applicationRetries: 0, durationMs: Math.round(durationMs),
    p50Ms: 0, p95Ms: 0, failedInbox: Number(sql(`select count(*) from public.payment_webhook_inbox where state='failed' and event->>'reference' in(select provider_reference from public.payment_intents where order_id in('${fixtures.map(f => f.pending.id).join("','")}'))`)) };
  latencies.sort((a, b) => a - b);
  metrics.p50Ms = Math.round(latencies[49]); metrics.p95Ms = Math.round(latencies[94]);
  mkdirSync("docs/handoffs/evidence", { recursive: true });
  writeFileSync("docs/handoffs/evidence/P4_C04_LOCAL_STRESS.json", JSON.stringify(metrics, null, 2) + "\n");
  expect(failures).toHaveLength(0); expect(metrics.failedInbox).toBe(0);
  expect(Number(sql(`select last_ticket from public.ticket_counters where store_id='${store}'`))).toBe(counterBefore + 100);
  const rows = JSON.parse(sql(`select json_agg(t) from (select type,ticket_no,accepted_at from public.orders where id in('${ids.join("','")}') order by ticket_no) t`));
  expect(rows).toHaveLength(100);
  expect(rows.map((r: { ticket_no: number }) => r.ticket_no)).toEqual(Array.from({ length: 100 }, (_, n) => counterBefore + n + 1));
  expect(sql(`select count(*) from public.payments where intent_id in(select id from public.payment_intents where order_id in('${ids.join("','")}'))`)).toBe("50");
  const trackingViews = await Promise.all(fixtures.map(f => tracking(f.pending, f.guest)));
  for (const [index, view] of trackingViews.entries()) {
    expect(view.id).toBe(fixtures[index].pending.id);
    expect(view.status).toBe("preparing");
  }
  await expect(tracking(fixtures[0].pending, fixtures[1].guest)).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
  expect(sql(`select count(*) from public.pickup_credentials where order_id in('${fixtures.map(f => f.pending.id).join("','")}')`)).toBe("0");
  for (const relation of ["order_events", "outbox_events"]) {
    const idColumn = relation === "order_events" ? "order_id" : "aggregate_id", topicColumn = relation === "order_events" ? "event_type" : "topic";
    expect(sql(`select count(*) from public.${relation} where ${idColumn} in('${ids.join("','")}') and ${topicColumn}='order.preparing'`)).toBe("100");
  }
}, 120000);
