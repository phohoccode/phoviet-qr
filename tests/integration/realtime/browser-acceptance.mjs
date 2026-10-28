/** Local-only browser acceptance. Real Auth/UI/PIN/Set-Cookie; no cookie injection.
 * Run: npm exec playwright install chromium && npm run test:realtime:browser
 * Uses an isolated development app so HTTP has the normal non-Secure guest cookie.
 * Production __Host- cookies require an HTTPS harness; never weaken app cookies.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const status = JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/supabase/dist/supabase.js'), 'status', '-o', 'json'], {
  cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
}));
// Guard all writes, including admin user creation and temporary flag changes.
assert.equal(status.API_URL, 'http://127.0.0.1:15421', 'Only the project local Supabase is supported');
const sql = input => execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], {
  input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
}).trim();
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const store = randomUUID(), table = randomUUID(), code = randomUUID(), category = randomUUID(), item = randomUUID();
const users = [], browserHashes = [], sockets = [], hints = [], reads = [], tasks = new Set();
const joins = [], replies = [], wsEvents = new Set();
const frameFormats = {}, decodeErrors = [];
const secrets = [status.SERVICE_ROLE_KEY, status.ANON_KEY, status.PUBLISHABLE_KEY, status.JWT_SECRET].filter(Boolean);
const evidence = { schemaVersion: 1, startedAt: new Date().toISOString(), result: 'FAIL', environment: 'local Supabase + isolated Next development HTTP + Chromium', session: 'UI login and PIN; server Set-Cookie only; no storageState/addCookies', cases: {}, trace: {} };
const evidencePath = join(root, 'docs/reports/evidence/REALTIME_QA01_BROWSER.json');
let appDir, server, browser, originalEnabled, blockWs = false, phase = 'preflight', logs = '';
const safe = value => secrets.reduce((s, key) => s.replaceAll(key, '[REDACTED]'), String(value))
  .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]');
const delay = ms => new Promise(r => setTimeout(r, ms));
// Supabase 2.118 sends Broadcast as binary protocol kind 4 even for JSON data.
// Decode the observed frame using the SDK's wire layout; keep forwarding the
// untouched original bytes so this observer cannot change client delivery.
function decodeFrame(raw) {
  if (Buffer.isBuffer(raw) && raw[0] === 4) {
    const [, topicSize, eventSize, metadataSize, encoding] = raw;
    assert.equal(encoding, 1, 'Expected JSON Broadcast payload');
    let offset = 5;
    const topic = raw.subarray(offset, offset += topicSize).toString('utf8');
    const event = raw.subarray(offset, offset += eventSize).toString('utf8');
    offset += metadataSize;
    return { topic, event: 'broadcast', payload: { event, payload: JSON.parse(raw.subarray(offset).toString('utf8')) } };
  }
  const decoded = JSON.parse(String(raw));
  return Array.isArray(decoded) ? { topic: decoded[2], event: decoded[3], payload: decoded[4] } : decoded;
}
async function until(predicate, label, timeout = 20000) {
  const end = Date.now() + timeout;
  while (!await predicate()) { assert(Date.now() < end, `Timeout: ${label}`); await delay(50); }
}
function track(promise) { tasks.add(promise); promise.finally(() => tasks.delete(promise)); }
// Calls execute in the page, so browser cookies, Origin, and network state apply.
async function api(page, path, body, expected = 200) {
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      result = await page.evaluate(async ({ path, body }) => {
        const response = await fetch(path, { method: body === undefined ? 'GET' : 'POST', credentials: 'include', cache: 'no-store',
          headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
          body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, payload: await response.json() };
      }, { path, body });
      break;
    } catch (error) {
      // A mutation can cause the mounted page to refresh while evaluate is
      // resolving. Retry the same request id after navigation settles; all
      // harness mutations are idempotent by requestId.
      if (!String(error?.message ?? error).includes('Execution context was destroyed') || attempt === 2) throw error;
      await page.waitForLoadState('domcontentloaded').catch(() => {});
      await delay(100);
    }
  }
  assert.equal(result.status, expected, `HTTP ${path.split('?')[0]}: ${result.payload.error?.code ?? result.status}`);
  return result.payload.data;
}
async function verify(page, pin, base) {
  await page.goto(`${base}/q/${code}`, { waitUntil: 'networkidle' });
  const input = page.locator('input[name="sessionCode"]');
  await input.waitFor();
  const verified = page.waitForResponse(r => r.url().endsWith('/api/public/table-sessions/verify') && r.request().method() === 'POST');
  await input.fill(pin);
  await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
  assert.equal((await verified).status(), 200, 'PIN verification through UI');
  await input.waitFor({ state: 'hidden' });
  const resolution = await api(page, `/api/public/qr/${code}`);
  assert.equal(resolution.requiresSessionCode, false);
  return resolution.session.id;
}
async function createOrder(page) {
  const menuRevision = sql(`select menu_revision from public.stores where id='${store}'`);
  const order = await api(page, '/api/public/orders', { qrCode: code, clientRequestId: randomUUID(), menuRevision,
    items: [{ menuItemId: item, quantity: 1, optionIds: [], note: null }], note: null }, 201);
  sql('select public.realtime_publish_batch(100);');
  return order;
}
async function visibleOrder(page, order) {
  const ticket = `#${String(order.ticketNo).padStart(3, '0')}`;
  await page.locator('article[role="button"]').filter({ hasText: ticket }).waitFor();
  return Date.now();
}
try {
  browser = await chromium.launch({ headless: process.env.REALTIME_BROWSER_HEADED !== 'true' });
  evidence.chromium = browser.version();
  const port = await new Promise((resolvePort, reject) => {
    const probe = createServer(); probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolvePort(port)); });
  });
  const base = `http://127.0.0.1:${port}`;
  // Same drive as dependencies: Next webpack mis-resolves absolute loader paths
  // when the app is on C: and its node_modules junction resolves to E:.
  appDir = mkdtempSync(join(dirname(root), 'qr-realtime-browser-'));
  // Copy current working source, preserving other contributors' uncommitted work.
  for (const path of ['src', 'public', 'docs/contracts', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs']) {
    cpSync(join(root, path), join(appDir, path), { recursive: true });
  }
  mkdirSync(join(appDir, '.next'), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(appDir, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  const env = { ...process.env, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1', OWNER_BOOTSTRAP_ENABLED: 'false', OWNER_REALTIME_ENABLED: 'true',
    APP_ORIGIN: base, APP_BASE_URL: base, NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
    TABLE_SESSION_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), TABLE_SESSION_ACTIVE_KEY_ID: 'v1',
    TABLE_PIN_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), TABLE_PIN_ACTIVE_HMAC_KEY_ID: 'v1' };
  // No .env files are copied. Never print server output containing session data.
  server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname=127.0.0.1', `--port=${port}`], {
    cwd: appDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', b => { logs = (logs + b).slice(0, 16000); });
  server.stderr.on('data', b => { logs = (logs + b).slice(0, 16000); });
  server.on('error', e => { logs += e.message; });
  await until(async () => {
    assert.equal(server.exitCode, null, 'Next development server exited');
    try { return (await fetch(base + '/login', { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; }
  }, 'app ready', 120000);
  originalEnabled = sql('select owner_enabled from public.realtime_delivery_config where singleton');
  sql(`update public.realtime_delivery_config set owner_enabled=true where singleton;
    insert into public.stores(id,name) values('${store}','BROWSER HARNESS ONLY');
    insert into public.dining_tables(id,store_id,label) values('${table}','${store}','Browser table');
    insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${table}','${code}');
    insert into public.menu_categories(id,store_id,name) values('${category}','${store}','Browser menu');
    insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','Browser food',31000);`);
  const email = `browser-${randomUUID()}@example.invalid`, password = `${randomUUID()}Aa!9`;
  secrets.push(email, password);
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert(!created.error && created.data.user, 'Local Auth fixture creation');
  users.push(created.data.user.id);
  sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${users[0]}')`);
  const ownerContext = await browser.newContext();
  await ownerContext.routeWebSocket('**/realtime/v1/websocket*', ws => {
    if (blockWs) { ws.close({ code: 1013, reason: 'Browser test WS-only outage' }); return; }
    const upstream = ws.connectToServer(); sockets.push(ws);
    // Routed sockets do not consistently emit page 'framereceived' in Chromium.
    // Observe the actual proxied frames and forward their original bytes intact.
    ws.onMessage(raw => {
      try {
        const message = decodeFrame(raw);
        if (message.event === 'phx_join') joins.push({ topic: message.topic, private: message.payload?.config?.private, at: Date.now() });
      } catch { /* non-JSON */ }
      upstream.send(raw);
    });
    upstream.onMessage(raw => {
      const format = `${typeof raw}:${raw?.constructor?.name}:${typeof raw === 'string' ? raw.charCodeAt(0) : raw?.[0]}`;
      frameFormats[format] = (frameFormats[format] ?? 0) + 1;
      try {
        const message = decodeFrame(raw);
        wsEvents.add(message.event);
        if (message.event === 'phx_reply') replies.push({ topic: message.topic, status: message.payload?.status, reason: message.payload?.response?.reason, message: message.payload?.response?.message, at: Date.now() });
        if (message.event === 'broadcast' && message.payload?.event === 'invalidation') {
          const hint = message.payload.payload;
          hints.push({ eventId: hint.eventId, type: hint.type, aggregateId: hint.aggregateId, version: hint.version, receivedAt: Date.now() });
        }
      } catch (error) { decodeErrors.push(error.name); }
      ws.send(raw);
    });
  });
  const owner = await ownerContext.newPage();
  owner.setDefaultTimeout(30000);
  owner.on('response', response => {
    if (!response.url().includes('/api/owner/orders?') || !response.ok()) return;
    const startedAt = response.request().timing().startTime;
    track((async () => {
      try {
        const payload = await response.json();
        reads.push({ startedAt, finishedAt: Date.now(), orderIds: payload.data.orders.map(o => o.id) });
      } catch { /* aborted page navigation is not a successful snapshot */ }
    })());
  });
  phase = 'owner UI login'; console.log(`Running: ${phase}`);
  await owner.goto(base + '/login');
  await owner.locator('input[name="email"]').fill(email);
  await owner.locator('input[name="password"]').fill(password);
  await owner.locator('button[type="submit"]').click();
  await owner.waitForURL('**/dashboard');
  const auth = await api(owner, '/api/owner/realtime/authorization', {});
  secrets.push(auth.accessToken);
  assert.equal(auth.enabled, true); assert.equal(auth.storeId, store); assert.equal(auth.principalId, users[0]);
  assert.equal(auth.topic, `owner:${store}`);
  assert.equal(auth.refreshToken, undefined);
  await until(() => sockets.length > 0 && reads.length > 0, 'mounted owner transport and baseline GET');
  evidence.cases.ownerRealUiLoginAndAuthorizedSnapshot = 'PASS';

  phase = 'guest UI PIN and server cookie'; console.log(`Running: ${phase}`);
  const opened = await api(owner, `/api/owner/tables/${table}/sessions`, { requestId: randomUUID() }, 201);
  const session = opened.session.id, pin = opened.sessionCredential.sessionCode; secrets.push(pin);
  const guests = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  const [guest, guestB, stranger] = await Promise.all(guests.map(c => c.newPage()));
  let guestSockets = 0;
  for (const page of [guest, guestB, stranger]) page.on('websocket', socket => {
    // Next development has its own HMR socket, unrelated to guest delivery.
    if (new URL(socket.url()).pathname.startsWith('/realtime/v1/')) guestSockets++;
  });
  assert.equal(await verify(guest, pin, base), session);
  assert.equal(await verify(guestB, pin, base), session);
  // Inspect only generated fixture cookie attributes; never persist cookie values.
  const cookies = await Promise.all(guests.slice(0, 2).map(c => c.cookies(base)));
  for (const list of cookies) {
    const cookie = list.find(c => c.name === 'qr_guest');
    assert(cookie && cookie.httpOnly && !cookie.secure && cookie.path === '/' && cookie.sameSite === 'Lax', 'Server issued development guest cookie');
    secrets.push(cookie.value);
  }
  assert.notEqual(cookies[0].find(c => c.name === 'qr_guest').value, cookies[1].find(c => c.name === 'qr_guest').value);
  evidence.cases.twoIndependentGuestPinSessionsViaSetCookie = 'PASS';

  phase = 'private WS to authorized GET to DOM'; console.log(`Running: ${phase}`);
  // Guest UI setup can span an owner authorization refresh/rejoin. Establish
  // a fresh joined owner baseline before testing live delivery, separately
  // from the explicit WS-outage/polling scenario below.
  const baselineStartedAt = Date.now();
  await owner.bringToFront();
  await owner.reload();
  await until(() => replies.some(r => r.at >= baselineStartedAt && r.topic === `realtime:${auth.topic}` && r.status === 'ok') &&
    reads.some(r => r.startedAt >= baselineStartedAt), 'fresh private join and authorized baseline');
  const order = await createOrder(guest);
  await until(() => hints.some(h => h.aggregateId === order.id && h.type === 'order.accepted'), 'real order.accepted private frame');
  const hint = hints.find(h => h.aggregateId === order.id && h.type === 'order.accepted');
  await until(() => reads.some(r => r.startedAt >= hint.receivedAt && r.orderIds.includes(order.id)), 'GET after hint containing accepted order');
  const read = reads.find(r => r.startedAt >= hint.receivedAt && r.orderIds.includes(order.id));
  const domAt = await visibleOrder(owner, order);
  const published = JSON.parse(sql(`select jsonb_build_object('published',published_at is not null,'topic',topic,'version',version) from public.outbox_events where id='${hint.eventId}'`));
  assert.equal(published.published, true); assert.equal(published.topic, 'order.accepted');
  evidence.trace.live = { outboxId: hint.eventId, orderId: order.id, privateTopic: auth.topic, version: hint.version,
    wsReceivedAt: hint.receivedAt, getStartedAt: read.startedAt, getFinishedAt: read.finishedAt, domObservedAt: domAt };
  evidence.cases.privateOrderHintAuthorizedGetAndVisibleCard = 'PASS';

  phase = 'WS-only failure and HTTP polling'; console.log(`Running: ${phase}`);
  blockWs = true;
  for (const ws of sockets) ws.close({ code: 1013, reason: 'Browser test WS-only outage' });
  await delay(1500);
  const hintCount = hints.length, fallbackStartedAt = Date.now();
  // I01/I02: only the first accepted order's holder may add to this session.
  // Keep the losing-device denial explicit; the fallback scenario then uses A.
  await api(guestB, '/api/public/orders', { qrCode: code, clientRequestId: randomUUID(),
    menuRevision: sql(`select menu_revision from public.stores where id='${store}'`),
    items: [{ menuItemId: item, quantity: 1, optionIds: [], note: null }], note: null }, 409);
  evidence.cases.nonHolderCannotOrderDuringWsOutage = 'PASS';
  const fallbackOrder = await createOrder(guest);
  const fallbackDomAt = await visibleOrder(owner, fallbackOrder);
  assert(!hints.slice(hintCount).some(h => h.aggregateId === fallbackOrder.id), 'No WS delivery during forced outage');
  await until(() => reads.some(r => r.startedAt >= fallbackStartedAt && r.orderIds.includes(fallbackOrder.id)), 'fallback HTTP snapshot');
  evidence.trace.fallback = { orderId: fallbackOrder.id, wsBlocked: true, httpOnline: true, elapsedToVisibleMs: fallbackDomAt - fallbackStartedAt };
  evidence.cases.wsOnlyOutageStillPollsAndRenders = 'PASS';
  blockWs = false;
  await owner.reload();
  await visibleOrder(owner, fallbackOrder);
  evidence.cases.ownerSessionSurvivesReload = 'PASS';

  phase = 'bill settlement and S1/S2 isolation'; console.log(`Running: ${phase}`);
  const billPath = `/api/owner/table-sessions/${session}/bill`, settlePath = `/api/owner/table-sessions/${session}/settle`;
  for (let n = 0; n < 2; n++) {
    const claimed = await api(owner, '/api/owner/queue/claim-next', { requestId: randomUUID() });
    const ready = await api(owner, `/api/owner/orders/${claimed.id}/ready`, { requestId: randomUUID(), expectedVersion: claimed.version });
    await api(owner, `/api/owner/orders/${claimed.id}/complete`, { requestId: randomUUID(), expectedVersion: ready.version, type: 'dine_in' });
  }
  guest.on('response', async r => {
    if (r.url().includes('table-sessions') || r.url().includes('qr')) {
      try { console.log('GUEST RESPONSE:', r.url().split('?')[0], r.status(), (await r.text()).slice(0, 200)); } catch {}
    }
  });
  guest.on('console', msg => console.log('GUEST CONSOLE:', msg.text()));
  await guest.goto(`${base}/q/${code}?view=bill`);
  await guest.getByRole('dialog').waitFor();
  let bill = await api(owner, billPath);
  assert.equal(bill.totalVnd, 62000);
  bill = (await api(owner, settlePath, { action: 'begin_checkout', requestId: randomUUID(), expectedVersion: bill.session.version, expectedBillVersion: bill.billVersion })).bill;
  bill = (await api(owner, settlePath, { action: 'confirm_received', requestId: randomUUID(), expectedVersion: bill.session.version, expectedBillVersion: bill.billVersion,
    paymentMethod: 'cash', receivedConfirmed: true })).bill;
  await guest.getByRole('dialog').getByRole('heading', { name: 'THANH TOÁN THÀNH CÔNG', exact: true }).waitFor({ timeout: 35000 });
  evidence.cases.mountedBillPollsToPaid = 'PASS';
  assert.equal(bill.session.status, 'checkout_pending', 'Paid is still occupied until explicit owner close');
  assert.equal(bill.session.paymentStatus, 'paid');
  const receiptPath = `/api/public/table-sessions/${session}/receipt`;
  // FIX02 creates the immutable closed-session receipt on explicit close.
  // A paid-but-occupied session still renders the paid bill, not that receipt.
  await api(guest, receiptPath, undefined, 409);
  const closed = await api(owner, settlePath, { action: 'close', requestId: randomUUID(), expectedVersion: bill.session.version, confirm: true });
  assert.equal(closed.bill.session.status, 'closed');
  evidence.cases.paidSessionRequiresExplicitClose = 'PASS';
  const receipt = await api(guest, receiptPath);
  assert.equal(receipt.totalVnd, 62000); assert.equal(receipt.session.paymentStatus, 'paid');
  evidence.cases.mountedBillPollsToPaidReceipt = 'PASS';
  await guest.reload();
  await guest.getByRole('dialog').getByRole('heading', { name: 'THANH TOÁN THÀNH CÔNG', exact: true }).waitFor();
  evidence.cases.paidReceiptSurvivesReload = 'PASS';
  const reopened = await api(owner, `/api/owner/tables/${table}/sessions`, { requestId: randomUUID() }, 201);
  const freshSession = reopened.session.id, nextPin = reopened.sessionCredential.sessionCode; secrets.push(nextPin);
  assert.notEqual(freshSession, session);
  assert.equal(await verify(stranger, nextPin, base), freshSession);
  const newBillPath = `/api/public/table-sessions/current/bill?qrCode=${code}&sessionId=${freshSession}`;
  const emptyBill = await api(owner, `/api/owner/table-sessions/${freshSession}/bill`);
  assert.equal(emptyBill.totalVnd, 0); assert.equal(emptyBill.orders.length, 0);
  // PIN grants ordering eligibility; the first accepted order claims the
  // session and grants private bill access. Do not bypass that I01 boundary.
  await api(stranger, newBillPath, undefined, 403);
  const freshOrder = await createOrder(stranger);
  const newBill = await api(stranger, newBillPath);
  assert.equal(newBill.totalVnd, 31000); assert.equal(newBill.orders.length, 1);
  assert.equal(newBill.orders[0].id, freshOrder.id);
  await api(stranger, receiptPath, undefined, 403);
  assert.deepEqual(await api(guest, receiptPath), receipt);
  await api(guest, `/api/public/table-sessions/current/bill?qrCode=${code}&sessionId=${freshSession}`, undefined, 403);
  await stranger.reload();
  assert.deepEqual(await api(stranger, newBillPath), newBill);
  assert.equal(guestSockets, 0, 'Guest remains polling-only');
  evidence.cases.s1ReceiptAndS2NewPinIsolation = 'PASS';
  evidence.cases.guestPollingOnly = 'PASS';
  evidence.result = 'PASS';
} catch (error) {
  evidence.failedPhase = phase;
  evidence.wsDiagnostics = { joins, replies, receivedEvents: [...wsEvents], hints, frameFormats, decodeErrors };
  evidence.outboxDiagnostics = JSON.parse(sql(`select coalesce(jsonb_agg(jsonb_build_object('topic',topic,'published',published_at is not null,'attempts',attempt_count,'error',publication_error,'skipped',skipped_at is not null)), '[]'::jsonb) from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}')`));
  // Playwright call logs may contain fill arguments. Redact before printing.
  evidence.error = safe(error.stack ?? error);
  console.error(safe(logs).slice(-4000));
  process.exitCode = 1;
} finally {
  const cleanupErrors = [];
  const cleanup = async fn => { try { await fn(); } catch { cleanupErrors.push('Cleanup operation failed; inspect local fixture state'); } };
  await cleanup(async () => { await browser?.close(); await Promise.allSettled([...tasks]); });
  await cleanup(async () => {
    if (!server?.pid || server.exitCode !== null) return;
    // Kill only the process tree started above; Next dev can own worker children.
    if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else { const stopped = once(server, 'exit'); server.kill(); await stopped; }
  });
  await cleanup(() => {
    // All fixture deletion remains scoped to this run's UUID store.
    browserHashes.push(...sql(`select distinct browser_context_hash from public.guest_access where store_id='${store}'`).split('\n').filter(Boolean));
    sql(`begin;set local session_replication_role=replica;
      delete from public.session_receipt_read_audit where requested_session_id in(select id from public.table_sessions where store_id='${store}');
      delete from public.outbox_events where aggregate_id='${store}' or aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.table_sessions where store_id='${store}');
      ${['session_receipt_access', 'session_receipts', 'session_settlement_audit_log', 'session_settlements', 'session_checkout_snapshots', 'operation_requests', 'order_events', 'order_requests', 'order_items', 'orders', 'ticket_counters', 'guest_access', 'table_pin_audit_log'].map(t => `delete from public.${t} where store_id='${store}';`).join('\n')}
      delete from public.session_code_deliveries where session_id in(select id from public.table_sessions where store_id='${store}');
      ${['table_sessions', 'qr_codes', 'dining_tables', 'menu_items', 'menu_categories', 'owner_members'].map(t => `delete from public.${t} where store_id='${store}';`).join('\n')}
      delete from public.stores where id='${store}';
      delete from public.guest_browser_contexts where token_hash in('${browserHashes.join("','")}');commit;`);
  });
  for (const id of users) await cleanup(async () => { const { error } = await admin.auth.admin.deleteUser(id); assert(!error); });
  if (originalEnabled !== undefined) await cleanup(() => sql(`update public.realtime_delivery_config set owner_enabled=${originalEnabled === 't'} where singleton`));
  await cleanup(() => {
    if (!appDir) return;
    const target = realpathSync(appDir), parent = realpathSync(dirname(root)), rel = relative(parent, target);
    assert(rel.startsWith('qr-realtime-browser-') && !rel.includes(sep), 'Cleanup must remain inside our temporary directory');
    rmSync(target, { recursive: true, force: true });
  });
  if (cleanupErrors.length) { evidence.cleanupErrors = cleanupErrors; evidence.result = 'FAIL'; process.exitCode = 1; }
  evidence.finishedAt = new Date().toISOString();
  evidence.limits = 'Development HTTP only. No hosted verification, production HTTPS cookie proof, full offline/focus/history/token expiry or capacity claim. Domain writes via page fetch use real browser sessions; login/PIN and observed UI are mounted.';
  mkdirSync(dirname(evidencePath), { recursive: true }); writeFileSync(evidencePath, safe(JSON.stringify(evidence, null, 2)) + '\n');
  console.log(`${evidence.result}: ${Object.keys(evidence.cases).length} browser cases; evidence docs/reports/evidence/REALTIME_QA01_BROWSER.json`);
}
