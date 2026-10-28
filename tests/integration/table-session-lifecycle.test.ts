import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { openTableSession } from "../../src/server/table-sessions/service";
import { closeEmptySession } from "../../src/server/table-sessions/lifecycle";
import { listManagedTables } from "../../src/server/tables/service";

const status = JSON.parse(execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"], { encoding: "utf8" }));
if (status.API_URL !== "http://127.0.0.1:15421") throw Error("Refusing non-local lifecycle tests");
const args = ["exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1"];
const sql = (input: string) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const storeId = randomUUID();
const actorId = randomUUID();
const tableIds: string[] = [];
const sessionIds: string[] = [];
const fixtureBrowserHash = (storeId.replaceAll("-", "") + "b".repeat(64)).slice(0, 64);
const fixtureGrantHash = (storeId.replaceAll("-", "") + "a".repeat(64)).slice(0, 64);
const owner = { storeId, authUserId: actorId };
const key = () => ({ requestId: randomUUID() });

function table(label: string) {
  const id = randomUUID();
  tableIds.push(id);
  sql(`insert into public.dining_tables(id,store_id,label) values('${id}','${storeId}','${label}');`);
  return id;
}

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = status.PUBLISHABLE_KEY || status.ANON_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = status.SERVICE_ROLE_KEY;
  process.env.APP_BASE_URL = "http://localhost:3000";
  process.env.TABLE_SESSION_ENCRYPTION_KEYS = JSON.stringify({ v1: randomBytes(32).toString("base64") });
  process.env.TABLE_SESSION_ACTIVE_KEY_ID = "v1";
  process.env.TABLE_PIN_HMAC_KEYS = JSON.stringify({ v1: randomBytes(32).toString("base64") });
  process.env.TABLE_PIN_ACTIVE_HMAC_KEY_ID = "v1";
  sql(`insert into auth.users(id) values('${actorId}');
    insert into public.stores(id,name) values('${storeId}','Lifecycle fixture');
    insert into public.owner_members(store_id,auth_user_id) values('${storeId}','${actorId}');`);
});

beforeEach(() => {
  sql(`delete from public.security_rate_buckets where key_hash in
    (select encode(extensions.digest(k,'sha256'),'hex') from unnest(array['owner:${actorId}:read','owner:${actorId}:write']) k);`);
});

afterAll(() => {
  sql(`begin;set local session_replication_role=replica;
    delete from public.table_session_lifecycle_audit_log where store_id='${storeId}';
    delete from public.outbox_events where aggregate_id in (select id from public.table_sessions where store_id='${storeId}');
    delete from public.operation_requests where store_id='${storeId}';
    delete from public.order_events where store_id='${storeId}';
    delete from public.order_requests where store_id='${storeId}';
    delete from public.payment_intents where store_id='${storeId}';
    delete from public.order_items where store_id='${storeId}';
    delete from public.orders where store_id='${storeId}';
    delete from public.menu_items where store_id='${storeId}';
    delete from public.menu_categories where store_id='${storeId}';
    delete from public.session_code_deliveries where session_id in (select id from public.table_sessions where store_id='${storeId}');
    delete from public.guest_access where store_id='${storeId}';
    delete from public.guest_browser_contexts where token_hash='${fixtureBrowserHash}';
    delete from public.table_sessions where store_id='${storeId}';
    delete from public.dining_tables where store_id='${storeId}';
    delete from public.owner_members where store_id='${storeId}';
    delete from public.stores where id='${storeId}';
    delete from auth.users where id='${actorId}';
    delete from public.security_rate_buckets where key_hash in
      (select encode(extensions.digest(k,'sha256'),'hex') from unnest(array['owner:${actorId}:read','owner:${actorId}:write']) k);
    commit;`);
});

async function opened(tableId: string) {
  const value = await openTableSession(owner, tableId, key());
  sessionIds.push(value.session.id);
  return value;
}

it("closes an empty active session atomically, audits it, and opens a different session", async () => {
  const tableId = table("empty-active");
  const old = await opened(tableId);
  expect(sql(`select has_function_privilege('anon','public.p5_session_lifecycle_execute(text,jsonb)','execute')`)).toBe("f");
  expect(sql(`select has_table_privilege('anon','public.table_session_lifecycle_audit_log','select')`)).toBe("f");
  const beforeClose = await listManagedTables(owner, tableId);
  expect(beforeClose.tables[0]?.sessionLifecycle).toMatchObject({
    sessionStatus: "open", orderCount: 0, canCloseEmpty: true, canOpenNew: false,
  });
  const command = { ...key(), expectedVersion: old.session.version, reason: "empty" as const, confirm: true as const };
  const closed = await closeEmptySession(owner, old.session.id, command);
  expect(closed.action).toBe("close_empty");
  expect(closed.session.status).toBe("closed");
  expect(sql(`select count(*) from public.table_session_lifecycle_audit_log where table_session_id='${old.session.id}' and action='close_empty'`)).toBe("1");
  await expect(closeEmptySession(owner, old.session.id, command)).resolves.toEqual(closed);
  const fresh = await opened(tableId);
  expect(fresh.session.id).not.toBe(old.session.id);
  expect(fresh.sessionCredential.sessionCode).not.toBe(old.sessionCredential.sessionCode);
});

it("closes an expired empty session without extending its TTL, then permits a new session", async () => {
  const tableId = table("empty-expired");
  const old = await opened(tableId);
  sql(`update public.table_sessions set opened_at=clock_timestamp()-interval '2 days', code_expires_at=clock_timestamp()-interval '1 second' where id='${old.session.id}';`);
  const closed = await closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "expired", confirm: true });
  expect(closed.session.status).toBe("closed");
  const fresh = await opened(tableId);
  expect(fresh.session.id).not.toBe(old.session.id);
  expect(new Date(fresh.sessionCredential.expiresAt).getTime()).toBeGreaterThan(Date.now());
});

it("treats the expiry boundary as expired using database time", async () => {
  const tableId = table("expiry-boundary");
  const old = await opened(tableId);
  sql(`update public.table_sessions set code_expires_at=clock_timestamp() where id='${old.session.id}';`);
  await expect(closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "expired", confirm: true }))
    .resolves.toMatchObject({ action: "close_empty", session: { status: "closed" } });
});

it("rejects a session with an order and preserves the order and session", async () => {
  const tableId = table("with-order");
  const old = await opened(tableId);
  const categoryId = randomUUID();
  const itemId = randomUUID();
  const orderId = randomUUID();
  const grantId = randomUUID();
  const clientRequestId = randomUUID();
  const browserHash = fixtureBrowserHash;
  sql(`begin;
    insert into public.guest_browser_contexts(token_hash,expires_at) values('${browserHash}',clock_timestamp()+interval '1 day');
    insert into public.guest_access(id,store_id,scope_id,token_hash,browser_context_hash,expires_at)
      values('${grantId}','${storeId}','${old.session.id}','${fixtureGrantHash}','${browserHash}',clock_timestamp()+interval '1 day');
    update public.table_sessions set claimed_by_guest_access_id='${grantId}',claimed_at=clock_timestamp(),claim_version=1 where id='${old.session.id}';
    insert into public.menu_categories(id,store_id,name) values('${categoryId}','${storeId}','Lifecycle menu');
    insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${itemId}','${storeId}','${categoryId}','Coffee',100);
    insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note)
      values('${orderId}','${storeId}','dine_in','${old.session.id}','${tableId}','with-order','accepted','${clientRequestId}',1,current_date,clock_timestamp(),100,1,null);
    insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd,note)
      values('${storeId}','${orderId}','1','${itemId}','Coffee',100,'[]',100,1,100,null);
    insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
      values('${storeId}','${clientRequestId}','${browserHash}','${grantId}','${orderId}','${"c".repeat(64)}','{}');
    commit;`);
  sql(`update public.table_sessions set opened_at=clock_timestamp()-interval '2 days', code_expires_at=clock_timestamp()-interval '1 second' where id='${old.session.id}';`);
  await expect(closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "expired", confirm: true }))
    .rejects.toMatchObject({ code: "SESSION_HAS_ORDERS" });
  expect(sql(`select status from public.table_sessions where id='${old.session.id}'`)).toBe("open");
  expect(sql(`select count(*) from public.orders where table_session_id='${old.session.id}'`)).toBe("1");
  sql(`insert into public.payment_intents(store_id,order_id,channel_hash,account_number,amount_vnd)
    values('${storeId}','${orderId}','${"d".repeat(64)}','12345678',100);`);
  await expect(closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "expired", confirm: true }))
    .rejects.toMatchObject({ code: "PAYMENT_PENDING" });
  sql(`update public.payment_intents set status='exception',needs_reconciliation=true where order_id='${orderId}';`);
  await expect(closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "expired", confirm: true }))
    .rejects.toMatchObject({ code: "PAYMENT_REVIEW_REQUIRED" });
});

it("rejects cancelled and completed historical orders as non-empty sessions", async () => {
  for (const [index, status] of (["cancelled", "completed"] as const).entries()) {
    const tableId = table(`historical-${status}`);
    const old = await opened(tableId);
    const orderId = randomUUID();
    const clientRequestId = randomUUID();
    const browserHash = (orderId.replaceAll("-", "") + "c".repeat(64)).slice(0, 64);
    const grantHash = (orderId.replaceAll("-", "") + "d".repeat(64)).slice(0, 64);
    const grantId = randomUUID();
    const categoryId = randomUUID();
    const itemId = randomUUID();
    sql(`begin;
      insert into public.guest_browser_contexts(token_hash,expires_at) values('${browserHash}',clock_timestamp()+interval '1 day');
      insert into public.guest_access(id,store_id,scope_id,token_hash,browser_context_hash,expires_at)
        values('${grantId}','${storeId}','${old.session.id}','${grantHash}','${browserHash}',clock_timestamp()+interval '1 day');
      update public.table_sessions set claimed_by_guest_access_id='${grantId}',claimed_at=clock_timestamp(),claim_version=1 where id='${old.session.id}';
      insert into public.menu_categories(id,store_id,name) values('${categoryId}','${storeId}','Historical ${status}');
      insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${itemId}','${storeId}','${categoryId}','Historical item',0);
      insert into public.orders(id,store_id,type,table_session_id,table_id,table_label_snapshot,status,client_request_id,ticket_no,service_date,accepted_at,total_vnd,item_count,note)
      values('${orderId}','${storeId}','dine_in','${old.session.id}','${tableId}','historical-${status}','accepted','${clientRequestId}',${100 + index},current_date,clock_timestamp(),0,1,null);
      insert into public.order_items(store_id,order_id,ordinal,item_id,name_snapshot,base_unit_price_vnd,options_snapshot,unit_price_vnd,qty,line_total_vnd)
      values('${storeId}','${orderId}',1,'${itemId}','Historical item',0,'[]',0,1,0);
      insert into public.order_requests(store_id,client_request_id,browser_context_hash,guest_access_id,order_id,request_fingerprint,result_json)
      values('${storeId}','${clientRequestId}','${browserHash}','${grantId}','${orderId}','${"e".repeat(64)}','{}');
      commit;`);
    sql(`update public.orders set status='${status}' where id='${orderId}';`);
    await expect(closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "empty", confirm: true }))
      .rejects.toMatchObject({ code: "SESSION_HAS_ORDERS" });
    expect(sql(`select status from public.table_sessions where id='${old.session.id}'`)).toBe("open");
    expect(sql(`select count(*) from public.orders where table_session_id='${old.session.id}'`)).toBe("1");
  }
});

it("returns SESSION_ALREADY_CLOSED for a stale command from another owner tab", async () => {
  const tableId = table("stale-close");
  const old = await opened(tableId);
  await closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "empty", confirm: true });
  const stale = closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "empty", confirm: true });
  await expect(stale).rejects.toMatchObject({ code: "SESSION_ALREADY_CLOSED", details: { currentStatus: "closed" } });
});

it("serializes concurrent close-empty commands so at most one succeeds", async () => {
  const tableId = table("race-close");
  const old = await opened(tableId);
  const commands = [1, 2].map(() => closeEmptySession(owner, old.session.id, { ...key(), expectedVersion: old.session.version, reason: "empty", confirm: true }));
  const results = await Promise.allSettled(commands);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(result => result.status === "rejected").map(result => (result as PromiseRejectedResult).reason.code)).toEqual(["SESSION_ALREADY_CLOSED"]);
  expect(sql(`select count(*) from public.table_session_lifecycle_audit_log where table_session_id='${old.session.id}'`)).toBe("1");
});
