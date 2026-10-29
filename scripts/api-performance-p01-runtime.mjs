/** Local production HTTP/Realtime matrix. Real Auth/RPC/PostgreSQL/private WS.
 * node scripts/api-performance-p01-runtime.mjs
 * No .env load, provider calls, fixture response substitution or production IO.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createServer as createHttpsServer, request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const status = JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/supabase/dist/supabase.js'), 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }));
assert.equal(status.API_URL, 'http://127.0.0.1:15421');
const container = 'supabase_db_qr-ordering-p1c02-local';
const sql = query => execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();
const sqlAsync = query => new Promise((done, reject) => {
  const p = spawn('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', data => { out += data; }); p.stderr.resume(); p.once('error', reject); p.once('exit', code => code === 0 ? done(out.trim()) : reject(Error('Local SQL failed'))); p.stdin.end(query);
});
const sha = value => createHash('sha256').update(value).digest('hex');
const store = randomUUID(), category = randomUUID(), item = randomUUID(), takeawayQr = randomUUID();
const tables = Array.from({ length: 50 }, () => ({ id: randomUUID(), qr: randomUUID(), session: randomUUID() }));
const users = [], guests = [], controllers = [];
const directory = mkdtempSync(join(dirname(root), 'qr-p01-runtime-'));
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const evidence = { startedAt: new Date().toISOString(), result: 'RUNNING', head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  environment: { node: process.version, app: 'isolated Next production build', database: 'local Docker Supabase', fixture: { stores: 1, owners: 50, tables: 50, menuItems: 200 } },
  limits: 'Unchanged-path current baseline, not before/after. Bounded closed-loop bursts, warmed server/DB. Realtime uses production SnapshotController transpiled unchanged and real SDK sockets; visibility/online are controller inputs, not browser OS lifecycle. Short observed windows normalize requests/min; no sustained capacity or real-device claim. No external payment/storage provider performance measured. Per-sample percentiles need n>=20 (p95) / n>=100 (p99).',
  http: [], realtime: [], plans: [], cleanup: {} };
const output = join(root, 'docs/reports/evidence/API_PERFORMANCE_P01_RUNTIME.json');
const save = () => writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
const delay = ms => new Promise(done => setTimeout(done, ms));
const round = n => Math.round(n * 100) / 100;
const stats = values => {
  const a = [...values].sort((a, b) => a - b), p = q => a[Math.ceil(q * a.length) - 1];
  return { n: a.length, min: round(a[0]), p50: round(p(.5)), p95: a.length >= 20 ? round(p(.95)) : null, p99: a.length >= 100 ? round(p(.99)) : null, max: round(a.at(-1)) };
};
async function until(fn, label, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (!fn()) { assert(Date.now() < deadline, label); await delay(50); }
}
let server, proxy, certificate, base, previousEnabled, buildLog = '', SnapshotController;
function fetchLocal(url, options = {}) {
  const target = new URL(url); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.protocol, 'https:');
  return new Promise((done, reject) => {
    const req = httpsRequest(target, { method: options.method ?? 'GET', headers: options.headers, signal: options.signal, ca: certificate }, response => {
      const chunks = []; response.on('data', data => chunks.push(data)); response.once('error', reject);
      response.once('end', () => { const body = Buffer.concat(chunks); done({ status: response.statusCode, ok: response.statusCode >= 200 && response.statusCode < 300,
        arrayBuffer: async () => body, json: async () => JSON.parse(body.toString()),
        headers: { get: name => response.headers[name.toLowerCase()] ?? null, getSetCookie: () => response.headers['set-cookie'] ?? [] } }); });
    });
    req.once('error', reject); req.end(options.body);
  });
}
async function request(path, cookie, body, method = body === undefined ? 'GET' : 'POST', expected = 200) {
  const at = performance.now();
  const r = await fetchLocal(base + path, { method, headers: { origin: base, accept: 'application/json', ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const bytes = Buffer.from(await r.arrayBuffer());
  const result = { status: r.status, durationMs: round(performance.now() - at), bodyBytes: bytes.length, cacheControl: r.headers.get('cache-control') };
  assert.equal(r.status, expected, `HTTP ${path.split('?')[0].replace(/[0-9a-f-]{36}/g, '{id}')} status ${r.status}`);
  return { ...result, data: bytes.length ? JSON.parse(bytes.toString()).data : null, cookies: r.headers.getSetCookie() };
}
function dbSample() { return JSON.parse(sql(`select json_build_object('connections',(select count(*) from pg_stat_activity where datname=current_database()),'lockWaiters',(select count(*) from pg_stat_activity where wait_event_type='Lock'),'deadlocks',deadlocks,'tempBytes',temp_bytes) from pg_stat_database where datname=current_database()`)); }
async function createClients(count, sameOwner = false) {
  const clients = [];
  for (let i = 0; i < count; i++) {
    const owner = users[sameOwner ? 0 : i];
    const auth = (await request('/api/owner/realtime/authorization', owner.cookie, undefined, 'POST')).data;
    assert(auth.enabled);
    const ws = createClient(status.API_URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false }, accessToken: async () => auth.accessToken });
    await ws.realtime.setAuth(auth.accessToken);
    const state = { reads: [], hints: 0, mode: '', snapshotVersion: 0, active: 0, maxActive: 0 };
    let reportState, channel;
    const controller = new SnapshotController({
      transport: { subscribe(onHint, onState) {
        reportState = onState;
        channel = ws.channel(auth.topic, { config: { private: true } }).on('broadcast', { event: 'invalidation' }, e => { state.hints++; onHint(e.payload); });
        channel.subscribe(s => { if (s === 'SUBSCRIBED') onState('live'); else if (['CLOSED', 'CHANNEL_ERROR', 'TIMED_OUT'].includes(s)) onState('reconnecting'); });
        return () => { void ws.removeChannel(channel); };
      } },
      fetchSnapshot: async signal => {
        const at = performance.now(); state.active++; state.maxActive = Math.max(state.maxActive, state.active);
        try {
          const r = await fetchLocal(base + '/api/owner/settings/ordering', { headers: { cookie: owner.cookie }, signal });
          const data = await r.json(); state.reads.push({ status: r.status, durationMs: round(performance.now() - at) });
          if (!r.ok) throw Object.assign(Error('Snapshot failed'), { status: r.status });
          assert.equal(data.data.storeId, store); return data.data;
        } finally { state.active--; }
      },
      applySnapshot: data => { state.snapshotVersion = data.version; },
      onState: value => { state.mode = value.mode; },
    });
    const client = { controller, ws, state, disconnect() { ws.realtime.disconnect(); reportState('reconnecting'); } };
    controllers.push(client); clients.push(client); controller.start();
  }
  await until(() => clients.every(c => c.state.mode === 'live'), 'Private subscriptions not live', 45000);
  await delay(300);
  return clients;
}
async function stop(clients) { for (const c of clients) { c.controller.stop(); await c.ws.removeAllChannels(); c.ws.realtime.disconnect(); controllers.splice(controllers.indexOf(c), 1); } }
async function change() {
  const input = JSON.stringify({ storeId: store, ownerId: users[49].id, requestId: randomUUID(), expectedVersion: Number(sql(`select version from public.stores where id='${store}'`)), acceptingOrders: true });
  const value = JSON.parse(await sqlAsync(`set role service_role; select public.p6_ordering_execute('patch','${input}'::jsonb);`));
  assert(!value.error, 'Domain writer rejected'); return value.data.version;
}
try {
  mkdirSync(join(root, 'docs/reports/evidence'), { recursive: true }); save();
  for (const p of ['src', 'public', 'docs/contracts', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs']) cpSync(join(root, p), join(directory, p), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(directory, 'node_modules'), 'junction');
  for (const name of ['controller', 'types']) {
    const input = readFileSync(join(root, `src/features/realtime/${name}.ts`), 'utf8');
    const compiled = ts.transpileModule(input, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText.replace("from './types'", "from './types.mjs'");
    writeFileSync(join(directory, name + '.mjs'), compiled);
  }
  ({ SnapshotController } = await import(pathToFileURL(join(directory, 'controller.mjs')).href));
  const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening'); const port = probe.address().port; await new Promise(done => probe.close(done));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(directory, 'key.pem'), '-out', join(directory, 'cert.pem'), '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost'], { stdio: 'ignore', windowsHide: true });
  certificate = readFileSync(join(directory, 'cert.pem'));
  proxy = createHttpsServer({ key: readFileSync(join(directory, 'key.pem')), cert: certificate }, (req, res) => {
    const upstream = httpRequest({ hostname: '127.0.0.1', port, path: req.url, method: req.method, headers: { ...req.headers, 'x-forwarded-proto': 'https' } }, reply => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
    upstream.once('error', () => { res.writeHead(502); res.end(); }); req.pipe(upstream);
  });
  proxy.listen(0, '127.0.0.1'); await once(proxy, 'listening'); base = 'https://127.0.0.1:' + proxy.address().port;
  evidence.environment.transport = 'Loopback HTTPS proxy; ephemeral self-signed CA trusted only by runner requests. Production APP_BASE_URL remains HTTPS.';
  const key = () => JSON.stringify({ v1: randomBytes(32).toString('base64') });
  const env = { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', OWNER_BOOTSTRAP_ENABLED: 'false', OWNER_REALTIME_ENABLED: 'true', SMART_VOICE_ENABLED: 'false', OWNER_TAKEAWAY_QUICK_PIN_ENABLED: 'false',
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
    APP_ORIGIN: base, APP_BASE_URL: base, TABLE_SESSION_ENCRYPTION_KEYS: key(), TABLE_SESSION_ACTIVE_KEY_ID: 'v1', TABLE_PIN_HMAC_KEYS: key(), TABLE_PIN_ACTIVE_HMAC_KEY_ID: 'v1', PICKUP_ENCRYPTION_KEYS: key(), PICKUP_ACTIVE_ENCRYPTION_KEY_ID: 'v1', PICKUP_HMAC_KEYS: key(), PICKUP_ACTIVE_HMAC_KEY_ID: 'v1' };
  const build = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  build.stdout.on('data', data => { buildLog = (buildLog + data).slice(-8000); }); build.stderr.on('data', data => { buildLog = (buildLog + data).slice(-8000); });
  assert.equal((await once(build, 'exit'))[0], 0, 'Isolated build failed'); evidence.buildPassed = true;
  previousEnabled = sql('select owner_enabled from public.realtime_delivery_config where singleton');
  sql(`update public.realtime_delivery_config set owner_enabled=true where singleton; insert into public.stores(id,name,table_entry_mode) values('${store}','P01 RUNTIME DISPOSABLE','QR_QUICK');
    insert into public.menu_categories(id,store_id,name) values('${category}','${store}','P01 runtime');
    insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','P01 item',20000);
    insert into public.menu_items(store_id,category_id,name,price_vnd) select '${store}','${category}','P01 item '||n,20000+n from generate_series(2,200) n;
    insert into public.qr_codes(store_id,type,public_code) values('${store}','takeaway','${takeawayQr}');
    ${tables.map((t, i) => `insert into public.dining_tables(id,store_id,label) values('${t.id}','${store}','P01 table ${i + 1}'); insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${t.id}','${t.qr}'); insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${t.session}','${store}','${t.id}','${sha(randomUUID())}',clock_timestamp()+interval '24 hours');`).join('\n')}`);
  for (let i = 0; i < 50; i++) {
    const email = `p01-runtime-${randomUUID()}@example.invalid`, password = randomUUID() + 'Aa!9';
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true }); assert(!created.error && created.data.user);
    const id = created.data.user.id; users.push({ id }); sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${id}')`);
    const auth = createClient(status.API_URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const signed = await auth.auth.signInWithPassword({ email, password }); assert(!signed.error && signed.data.session);
    users.at(-1).cookie = `sb-127-auth-token=base64-${Buffer.from(JSON.stringify(signed.data.session)).toString('base64url')}`;
  }
  server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname=127.0.0.1', '--port=' + port], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); server.stdout.resume(); server.stderr.resume();
  for (let i = 0; ; i++) { try { if ((await fetchLocal(base + '/api/health')).ok) break; } catch { /* startup */ } assert(i < 200 && server.exitCode === null); await delay(100); }
  for (const table of tables) {
    const initial = await request('/api/public/qr/' + table.qr); const cookie = initial.cookies.map(c => c.split(';')[0]).join('; '); assert(cookie.includes('__Host-qr_guest='));
    // Node supplies the server-issued cookie explicitly; browser lifecycle proof is separate.
    guests.push({ cookie, table });
  }
  const scenarios = [
    ['owner-queue', '/api/owner/orders', i => users[i].cookie],
    ['owner-tables', '/api/owner/tables', i => users[i].cookie],
    ['owner-qr', '/api/owner/qr-codes', i => users[i].cookie],
    ['owner-menu', '/api/owner/menu', i => users[i].cookie],
    ['daily-revenue', '/api/owner/reports/daily-revenue', i => users[i].cookie],
    ['guest-menu', i => '/api/public/menu?qrCode=' + tables[i].qr, i => guests[i].cookie],
    ['guest-resolution', i => '/api/public/qr/' + tables[i].qr, i => guests[i].cookie],
  ];
  for (const [scenario, path, cookie] of scenarios) for (const count of [1, 5, 20, 50]) for (let run = 1; run <= 3; run++) {
    const at = performance.now(); const samples = await Promise.all(Array.from({ length: count }, (_, i) => request(typeof path === 'function' ? path(i) : path, cookie(i))));
    evidence.http.push({ scenario, clients: count, run, requests: samples.length, wallMs: round(performance.now() - at), latency: stats(samples.map(s => s.durationMs)), statuses: { 200: samples.length }, totalBodyBytes: samples.reduce((sum, s) => sum + s.bodyBytes, 0), cacheControl: [...new Set(samples.map(s => s.cacheControl))], resourcesAfter: dbSample() }); save();
  }
  const menuRevision = sql(`select menu_revision from public.stores where id='${store}'`);
  for (const count of [1, 5, 20, 50]) {
    // Distinct concurrency experiments must not accumulate a guest's 10/min
    // create budget. Preserve the real limiter and allow its window to expire.
    if (count > 1) { console.log(JSON.stringify({ phase: 'think-time', beforeClients: count, ms: 61000 })); await delay(61000); }
    for (let run = 1; run <= 3; run++) {
    const at = performance.now(); const samples = await Promise.all(guests.slice(0, count).map(g => request('/api/public/orders', g.cookie, { qrCode: g.table.qr, clientRequestId: randomUUID(), menuRevision, items: [{ menuItemId: item, quantity: 1, optionIds: [], note: null }], note: null }, 'POST', 201)));
    evidence.http.push({ scenario: 'dine-in-create', clients: count, run, requests: samples.length, wallMs: round(performance.now() - at), latency: stats(samples.map(s => s.durationMs)), statuses: { 201: samples.length }, totalBodyBytes: samples.reduce((sum, s) => sum + s.bodyBytes, 0), resourcesAfter: dbSample() }); save();
    }
  }
  // Real RPC plans, rollback-wrapped because rate checks write. No SQL bodies/UUIDs persisted.
  for (const [rpc, input] of [['p6_ordering_execute', { storeId: store, ownerId: users[0].id }], ['p2_menu_execute', { qrCode: tables[0].qr, browserHash: sha(guests[0].cookie.split('=')[1]), newBrowser: false }]]) {
    for (let run = 1; run <= 3; run++) {
      const action = rpc === 'p6_ordering_execute' ? 'get' : 'public';
      const data = JSON.parse(sql(`begin;set local role service_role;explain(analyze,buffers,format json) select public.${rpc}('${action}','${JSON.stringify(input)}'::jsonb);rollback;`))[0];
      evidence.plans.push({ rpc, run, planningMs: data['Planning Time'], executionMs: data['Execution Time'], actualRows: data.Plan['Actual Rows'], sharedHit: data.Plan['Shared Hit Blocks'], sharedRead: data.Plan['Shared Read Blocks'], limitation: 'Outer function only; no nested plan attribution' });
    }
  }
  console.log(JSON.stringify({ phase: 'http', runs: evidence.http.length, result: 'PASS' })); save();
  for (const count of [1, 5, 20, 50]) {
    const clients = await createClients(count);
    for (let run = 1; run <= 3; run++) for (const mode of ['live', 'ws-outage', 'hidden', 'offline', 'resume']) {
      if (mode === 'live' && run > 1) { clients.forEach(c => c.controller.environment(true, true)); await until(() => clients.every(c => c.state.mode === 'live'), 'Resume handshake'); }
      if (mode === 'ws-outage') clients.forEach(c => c.disconnect());
      if (mode === 'hidden') clients.forEach(c => c.controller.environment(true, false));
      if (mode === 'offline') clients.forEach(c => c.controller.environment(false, false));
      if (mode === 'resume') clients.forEach(c => { c.ws.realtime.connect(); c.controller.environment(true, true); });
      await delay(300);
      clients.forEach(c => { c.state.reads = []; c.state.hints = 0; c.state.maxActive = c.state.active; });
      const at = performance.now(), version = mode === 'live' || mode === 'ws-outage' ? await change() : null;
      const windowMs = mode === 'offline' ? 1200 : 6800;
      await delay(windowMs);
      const elapsedMs = performance.now() - at;
      const reads = clients.flatMap(c => c.state.reads);
      const observation = { clients: count, run, mode, observedMs: round(elapsedMs), requests: reads.length, perClient: clients.map(c => c.state.reads.length), normalizedRequestsPerMinutePerClient: round(reads.length / count / elapsedMs * 60000), hints: clients.reduce((sum, c) => sum + c.state.hints, 0), maxInFlightPerClient: Math.max(...clients.map(c => c.state.maxActive)), states: [...new Set(clients.map(c => c.state.mode))], allConverged: version === null ? null : clients.every(c => c.state.snapshotVersion >= version), statusCounts: {}, latency: reads.length ? stats(reads.map(s => s.durationMs)) : null };
      for (const r of reads) observation.statusCounts[r.status] = (observation.statusCounts[r.status] ?? 0) + 1;
      evidence.realtime.push(observation); save();
      assert(reads.every(r => r.status === 200), 'Non-200 realtime read'); assert(observation.maxInFlightPerClient <= 1, 'Overlapping snapshots');
      if (mode === 'live' || mode === 'ws-outage') assert(observation.allConverged, 'Missed authorized snapshot');
      if (mode === 'hidden' || mode === 'offline') assert.equal(reads.length, 0, 'Unexpected background/offline read');
    }
    await stop(clients); console.log(JSON.stringify({ phase: 'realtime', clients: count, runs: 3, result: 'PASS' }));
  }
  const clients = await createClients(2, true); await delay(1000); await stop(clients); evidence.sameOwnerTwoIndependentTabs = 'Two private sockets and authorized independent controller snapshots passed; not mounted browser lifecycle';
  evidence.result = 'PASS';
} catch (error) {
  evidence.result = 'FAIL'; evidence.failure = { name: error.name, message: String(error.message).replace(/[0-9a-f-]{36}/gi, '{id}').slice(0, 250) }; process.exitCode = 1;
} finally {
  for (const c of [...controllers]) { try { await stop([c]); } catch { /* retain overall cleanup evidence below */ } }
  if (proxy) { proxy.closeAllConnections(); await new Promise(done => proxy.close(done)); }
  if (server && server.exitCode === null) { const stopped = once(server, 'exit'); server.kill(); await stopped; }
  try {
    const browserHashes = sql(`select distinct browser_context_hash from public.guest_access where store_id='${store}'`).split('\n').filter(Boolean);
    const ownerIds = users.map(u => `'${u.id}'`).join(',');
    sql(`begin; set local session_replication_role=replica;
      delete from public.outbox_events where aggregate_id='${store}' or aggregate_id in(select id from public.orders where store_id='${store}') or aggregate_id in(select id from public.table_sessions where store_id='${store}');
      ${['order_events', 'order_requests', 'order_items', 'orders', 'ticket_counters', 'guest_access', 'table_sessions', 'qr_codes', 'dining_tables', 'menu_items', 'menu_categories', 'operation_requests', 'owner_members'].map(t => `delete from public.${t} where store_id='${store}';`).join('\n')}
      delete from public.stores where id='${store}';
      ${browserHashes.length ? `delete from public.guest_browser_contexts where token_hash in(${browserHashes.map(h => `'${h}'`).join(',')});` : ''}
      ${ownerIds ? `delete from public.security_rate_buckets where key_hash in(select encode(extensions.digest('owner:'||u||':'||a,'sha256'),'hex') from unnest(array[${ownerIds}]) u cross join unnest(array['read','write']) a);` : ''}
      commit;`);
    for (const u of users) { const deleted = await admin.auth.admin.deleteUser(u.id); assert(!deleted.error); }
    if (previousEnabled !== undefined) sql(`update public.realtime_delivery_config set owner_enabled=${previousEnabled === 't'} where singleton`);
    evidence.cleanup.db = 'Exact generated store and auth IDs removed; previous local realtime flag restored';
  } catch { evidence.cleanup.db = 'FAIL: inspect scoped local fixture'; evidence.result = 'FAIL'; process.exitCode = 1; }
  try {
    const target = realpathSync(directory), parent = realpathSync(dirname(root));
    assert(target.startsWith(parent + sep) && relative(parent, target).startsWith('qr-p01-runtime-'));
    rmSync(join(target, 'node_modules'), { recursive: true, force: true }); rmSync(target, { recursive: true, force: true }); evidence.cleanup.workspace = 'Verified temporary directory and dependency junction removed';
  } catch { evidence.cleanup.workspace = 'FAIL: temporary directory remains'; evidence.result = 'FAIL'; process.exitCode = 1; }
  evidence.completedAt = new Date().toISOString(); save(); console.log(JSON.stringify({ result: evidence.result, failure: evidence.failure, artifact: 'docs/reports/evidence/API_PERFORMANCE_P01_RUNTIME.json' }));
}
