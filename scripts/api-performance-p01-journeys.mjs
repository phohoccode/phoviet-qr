/** Real Chromium production journeys against disposable local Supabase only.
 * node scripts/api-performance-p01-journeys.mjs
 * No response mocks, raw HAR, cookies, PINs or row contents are persisted.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createServer as httpsServer, request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const root = resolve(import.meta.dirname, '..');
const local = JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/supabase/dist/supabase.js'), 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(local.API_URL, 'http://127.0.0.1:15421');
const sql = input => execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const store = randomUUID(), category = randomUUID();
const tables = Array.from({ length: 12 }, () => ({ id: randomUUID(), qr: randomUUID() }));
const directory = mkdtempSync(join(dirname(root), 'qr-p01-journeys-'));
const admin = createClient(local.API_URL, local.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const evidence = { startedAt: new Date().toISOString(), result: 'RUNNING', head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  environment: { app: 'isolated Next production build + loopback HTTPS', database: 'local Docker Supabase', fixture: { stores: 1, owners: 1, tables: 12, menuItems: 200 }, repeats: 3 },
  limits: 'Current baseline for unchanged paths, not A/B. Desktop and emulated mobile; cold HTTP cache is not cold DB/OS. Warm guest reload retains cookies/cache; warm owner is SPA tab navigation. Synthetic items have no external images. Waterfalls contain only method/sanitized route/status/timing/byte counts. No LCP/INP/CLS, hydration profile, provider, sustained capacity or production claim.', owner: [], guest: [], cleanup: {} };
const output = join(root, 'docs/reports/evidence/API_PERFORMANCE_P01_JOURNEYS.json');
const save = () => writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
const delay = ms => new Promise(done => setTimeout(done, ms));
const round = n => Math.round(n * 100) / 100;
const safeRoute = url => { const u = new URL(url); return u.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '{id}').replace(/\/q\/[^/]+/, '/q/{code}') + (u.search ? '?[redacted]' : ''); };
let server, proxy, browser, base, owner, certificate;
function localFetch(path, body, cookie) {
  return new Promise((done, reject) => {
    const req = httpsRequest(base + path, { ca: certificate, method: body === undefined ? 'GET' : 'POST', headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, timeout: 15000 }, response => {
      let text = ''; response.on('data', data => { text += data; }); response.on('end', () => { try { done({ status: response.statusCode, data: text ? JSON.parse(text).data : null }); } catch { reject(Error('Invalid local JSON response')); } });
    }); req.on('timeout', () => req.destroy(Error('Local request timed out'))); req.on('error', reject); req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
async function measure(page, action, ready) {
  const entries = [], tasks = [], at = performance.now();
  const onResponse = response => { tasks.push((async () => {
    const request = response.request(), timing = request.timing();
    let bodyBytes = null, transferBytes = null;
    try { bodyBytes = (await response.body()).length; transferBytes = (await request.sizes()).responseBodySize; } catch { /* redirected/aborted body */ }
    entries.push({ method: request.method(), route: safeRoute(response.url()), status: response.status(), resource: request.resourceType(), startMs: round(timing.startTime - performance.timeOrigin - at), headersMs: round(timing.responseStart), bodyBytes, transferBytes, cacheControl: response.headers()['cache-control'] ?? null });
  })()); };
  page.on('response', onResponse); await action(); await ready(); const readyMs = round(performance.now() - at);
  await page.waitForLoadState('networkidle'); await delay(350);
  page.off('response', onResponse); await Promise.all(tasks);
  const expectedDenied = e => e.route.startsWith('/api/public/table-sessions/current/bill') && [401, 403].includes(e.status);
  if (entries.some(e => e.status >= 400 && !expectedDenied(e))) { evidence.failedObservation = entries; save(); }
  assert(entries.every(e => e.status < 400 || expectedDenied(e)), 'Unexpected browser HTTP error');
  return { readyMs, requests: entries.length, apiRequests: entries.filter(e => e.route.startsWith('/api/')).length, bodyBytes: entries.reduce((n, e) => n + (e.bodyBytes ?? 0), 0), transferBodyBytes: entries.reduce((n, e) => n + (e.transferBytes ?? 0), 0), waterfall: entries.sort((a, b) => a.startMs - b.startMs) };
}
async function contextFor(device) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: device === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, isMobile: device === 'mobile', hasTouch: device === 'mobile' });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  const cdp = await context.newCDPSession(page); await cdp.send('Network.enable');
  if (device === 'mobile') { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 1.5 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }); }
  return { context, page, cdp };
}
try {
  save();
  for (const p of ['src', 'public', 'docs/contracts', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs']) cpSync(join(root, p), join(directory, p), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(directory, 'node_modules'), 'junction');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(directory, 'key.pem'), '-out', join(directory, 'cert.pem'), '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost'], { windowsHide: true, stdio: 'ignore' });
  certificate = readFileSync(join(directory, 'cert.pem'));
  const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening'); const port = probe.address().port; await new Promise(done => probe.close(done));
  proxy = httpsServer({ key: readFileSync(join(directory, 'key.pem')), cert: certificate }, (req, res) => {
    const upstream = httpRequest({ hostname: '127.0.0.1', port, path: req.url, method: req.method, headers: { ...req.headers, 'x-forwarded-proto': 'https' } }, reply => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
    upstream.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(upstream);
  }); proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening'); base = 'https://127.0.0.1:' + proxy.address().port;
  const key = () => JSON.stringify({ v1: randomBytes(32).toString('base64') });
  const env = { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', OWNER_BOOTSTRAP_ENABLED: 'false', OWNER_REALTIME_ENABLED: 'false', SMART_VOICE_ENABLED: 'false', OWNER_TAKEAWAY_QUICK_PIN_ENABLED: 'false',
    NEXT_PUBLIC_SUPABASE_URL: local.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY || local.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: local.SERVICE_ROLE_KEY, APP_ORIGIN: base, APP_BASE_URL: base,
    TABLE_SESSION_ENCRYPTION_KEYS: key(), TABLE_SESSION_ACTIVE_KEY_ID: 'v1', TABLE_PIN_HMAC_KEYS: key(), TABLE_PIN_ACTIVE_HMAC_KEY_ID: 'v1', PICKUP_ENCRYPTION_KEYS: key(), PICKUP_ACTIVE_ENCRYPTION_KEY_ID: 'v1', PICKUP_HMAC_KEYS: key(), PICKUP_ACTIVE_HMAC_KEY_ID: 'v1' };
  const build = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); build.stdout.resume(); build.stderr.resume();
  assert.equal((await once(build, 'exit'))[0], 0, 'Production build'); evidence.buildPassed = true;
  sql(`insert into public.stores(id,name) values('${store}','P01 JOURNEYS DISPOSABLE'); insert into public.menu_categories(id,store_id,name) values('${category}','${store}','P01 menu');
    insert into public.menu_items(store_id,category_id,name,price_vnd) select '${store}','${category}','P01 item '||n,20000+n from generate_series(1,200) n;
    ${tables.map((t, i) => `insert into public.dining_tables(id,store_id,label) values('${t.id}','${store}','P01 table ${i + 1}'); insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${t.id}','${t.qr}');`).join('\n')}`);
  const email = `p01-journeys-${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa!9';
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true }); assert(!created.error && created.data.user); owner = { id: created.data.user.id, email, password };
  sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${owner.id}')`);
  const auth = createClient(local.API_URL, local.PUBLISHABLE_KEY || local.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const signed = await auth.auth.signInWithPassword({ email, password }); assert(!signed.error && signed.data.session);
  owner.cookie = 'sb-127-auth-token=base64-' + Buffer.from(JSON.stringify(signed.data.session)).toString('base64url');
  server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname=127.0.0.1', '--port=' + port], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); server.stdout.resume(); server.stderr.resume();
  for (let i = 0; ; i++) { try { if ((await localFetch('/api/health')).status === 200) break; } catch { /* startup */ } assert(i < 200 && server.exitCode === null); await delay(100); }
  browser = await chromium.launch({ headless: true }); evidence.environment.chromium = browser.version();
  for (const device of ['desktop', 'mobile']) {
    const { context, page, cdp } = await contextFor(device);
    await page.goto(base + '/login'); await page.locator('input[name=email]').fill(email); await page.locator('input[name=password]').fill(password); await page.locator('button[type=submit]').click(); await page.waitForURL('**/dashboard');
    for (let run = 1; run <= 3; run++) {
      await cdp.send('Network.clearBrowserCache');
      evidence.owner.push({ device, run, tab: 'orders', cache: 'cold-http', ...await measure(page, () => page.goto(base + '/dashboard?tab=orders'), () => page.getByRole('button', { name: 'Đơn hàng', exact: true }).waitFor()) }); save();
      for (const [tab, label, endpoint] of [['tables', 'Bàn', '/api/owner/tables'], ['menu', 'Menu', '/api/owner/menu'], ['reports', 'Báo cáo', '/api/owner/reports/daily-revenue'], ['settings', 'Cài đặt', '/api/owner/settings/ordering']]) {
        evidence.owner.push({ device, run, tab, cache: 'warm-spa', ...await measure(page, async () => {
          const response = page.waitForResponse(r => r.url().split('?')[0].endsWith(endpoint) && r.request().method() === 'GET'); await page.getByRole('button', { name: label, exact: true }).click(); assert.equal((await response).status(), 200);
        }, async () => { if (tab === 'settings') await page.getByText('Tiếp nhận đơn hàng quán (Admission Control)', { exact: true }).waitFor(); }) }); save();
      }
    }
    await context.close(); console.log(JSON.stringify({ phase: 'owner-browser', device, runs: 3, result: 'PASS' }));
  }
  let nextTable = 0;
  for (const mode of ['PIN_REQUIRED', 'QR_QUICK']) {
    // Fixture policy changes use the real domain RPC and full CAS/acknowledgement.
    const input = { storeId: store, ownerId: owner.id, requestId: randomUUID(), expectedVersion: Number(sql(`select version from public.stores where id='${store}'`)), tableEntryMode: mode, reason: 'Disposable performance journey', acknowledgeRemoteQrRisk: true };
    const changed = JSON.parse(sql(`set role service_role;select public.p6_ordering_execute('patch','${JSON.stringify(input)}'::jsonb);`)); assert(!changed.error);
    for (const device of ['desktop', 'mobile']) for (let run = 1; run <= 3; run++) {
      const table = tables[nextTable++], opened = await localFetch(`/api/owner/tables/${table.id}/sessions`, { requestId: randomUUID() }, owner.cookie); assert.equal(opened.status, 201);
      const { context, page, cdp } = await contextFor(device);
      for (const cache of ['cold-http', 'warm-reload']) {
        if (cache === 'cold-http') await cdp.send('Network.clearBrowserCache');
        const sample = await measure(page, () => page.goto(base + '/q/' + table.qr), () => page.getByRole('button', { name: /(?:Chọn|Xem chi tiết) P01 item 1$/ }).waitFor());
        if (mode === 'PIN_REQUIRED' && cache === 'cold-http') sample.authorization = await measure(page, async () => { const pin = page.locator('input[name=sessionCode]'); await pin.fill(opened.data.sessionCredential.sessionCode); await pin.locator('xpath=ancestor::form').locator('button[type=submit]').click(); }, () => page.locator('input[name=sessionCode]').waitFor({ state: 'hidden' }));
        sample.cart = await measure(page, async () => {
          await page.getByRole('button', { name: 'Chọn P01 item 1', exact: true }).click(); await page.getByRole('button', { name: /Thêm vào giỏ/ }).click();
          await page.getByRole('button', { name: 'Đóng chi tiết món', exact: true }).waitFor({ state: 'hidden' });
          await page.getByRole('button', { name: /^Giỏ hàng xem trước có/ }).click(); await page.getByRole('button', { name: 'Đóng giỏ hàng', exact: true }).click();
        }, () => page.getByRole('button', { name: 'Đóng giỏ hàng', exact: true }).waitFor({ state: 'hidden' }));
        evidence.guest.push({ mode, device, run, cache, ...sample }); save();
      }
      await context.close();
    }
    console.log(JSON.stringify({ phase: 'guest-browser', mode, runs: 12, result: 'PASS' }));
  }
  evidence.result = 'PASS';
} catch (error) {
  evidence.result = 'FAIL'; evidence.failure = { name: error.name, message: String(error.message).replace(/[0-9a-f-]{36}/gi, '{id}').slice(0, 250) }; process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (proxy) { proxy.closeAllConnections(); await new Promise(done => proxy.close(done)); }
  if (server && server.exitCode === null) { const stopped = once(server, 'exit'); server.kill(); await stopped; }
  try {
    const hashes = sql(`select distinct browser_context_hash from public.guest_access where store_id='${store}'`).split('\n').filter(Boolean);
    sql(`begin;set local session_replication_role=replica;delete from public.outbox_events where aggregate_id='${store}' or aggregate_id in(select id from public.table_sessions where store_id='${store}');
      ${['table_pin_audit_log', 'table_qr_audit_log', 'table_entry_mode_audit', 'table_session_lifecycle_audit_log'].map(t => `delete from public.${t} where store_id='${store}';`).join('\n')}
      ${['guest_access', 'table_sessions', 'qr_codes', 'dining_tables', 'menu_items', 'menu_categories', 'operation_requests', 'owner_members'].map(t => `delete from public.${t} where store_id='${store}';`).join('\n')}
      delete from public.stores where id='${store}';${hashes.length ? `delete from public.guest_browser_contexts where token_hash in(${hashes.map(h => `'${h}'`).join(',')});` : ''}commit;`);
    if (owner) { const deleted = await admin.auth.admin.deleteUser(owner.id); assert(!deleted.error); }
    evidence.cleanup.db = 'Exact generated store, guest contexts and owner removed';
  } catch { evidence.cleanup.db = 'FAIL'; evidence.result = 'FAIL'; process.exitCode = 1; }
  try {
    const target = realpathSync(directory), parent = realpathSync(dirname(root)); assert(target.startsWith(parent + sep) && relative(parent, target).startsWith('qr-p01-journeys-'));
    rmSync(join(target, 'node_modules'), { recursive: true, force: true }); rmSync(target, { recursive: true, force: true }); evidence.cleanup.workspace = 'Verified temporary directory and dependency junction removed';
  } catch { evidence.cleanup.workspace = 'FAIL'; evidence.result = 'FAIL'; process.exitCode = 1; }
  evidence.completedAt = new Date().toISOString(); save(); console.log(JSON.stringify({ result: evidence.result, failure: evidence.failure, artifact: relative(root, output) }));
}
