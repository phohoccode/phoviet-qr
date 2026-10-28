/** Real local Auth + API + PostgreSQL + Chromium. No business/runtime mocks. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { PayOS } from '@payos/node';
import { chromium } from 'playwright';

const root = process.cwd();
const status = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(status.API_URL, 'http://127.0.0.1:15421');
const sql = input => execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const port = await new Promise(done => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => done(p)); }); });
const base = `http://127.0.0.1:${port}`;
const store = randomUUID(), foreignStore = randomUUID(), category = randomUUID(), item = randomUUID(), qr = randomUUID();
const token = randomBytes(32).toString('base64url');
const hash = s => createHash('sha256').update(s).digest('hex');
const browserHash = hash(token), grantProof = hash(`qr-guest-grant-v1:${token}`);
const quickPin = '0' + randomInt(0, 100000).toString().padStart(5, '0');
const checksumKey = randomBytes(32).toString('hex'), clientId = 'FIX01_TEST_ONLY_CLIENT', account = '12345678';
const env = { ...process.env, OWNER_BOOTSTRAP_ENABLED: 'false', NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  APP_ORIGIN: base, APP_BASE_URL: base, OWNER_TAKEAWAY_QUICK_PIN_ENABLED: 'true', OWNER_TAKEAWAY_QUICK_PIN: quickPin,
  TABLE_SESSION_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), TABLE_SESSION_ACTIVE_KEY_ID: 'v1',
  TABLE_PIN_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), TABLE_PIN_ACTIVE_HMAC_KEY_ID: 'v1',
  PICKUP_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), PICKUP_ACTIVE_ENCRYPTION_KEY_ID: 'v1',
  PICKUP_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), PICKUP_ACTIVE_HMAC_KEY_ID: 'v1',
  PAYOS_STORE_ID: store, PAYOS_CLIENT_ID: clientId, PAYOS_API_KEY: 'FIX01_TEST_ONLY_API', PAYOS_CHECKSUM_KEY: checksumKey,
  PAYOS_ACCOUNT_NUMBER: account, PAYMENT_RETURN_ORIGIN: 'https://test.invalid', TRUST_PROXY_IP: 'false' };
const sdk = new PayOS({ clientId, apiKey: env.PAYOS_API_KEY, checksumKey, logLevel: 'off' });
mkdirSync(join(root, 'tmp'), { recursive: true });
const appDir = mkdtempSync(join(root, 'tmp', 'owner-quick-pin-'));
let server, browser, logs = '', phase = 'setup';
const userIds = [], transactionIds = [], orders = [];
const evidence = { environment: 'LOCAL_ONLY Auth/API/PostgreSQL/Chromium; signed fixture webhook; no provider IO', cases: {}, viewport: '1280x900', result: 'FAIL' };
const record = name => { evidence.cases[name] = 'PASS'; console.log(`PASS ${name}`); };
const api = async (path, body, cookie, origin = base, extra = {}) => {
  const response = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  const json = await response.json();
  assert.equal(JSON.stringify(json).includes(quickPin), false, 'Response leaked configured secret');
  return { status: response.status, json };
};
const wait = async predicate => { for (let n = 0; n < 180; n++) { if (await predicate()) return; await new Promise(r => setTimeout(r, 500)); } throw Error('Local server wait exceeded'); };
const cookieFor = async (sid, suffix) => {
  const email = `fix01-${suffix}-${randomUUID()}@example.invalid`, password = 'Owner!' + randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert(!created.error); userIds.push(created.data.user.id);
  sql(`insert into public.owner_members(store_id,auth_user_id) values('${sid}','${created.data.user.id}')`);
  const auth = createClient(status.API_URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await auth.auth.signInWithPassword({ email, password }); assert(!signed.error);
  return { email, password, cookie: `sb-127-auth-token=base64-${Buffer.from(JSON.stringify(signed.data.session)).toString('base64url')}`, id: created.data.user.id };
};
try {
  for (const p of ['src', 'public', 'docs/contracts', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs']) cpSync(join(root, p), join(appDir, p), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(appDir, 'node_modules'), 'junction');
  phase = 'isolated build';
  await new Promise((done, reject) => { const p = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build'], { cwd: appDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', b => logs += b); p.stderr.on('data', b => logs += b); p.on('error', reject); p.on('exit', code => code === 0 ? done() : reject(Error('Isolated build failed'))); });
  phase = 'seed';
  sql(`insert into public.stores(id,name) values('${store}','FIX01 BROWSER'),('${foreignStore}','FIX01 FOREIGN');
    insert into public.menu_categories(id,store_id,name) values('${category}','${store}','Menu');
    insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','FIX01 item',35000);
    insert into public.qr_codes(store_id,type,public_code) values('${store}','takeaway','${qr}');
    insert into public.guest_browser_contexts(token_hash) values('${browserHash}');`);
  const owner = await cookieFor(store, 'owner'), foreign = await cookieFor(foreignStore, 'foreign');
  server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname=127.0.0.1', `--port=${port}`], { cwd: appDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', b => logs += b); server.stderr.on('data', b => logs += b);
  await wait(async () => { try { return (await fetch(base + '/login')).ok; } catch { return false; } });
  for (let n = 0; n < 5; n++) {
    const command = { qrCode: qr, clientRequestId: randomUUID(), menuRevision: sql(`select menu_revision from public.stores where id='${store}'`), items: [{ menuItemId: item, quantity: 1, optionIds: [], note: null }], note: null };
    const result = await admin.rpc('p4_checkout', { input: { command, browserHash, grantProof, channelHash: hash(clientId), accountNumber: account, configuredStoreId: store } });
    assert(!result.error && result.data?.data); const order = result.data.data;
    const reference = Number(sql(`select provider_reference from public.payment_intents where order_id='${order.id}'`));
    const tx = randomUUID(); transactionIds.push(tx);
    const data = { orderCode: reference, amount: order.totalVnd, description: 'QR ORDER', accountNumber: account, reference: tx,
      transactionDateTime: sql("select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI:SS')"), currency: 'VND', paymentLinkId: randomBytes(16).toString('hex'), code: '00', desc: 'success' };
    const webhook = await api('/api/webhooks/payments/payos', { code: '00', success: true, data, signature: await sdk.crypto.createSignatureFromObj(data, checksumKey) });
    assert.equal(webhook.status, 200, JSON.stringify(webhook.json));
    const claim = await api('/api/owner/queue/claim-next', { requestId: randomUUID() }, owner.cookie);
    assert.equal(claim.status, 200);
    const claimed = claim.json.data;
    const ready = await api(`/api/owner/orders/${claimed.id}/ready`, { requestId: randomUUID(), expectedVersion: claimed.version }, owner.cookie);
    assert.equal(ready.status, 200); orders.push(ready.json.data);
  }
  phase = 'authorization';
  const target = orders[0], path = `/api/owner/orders/${target.id}/complete`;
  const cmd = { requestId: randomUUID(), expectedVersion: target.version, type: 'takeaway', pickupCode: quickPin };
  assert.equal((await api(path, cmd)).status, 401);
  assert.equal((await api(path, cmd, `qr_guest=${token}`)).status, 401);
  assert.equal((await api(path, cmd, foreign.cookie)).status, 404);
  assert.equal((await api(path, cmd, owner.cookie, 'https://evil.invalid')).status, 403);
  assert.equal((await api(path, { ...cmd, ownerQuickPinVerified: true }, owner.cookie)).status, 400);
  assert.equal((await api('/api/public/table-sessions/verify', { qrCode: qr, sessionCode: quickPin }, `qr_guest=${token}`)).status >= 400, true);
  const publicDb = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } });
  assert(Boolean((await publicDb.rpc('p4_pickup_execute', { action: 'complete', input: { ...cmd, ownerQuickPinVerified: true } })).error));
  record('T06_T07_T08_T10_auth_origin_public_acl_forged_flag');
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(base + '/login');
  await page.locator('input[name="email"]').fill(owner.email); await page.locator('input[name="password"]').fill(owner.password);
  await page.locator('button[type="submit"]').click(); await page.waitForURL('**/dashboard', { timeout: 25000 });
  phase = 'existing form';
  for (let n = 0; n < 2; n++) {
    const o = orders[n];
    await page.getByRole('button', { name: new RegExp(`Đơn hàng #${String(o.ticketNo).padStart(3, '0')},`) }).click();
    await page.getByRole('button', { name: 'Xác minh mã nhận món và hoàn tất giao món', exact: true }).click();
    const input = page.locator('#pickup-code-input'); await input.waitFor();
    assert.equal(await input.getAttribute('maxlength'), '6'); assert.equal(await input.getAttribute('inputmode'), 'numeric');
    assert.equal(await page.getByRole('dialog', { name: 'Xác nhận giao món mang đi' }).count(), 1);
    const tracking = await api(`/api/public/orders/${o.id}?includePickup=true`, undefined, `__Host-qr_guest=${token}`);
    assert.equal(tracking.status, 200); const customerCode = tracking.json.data.pickup.code;
    let wrong = randomInt(0, 1000000).toString().padStart(6, '0');
    while (wrong === quickPin || wrong === customerCode) wrong = randomInt(0, 1000000).toString().padStart(6, '0');
    await input.fill(wrong);
    const rejected = page.waitForResponse(r => r.url().endsWith(`/api/owner/orders/${o.id}/complete`) && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận mã và hoàn tất giao món', exact: true }).click();
    const rejectedResponse = await rejected; assert.equal(rejectedResponse.status(), 422);
    const firstRequest = rejectedResponse.request().postDataJSON().requestId;
    await page.getByRole('alert').filter({ hasText: 'Mã chưa chính xác' }).waitFor();
    await input.fill(n === 0 ? quickPin : customerCode);
    const accepted = page.waitForResponse(r => r.url().endsWith(`/api/owner/orders/${o.id}/complete`) && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận mã và hoàn tất giao món', exact: true }).click();
    const acceptedResponse = await accepted; assert.equal(acceptedResponse.status(), 200);
    assert.notEqual(acceptedResponse.request().postDataJSON().requestId, firstRequest);
    await input.waitFor({ state: 'detached' });
    const final = await api(`/api/public/orders/${o.id}?includePickup=true`, undefined, `__Host-qr_guest=${token}`);
    assert.equal(final.json.data.order.status, 'completed'); assert.equal(final.json.data.pickup, null);
    assert.equal(sql(`select count(*) from public.outbox_events where aggregate_id='${o.id}' and topic='order.completed'`), '1');
    record(n === 0 ? 'T04_T05_existing_form_correction_owner_pin_leading_zero' : 'T14_existing_form_customer_code_enabled');
  }
  phase = 'actor throttle across order and IP changes';
  sql(`delete from public.security_rate_buckets where key_hash in(select encode(extensions.digest(k,'sha256'),'hex') from unnest(array['pickup-owner:${owner.id}','pickup-command:${owner.id}']) k)`);
  for (let n = 0; n < 10; n++) {
    const o = orders[2 + n % 3];
    const tracked = await api(`/api/public/orders/${o.id}?includePickup=true`, undefined, `__Host-qr_guest=${token}`);
    const customer = tracked.json.data.pickup.code;
    let wrong = randomInt(0, 1000000).toString().padStart(6, '0');
    while (wrong === quickPin || wrong === customer) wrong = randomInt(0, 1000000).toString().padStart(6, '0');
    assert.equal((await api(`/api/owner/orders/${o.id}/complete`, { requestId: randomUUID(), expectedVersion: o.version, type: 'takeaway', pickupCode: wrong }, owner.cookie, base, { 'x-forwarded-for': `192.0.2.${n + 1}` })).status, 422);
  }
  const throttled = orders[2];
  assert.equal((await api(`/api/owner/orders/${throttled.id}/complete`, { requestId: randomUUID(), expectedVersion: throttled.version, type: 'takeaway', pickupCode: quickPin }, owner.cookie, base, { 'x-forwarded-for': '198.51.100.99' })).status, 429);
  assert.equal(sql(`select sum(failed_attempts) from public.pickup_credentials where order_id in('${orders.slice(2).map(o => o.id).join("','")}')`), '10');
  record('T12_actor_throttle_survives_order_ip_request_id_changes');
  phase = 'refresh and secret checks';
  await context.setOffline(true); await context.setOffline(false); await page.reload({ waitUntil: 'networkidle' });
  const history = await api('/api/owner/orders?view=history', undefined, owner.cookie);
  assert.equal(history.json.data.orders.filter(o => orders.slice(0, 2).some(x => x.id === o.id)).length, 2);
  assert.equal((await page.content()).includes(quickPin), false);
  const staticDir = join(appDir, '.next', 'static');
  const scan = dir => { for (const name of readdirSync(dir, { withFileTypes: true })) { const file = join(dir, name.name); if (name.isDirectory()) scan(file); else if (name.name.endsWith('.js')) { const content = readFileSync(file, 'utf8'); assert.equal(content.includes(quickPin), false, 'PIN in client bundle'); assert.equal(content.includes('OWNER_TAKEAWAY_QUICK_PIN'), false, 'Server ENV name in client bundle'); } } };
  scan(staticDir);
  assert.equal(logs.includes(quickPin), false, 'PIN in server logs');
  const stored = sql(`select coalesce(json_agg(x)::text,'[]') from (select result_json,request_fingerprint from public.operation_requests where store_id='${store}') x`);
  assert.equal(stored.includes(quickPin), false, 'PIN in DB replay evidence');
  record('T13_reload_reconnect_polling_outbox'); record('secret_absent_client_bundle_response_logs_db_evidence');
  evidence.result = 'PASS';
} catch (error) {
  evidence.failedPhase = phase; process.exitCode = 1;
  // Test errors may contain fixture data; never print the PIN or a body.
  console.error(`FAIL FIX01 browser phase: ${phase}; ${error?.code || error?.name || 'error'}`);
} finally {
  if (browser) await browser.close();
  if (server) { server.kill(); await new Promise(done => { if (server.exitCode !== null) done(); else server.once('exit', done); }); }
  sql(`begin;set local session_replication_role=replica;
    delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.payment_intents where store_id='${store}');
    delete from public.operation_requests where store_id in('${store}','${foreignStore}');delete from public.order_events where store_id='${store}';
    delete from public.pickup_attempt_log where store_id='${store}';delete from public.pickup_credentials where store_id='${store}';
    delete from public.payments where store_id='${store}';delete from public.payment_webhook_inbox where transaction_id in('${transactionIds.join("','")}');
    delete from public.payment_intents where store_id='${store}';delete from public.takeaway_requests where store_id='${store}';
    delete from public.order_items where store_id='${store}';delete from public.orders where store_id='${store}';delete from public.ticket_counters where store_id='${store}';
    delete from public.qr_codes where store_id='${store}';delete from public.menu_items where store_id='${store}';delete from public.menu_categories where store_id='${store}';
    delete from public.owner_members where store_id in('${store}','${foreignStore}');delete from public.stores where id in('${store}','${foreignStore}');
    delete from public.guest_browser_contexts where token_hash='${browserHash}';commit;`);
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
  evidence.finishedAt = new Date().toISOString();
  evidence.exitCode = process.exitCode || 0;
  const serialized = JSON.stringify(evidence, null, 2); assert.equal(serialized.includes(quickPin), false);
  mkdirSync(join(root, 'docs/reports/evidence'), { recursive: true });
  writeFileSync(join(root, 'docs/reports/evidence/OWNER_TAKEAWAY_QUICK_PIN_FIX01_BROWSER.json'), serialized + '\n');
  assert(resolve(appDir).startsWith(resolve(root, 'tmp') + '\\') || resolve(appDir).startsWith(resolve(root, 'tmp') + '/'));
  rmSync(appDir, { recursive: true, force: true });
}
