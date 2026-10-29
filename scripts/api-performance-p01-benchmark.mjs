/** Local-only real production app A/B. No runtime mocks; never loads .env files. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const root = resolve(import.meta.dirname, '..');
const evidenceDir = join(root, 'docs/reports/evidence');
const status = JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/supabase/dist/supabase.js'), 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }));
assert.equal(status.API_URL, 'http://127.0.0.1:15421', 'Refuse any non-local backend');
const container = 'supabase_db_qr-ordering-p1c02-local';
const sql = input => execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();
const store = randomUUID(), code = randomUUID(), table = randomUUID(), category = randomUUID();
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const tempRoot = mkdtempSync(join(dirname(root), 'qr-p01-bench-'));
const users = [], apps = [];
const beforeFiles = ['OwnerShell.tsx', 'use-owner-dashboard-data.ts', 'settings/StoreAdmissionControlCard.tsx', 'settings/TableOrderingModeCard.tsx', 'settings/use-store-admission.ts', 'settings/use-table-ordering-mode.ts'];
const round = value => Math.round(value * 100) / 100;
function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const p = q => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
  return { n: sorted.length, min: round(sorted[0]), p50: round(p(.5)), p95: sorted.length >= 20 ? round(p(.95)) : null, p99: sorted.length >= 100 ? round(p(.99)) : null, max: round(sorted.at(-1)), mean: round(sorted.reduce((n, v) => n + v, 0) / sorted.length) };
}
const result = {
  startedAt: new Date().toISOString(), result: 'RUNNING', head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  environment: { node: process.version, platform: process.platform, backend: 'local Supabase Docker 15421', app: 'Next production build in isolated copies', fixture: { stores: 1, owners: 50, tables: 1, menuItems: 200, categories: 1 }, repeats: 3 },
  methodology: 'Before restores only six owner settings files from HEAD; all other source is identical to current. Same fixture and host. Real Auth/PostgREST/DB, no mocks. Browser cold means fresh HTTP cache after login (not cold OS/DB); warm means SPA re-entry. HTTP models measured settings fanout (one GET then two parallel card GETs before, one GET after), not 50 full browser devices. No rate limit reset or weakening. Closed-loop bounded bursts, no production extrapolation. p95 requires n>=20, p99 n>=100; three browser repeats support only min/median/max.',
  phases: [],
};
mkdirSync(evidenceDir, { recursive: true });
const output = join(evidenceDir, 'API_PERFORMANCE_P01_BENCHMARK.json');
const save = () => writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
function safeRoute(url) {
  const parsed = new URL(url);
  return parsed.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '{id}').replace(/\/q\/[^/]+/, '/q/{code}') + (parsed.search ? '?[redacted]' : '');
}
function dbSample() {
  return JSON.parse(sql(`select json_build_object('connections',(select count(*) from pg_stat_activity where datname=current_database()),'lockWaiters',(select count(*) from pg_stat_activity where wait_event_type='Lock'),'deadlocks',deadlocks,'tempBytes',temp_bytes,'dbBytes',pg_database_size(current_database()),'statsReset',stats_reset) from pg_stat_database where datname=current_database()`));
}
function resources(pid) {
  let next = null;
  if (process.platform === 'win32') {
    try { next = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command', `Get-Process -Id ${Number(pid)} | Select-Object CPU,WorkingSet64,PrivateMemorySize64 | ConvertTo-Json -Compress`], { encoding: 'utf8', windowsHide: true })); } catch { /* sample unavailable */ }
  }
  let postgres = null;
  try { postgres = JSON.parse(execFileSync('docker', ['stats', '--no-stream', '--format', '{{json .}}', container], { encoding: 'utf8', windowsHide: true })); } catch { /* sample unavailable */ }
  return { next, postgres: postgres ? { cpu: postgres.CPUPerc, memory: postgres.MemUsage, memoryPercent: postgres.MemPerc } : null, db: dbSample() };
}
async function port() {
  const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
  const value = probe.address().port; await new Promise(done => probe.close(done)); return value;
}
async function until(check, timeout = 90000) {
  const deadline = Date.now() + timeout;
  while (!await check()) { assert(Date.now() < deadline, 'Bounded local wait timed out'); await new Promise(done => setTimeout(done, 100)); }
}
function plan() {
  const input = JSON.stringify({ storeId: store, ownerId: users[0].id });
  // The read RPC writes a rate bucket and takes a store lock; rollback every plan.
  const raw = sql(`begin; set local role service_role; explain(analyze,buffers,format json) select public.p6_ordering_execute('get','${input}'::jsonb); rollback;`);
  const data = JSON.parse(raw);
  // No SQL literal/UUID or returned row content is persisted.
  return data.map(item => ({ planningMs: item['Planning Time'], executionMs: item['Execution Time'], plan: { nodeType: item.Plan['Node Type'], actualRows: item.Plan['Actual Rows'], actualTotalMs: item.Plan['Actual Total Time'], sharedHit: item.Plan['Shared Hit Blocks'], sharedRead: item.Plan['Shared Read Blocks'], sharedDirtied: item.Plan['Shared Dirtied Blocks'] }, limitation: 'Outer function plan: includes real function runtime/buffers but does not expose nested statement plans.' }));
}
try {
  sql(`insert into public.stores(id,name) values('${store}','P01 DISPOSABLE');
    insert into public.dining_tables(id,store_id,label) values('${table}','${store}','P01 table');
    insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','takeaway',null,'${code}');
    insert into public.menu_categories(id,store_id,name) values('${category}','${store}','P01 menu');
    insert into public.menu_items(store_id,category_id,name,price_vnd) select '${store}','${category}','P01 item '||n,20000+n from generate_series(1,200) n;`);
  for (let i = 0; i < 50; i++) {
    const email = `p01-${randomUUID()}@example.invalid`, password = randomUUID() + 'aA!9';
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert(!created.error && created.data.user, 'Disposable user creation failed');
    users.push({ id: created.data.user.id, email, password });
    sql(`insert into public.owner_members(store_id,auth_user_id) values('${store}','${users.at(-1).id}')`);
    const auth = createClient(status.API_URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const signed = await auth.auth.signInWithPassword({ email, password });
    assert(!signed.error && signed.data.session, 'Disposable sign-in failed');
    users.at(-1).cookie = `sb-127-auth-token=base64-${Buffer.from(JSON.stringify(signed.data.session)).toString('base64url')}`;
  }
  result.catalog = JSON.parse(sql(`select json_build_object('pgStatStatements',(select count(*)>0 from pg_extension where extname='pg_stat_statements'),'functionSecurity',(select json_agg(json_build_object('name',proname,'definer',prosecdef,'config',proconfig,'anonExecute',has_function_privilege('anon',p.oid,'execute'),'authenticatedExecute',has_function_privilege('authenticated',p.oid,'execute'))) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in('p6_ordering_execute','p2_rate','p2_pin_rate')),'rlsTables',(select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relrowsecurity))`));
  for (const phase of ['before', 'after']) {
    const directory = join(tempRoot, phase); mkdirSync(directory);
    apps.push(directory);
    for (const path of ['src', 'public', 'docs/contracts', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs']) cpSync(join(root, path), join(directory, path), { recursive: true });
    symlinkSync(join(root, 'node_modules'), join(directory, 'node_modules'), 'junction');
    if (phase === 'before') for (const path of beforeFiles) {
      const full = 'src/components/owner/' + path;
      writeFileSync(join(directory, full), execFileSync('git', ['show', `HEAD:${full}`], { cwd: root }));
    }
    const listenPort = await port(), base = `http://127.0.0.1:${listenPort}`;
    const key = () => JSON.stringify({ v1: randomBytes(32).toString('base64') });
    const env = { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', OWNER_BOOTSTRAP_ENABLED: 'false',
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
      APP_ORIGIN: base, APP_BASE_URL: base, OWNER_REALTIME_ENABLED: 'false', SMART_VOICE_ENABLED: 'false', OWNER_TAKEAWAY_QUICK_PIN_ENABLED: 'false',
      TABLE_SESSION_ENCRYPTION_KEYS: key(), TABLE_SESSION_ACTIVE_KEY_ID: 'v1', TABLE_PIN_HMAC_KEYS: key(), TABLE_PIN_ACTIVE_HMAC_KEY_ID: 'v1',
      PICKUP_ENCRYPTION_KEYS: key(), PICKUP_ACTIVE_ENCRYPTION_KEY_ID: 'v1', PICKUP_HMAC_KEYS: key(), PICKUP_ACTIVE_HMAC_KEY_ID: 'v1',
    };
    const build = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let buildLog = ''; build.stdout.on('data', chunk => { buildLog += chunk; }); build.stderr.on('data', chunk => { buildLog += chunk; });
    const buildExit = (await once(build, 'exit'))[0];
    if (buildExit !== 0) {
      result.buildFailure = buildLog.replaceAll(status.SERVICE_ROLE_KEY, '[REDACTED]').replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[JWT]').slice(-2500);
      save();
    }
    assert.equal(buildExit, 0, `Isolated ${phase} build failed`);
    const server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname=127.0.0.1', `--port=${listenPort}`], { cwd: directory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    // Read logs without persisting arbitrary output. Only explicit allowlisted fields survive.
    const traces = [];
    server.stdout.on('data', chunk => { for (const line of String(chunk).split('\n')) { try { const event = JSON.parse(line); if (event.event === 'api.request' && event.operation === 'owner.ordering') traces.push({ status: event.status, durationMs: event.durationMs, method: event.method }); } catch { /* build/framework output */ } } });
    server.stderr.on('data', () => {});
    let browser;
    try {
      await until(async () => { assert(server.exitCode === null, 'Isolated server exited'); try { return (await fetch(base + '/api/health')).ok; } catch { return false; } });
      const measurement = { phase, buildPassed: true, sourceHashes: beforeFiles.map(path => ({ path, sha256: createHash('sha256').update(readFileSync(join(directory, 'src/components/owner', path))).digest('hex') })), browser: [], http: [], plans: [], resources: [] };
      result.phases.push(measurement); save();
      browser = await chromium.launch({ headless: true });
      result.environment.chromium = browser.version();
      for (const device of ['desktop', 'mobile']) {
        const context = await browser.newContext({ viewport: device === 'desktop' ? { width: 1440, height: 1000 } : { width: 390, height: 844 }, isMobile: device === 'mobile', hasTouch: device === 'mobile' });
        const page = await context.newPage();
        await page.goto(base + '/login');
        await page.locator('input[name=email]').fill(users[0].email); await page.locator('input[name=password]').fill(users[0].password);
        await page.locator('button[type=submit]').click(); await page.waitForURL('**/dashboard', { waitUntil: 'domcontentloaded' });
        const cdp = await context.newCDPSession(page);
        if (device === 'mobile') {
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
          await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 1.5 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
        }
        for (let run = 1; run <= 3; run++) for (const cache of ['cold-http', 'warm-spa']) {
          await page.goto(base + '/dashboard?tab=orders', { waitUntil: 'networkidle' });
          const entries = [], tasks = [], started = new Map();
          const onRequest = request => { started.set(request, performance.now()); };
          const onResponse = response => { tasks.push((async () => {
            const request = response.request();
            let bodyBytes = 0; try { bodyBytes = (await response.body()).length; } catch { /* redirect/abort */ }
            entries.push({ method: request.method(), route: safeRoute(response.url()), status: response.status(), durationMs: round(performance.now() - (started.get(request) ?? performance.now())), bodyBytes, cacheControl: response.headers()['cache-control'] ?? null });
          })()); };
          page.on('request', onRequest); page.on('response', onResponse);
          const at = performance.now();
          if (cache === 'cold-http') { await cdp.send('Network.clearBrowserCache'); await page.goto(base + '/dashboard?tab=settings', { waitUntil: 'networkidle' }); }
          else { await page.getByRole('button', { name: 'Cài đặt', exact: true }).click(); }
          await page.getByText('Tiếp nhận đơn hàng quán (Admission Control)', { exact: true }).waitFor();
          const visibleMs = performance.now() - at;
          await page.waitForTimeout(device === 'mobile' ? 1800 : 900);
          page.off('request', onRequest); page.off('response', onResponse); await Promise.allSettled(tasks);
          const ordering = entries.filter(entry => entry.route === '/api/owner/settings/ordering');
          assert.equal(ordering.length, phase === 'before' ? 3 : 1, `Unexpected ${phase} ${device} ${cache} GET count`);
          assert(ordering.every(entry => entry.status === 200));
          const resources = await page.evaluate(() => performance.getEntriesByType('resource').reduce((sum, entry) => ({ transferBytes: sum.transferBytes + entry.transferSize, decodedBytes: sum.decodedBytes + entry.decodedBodySize }), { transferBytes: 0, decodedBytes: 0 }));
          measurement.browser.push({ device, cache, run, visibleMs: round(visibleMs), orderingRequests: ordering.length, orderingBodyBytes: ordering.reduce((n, entry) => n + entry.bodyBytes, 0), waterfall: entries, pageResources: resources }); save();
        }
        await context.close();
      }
      await browser.close(); browser = undefined;
      const cookieName = users[0].cookie.split('=')[0];
      assert.equal(cookieName, 'sb-127-auth-token');
      const requestOne = async user => {
        const at = performance.now();
        const response = await fetch(base + '/api/owner/settings/ordering', { headers: { cookie: user.cookie }, signal: AbortSignal.timeout(15000) });
        const bytes = (await response.arrayBuffer()).byteLength;
        return { status: response.status, durationMs: round(performance.now() - at), bytes };
      };
      for (const concurrency of [1, 5, 20, 50]) {
        for (let run = 1; run <= 3; run++) {
          const at = performance.now(), requests = [], journeys = [];
          await Promise.all(users.slice(0, concurrency).map(async user => {
            const start = performance.now(); requests.push(await requestOne(user));
            if (phase === 'before') requests.push(...await Promise.all([requestOne(user), requestOne(user)]));
            journeys.push(performance.now() - start);
          }));
          const wallMs = performance.now() - at;
          const statuses = {}; for (const request of requests) statuses[request.status] = (statuses[request.status] ?? 0) + 1;
          measurement.http.push({ concurrency, run, requests: requests.length, wallMs: round(wallMs), rps: round(requests.length / wallMs * 1000), statuses, totalBodyBytes: requests.reduce((n, item) => n + item.bytes, 0), requestLatency: stats(requests.map(item => item.durationMs)), journeyLatency: stats(journeys), raw: requests });
          assert(requests.every(item => item.status === 200), `Non-200 in ${phase} bounded HTTP matrix; retain as regression evidence`);
        }
        measurement.resources.push({ concurrency, at: new Date().toISOString(), ...resources(server.pid) });
        save();
      }
      for (let run = 1; run <= 3; run++) measurement.plans.push({ run, ...plan()[0] });
      measurement.traces = traces;
      console.log(JSON.stringify({ phase, browserRuns: measurement.browser.length, browserRequestCounts: [...new Set(measurement.browser.map(item => item.orderingRequests))], httpRuns: measurement.http.length })); save();
    } finally {
      if (browser) await browser.close();
      server.kill(); await Promise.race([once(server, 'exit'), new Promise(done => setTimeout(done, 3000))]);
    }
  }
  result.result = 'PASS';
} catch (error) {
  result.result = 'FAIL'; result.failure = { name: error.name, message: String(error.message).replace(/[0-9a-f-]{36}/gi, '{id}').slice(0, 250) }; process.exitCode = 1;
} finally {
  // Only exact disposable IDs generated in this process are removed. No broad reset.
  if (users.length) {
    sql(`delete from public.security_rate_buckets where key_hash in(select encode(extensions.digest('owner:'||u||':'||a,'sha256'),'hex') from unnest(array[${users.map(user => `'${user.id}'`).join(',')}]) u cross join unnest(array['read','write']) a);`);
  }
  // Trusted cleanup transaction only; guards remain enabled throughout measurement.
  sql(`begin; set local session_replication_role=replica; delete from public.qr_codes where store_id='${store}'; delete from public.dining_tables where store_id='${store}'; delete from public.menu_items where store_id='${store}'; delete from public.menu_categories where store_id='${store}'; delete from public.owner_members where store_id='${store}'; delete from public.stores where id='${store}'; delete from public.outbox_events where aggregate_id='${store}'; commit;`);
  for (const user of users) await admin.auth.admin.deleteUser(user.id);
  const resolved = realpathSync(tempRoot), parent = realpathSync(dirname(root));
  assert(resolved.startsWith(parent + sep) && relative(parent, resolved).startsWith('qr-p01-bench-'), 'Refuse cleanup outside verified temporary workspace');
  for (const directory of apps) {
    const junction = join(directory, 'node_modules');
    // Remove the junction itself before recursive cleanup; never traverse shared dependencies.
    rmSync(junction, { recursive: true, force: true });
  }
  rmSync(resolved, { recursive: true, force: true });
  result.completedAt = new Date().toISOString(); result.cleanup = 'Exact disposable fixture IDs and verified temporary workspace removed'; save();
  console.log(JSON.stringify({ result: result.result, artifact: relative(root, output), failure: result.failure }));
}
