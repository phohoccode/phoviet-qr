/** Local PostgreSQL + real production Next/API + Chromium. Only payOS HTTP is
 * replaced by a signed local provider fixture; no external provider calls. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { PayOS } from '@payos/node';

const root = process.cwd();
const status = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
assert.equal(status.API_URL, 'http://127.0.0.1:15421');
const sql = input => execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();
const hash = value => createHash('sha256').update(value).digest('hex');
const store = randomUUID(), category = randomUUID(), item = randomUUID(), qr = randomUUID();
const token = randomBytes(32).toString('base64url'), browserHash = hash(token), grantProof = hash(`qr-guest-grant-v1:${token}`);
const checksumKey = randomBytes(32).toString('hex'), clientId = 'RENEWAL_TEST_ONLY_CLIENT', account = '12345678';
const sdk = new PayOS({ clientId, apiKey: 'TEST_ONLY_API', checksumKey, logLevel: 'off' });
let hostedOnly = false, providerCalls = 0;
const provider = createServer(async (request, response) => {
  try {
    assert.equal(request.method, 'POST');
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const command = JSON.parse(Buffer.concat(chunks).toString()); providerCalls++;
    assert.equal(command.signature, await sdk.crypto.createSignatureOfPaymentRequest(command, checksumKey));
    await new Promise(done => setTimeout(done, 800)); // Exercise delayed provisioning.
    const link = randomBytes(16).toString('hex');
    const data = { bin: '970422', accountName: 'TEST ONLY', accountNumber: account, amount: command.amount,
      description: command.description, orderCode: command.orderCode, currency: 'VND', paymentLinkId: link,
      status: 'PENDING', checkoutUrl: `https://pay.payos.vn/web/${link}`, qrCode: hostedOnly ? null : `TEST_ONLY_RENEWED_QR_${command.orderCode}` };
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ code: '00', desc: 'success', data, signature: await sdk.crypto.createSignatureFromObj(data, checksumKey) }));
  } catch { response.writeHead(500); response.end(); }
});
await new Promise(done => provider.listen(0, '127.0.0.1', done));
const reserve = createServer(); await new Promise(done => reserve.listen(0, '127.0.0.1', done));
const port = reserve.address().port; await new Promise(done => reserve.close(done));
mkdirSync(join(root, 'tmp'), { recursive: true });
const appDir = mkdtempSync(join(root, 'tmp', 'payment-renewal-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(appDir, 'test-key.pem'), '-out', join(appDir, 'test-cert.pem'), '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore', windowsHide: true });
const proxy = createHttpsServer({ key: readFileSync(join(appDir, 'test-key.pem')), cert: readFileSync(join(appDir, 'test-cert.pem')) }, (request, response) => {
  const upstream = httpRequest({ hostname: '127.0.0.1', port, path: request.url, method: request.method, headers: { ...request.headers, 'x-forwarded-proto': 'https' } }, result => {
    response.writeHead(result.statusCode, result.headers); result.pipe(response);
  });
  upstream.on('error', () => { response.writeHead(502); response.end(); }); request.pipe(upstream);
});
await new Promise(done => proxy.listen(0, '127.0.0.1', done));
const base = `https://127.0.0.1:${proxy.address().port}`;
const env = { ...process.env, NODE_ENV: 'production', OWNER_BOOTSTRAP_ENABLED: 'false', OWNER_TAKEAWAY_QUICK_PIN_ENABLED: 'false', OWNER_TAKEAWAY_QUICK_PIN: '',
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY, APP_ORIGIN: base, APP_BASE_URL: base,
  TABLE_SESSION_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), TABLE_SESSION_ACTIVE_KEY_ID: 'v1',
  TABLE_PIN_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), TABLE_PIN_ACTIVE_HMAC_KEY_ID: 'v1',
  PICKUP_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), PICKUP_ACTIVE_ENCRYPTION_KEY_ID: 'v1',
  PICKUP_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString('base64') }), PICKUP_ACTIVE_HMAC_KEY_ID: 'v1',
  PAYOS_STORE_ID: store, PAYOS_CLIENT_ID: clientId, PAYOS_API_KEY: 'TEST_ONLY_API', PAYOS_CHECKSUM_KEY: checksumKey,
  PAYOS_ACCOUNT_NUMBER: account, PAYOS_BASE_URL: `http://127.0.0.1:${provider.address().port}`, PAYMENT_RETURN_ORIGIN: 'https://test.invalid',
  SECURITY_CSP_ENFORCE: 'false', TRUST_PROXY_IP: 'false' };
const wait = async condition => { for (let n = 0; n < 120; n++) { if (await condition()) return; await new Promise(done => setTimeout(done, 500)); } throw Error('Timed out'); };
const evidence = { environment: 'LOCAL_ONLY production build/API/PostgreSQL/Chromium; signed local payOS HTTP fixture', cases: {} };
const record = name => { evidence.cases[name] = 'PASS'; console.log('PASS ' + name); };
let server, browser, phase = 'build', logs = '';
try {
  for (const path of ['src', 'public', 'docs/contracts', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs']) cpSync(join(root, path), join(appDir, path), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(appDir, 'node_modules'), 'junction');
  await new Promise((done, reject) => {
    const child = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build'], { cwd: appDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', data => logs += data); child.stderr.on('data', data => logs += data);
    child.on('error', reject); child.on('exit', code => code === 0 ? done() : reject(Error('Build failed')));
  });
  record('production_build');
  phase = 'seed';
  sql(`insert into public.stores(id,name) values('${store}','RENEWAL BROWSER TEST');
    insert into public.menu_categories(id,store_id,name) values('${category}','${store}','Menu');
    insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','TEST ONLY coffee',29000);
    insert into public.qr_codes(store_id,type,public_code) values('${store}','takeaway','${qr}');
    insert into public.guest_browser_contexts(token_hash) values('${browserHash}');`);
  const makeExpired = () => {
    const input = { command: { qrCode: qr, clientRequestId: randomUUID(), menuRevision: sql(`select menu_revision from public.stores where id='${store}'`),
      items: [{ menuItemId: item, variantId: null, quantity: 1, optionIds: [], note: null }], note: null },
      browserHash, grantProof, channelHash: hash(clientId), accountNumber: account, configuredStoreId: store };
    const created = JSON.parse(sql(`select public.p4_checkout('${JSON.stringify(input)}'::jsonb)`)).data;
    assert(created);
    sql(`begin;set local session_replication_role=replica;update public.payment_intents set expires_at=clock_timestamp()-interval '1 second' where order_id='${created.id}';commit;`);
    return created;
  };
  phase = 'server';
  server = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname=127.0.0.1', `--port=${port}`], { cwd: appDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', data => logs += data); server.stderr.on('data', data => logs += data);
  server.on('exit', code => { logs += `\nSERVER_EXIT:${code}\n`; });
  await wait(async () => { try { return (await fetch(`http://127.0.0.1:${port}/login`)).ok; } catch { return false; } });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
  await context.addCookies([{ name: '__Host-qr_guest', value: token, url: base, httpOnly: true, secure: true, sameSite: 'Lax' }]);
  const page = await context.newPage();
  phase = 'expired click';
  for (const onlyHosted of [false, true]) {
    hostedOnly = onlyHosted;
    const original = makeExpired();
    // Cover both local countdown expiry (DB pending) and worker-confirmed expiry.
    if (onlyHosted) sql(`select public.p4_payment_execute('expire','{"intentId":"${original.payment.intentId}"}')`);
    await page.goto(`${base}/order/${original.id}?qrCode=${qr}`);
    await page.getByRole('button', { name: 'Làm mới mã thanh toán', exact: true }).last().waitFor();
    assert.equal(await page.getByAltText('Mã VietQR thanh toán').count(), 0);
    const callsBefore = providerCalls;
    const renewedResponse = page.waitForResponse(response => response.url().endsWith(`/payments/${original.payment.intentId}/renew`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Làm mới mã thanh toán', exact: true }).last().click();
    const response = await renewedResponse; assert.equal(response.status(), 200);
    const replacement = (await response.json()).data;
    assert.notEqual(replacement.id, original.id); assert.notEqual(replacement.payment.intentId, original.payment.intentId);
    await page.waitForURL(`**/order/${replacement.id}?qrCode=${qr}`);
    const image = page.getByAltText('Mã VietQR thanh toán'); await image.waitFor({ timeout: 20000 });
    assert((await image.getAttribute('src')).startsWith('data:image/svg+xml;utf8,'));
    assert.equal(await image.evaluate(img => img.complete && img.naturalWidth > 0), true);
    assert.equal(await page.getByText('QR đã hết hạn', { exact: true }).count(), 0);
    assert.equal(providerCalls - callsBefore, 1);
    await page.reload(); await image.waitFor();
    record(onlyHosted ? 'worker_expired_click_hosted_qr_reload' : 'local_expired_click_new_vietqr_delayed_reload');
  }
  phase = 'HTTP authorization';
  const target = makeExpired(), url = `http://127.0.0.1:${port}/api/public/payments/${target.payment.intentId}/renew`;
  assert.equal((await fetch(url, { method: 'POST', headers: { Origin: base } })).status, 401);
  assert.equal((await fetch(url, { method: 'POST', headers: { Origin: 'https://evil.invalid', Cookie: `__Host-qr_guest=${token}` } })).status, 403);
  assert.equal((await fetch(url + '?unexpected=true', { method: 'POST', headers: { Origin: base, Cookie: `__Host-qr_guest=${token}` } })).status, 400);
  record('renewal_http_auth_origin_query');
  evidence.result = 'PASS';
} catch (error) {
  process.exitCode = 1; evidence.failedPhase = phase;
  console.error(`FAIL renewal browser: ${phase}; ${error.message}`);
  // Only test fixtures exist in this isolated app; retain the build tail for diagnosis.
  console.error(logs.slice(-5000));
} finally {
  if (browser) await browser.close();
  await new Promise(done => proxy.close(done));
  if (server) { server.kill(); await new Promise(done => server.exitCode !== null ? done() : server.once('exit', done)); }
  await new Promise(done => provider.close(done));
  sql(`begin;set local session_replication_role=replica;
    delete from public.outbox_events where aggregate_id in(select id from public.orders where store_id='${store}');
    delete from public.order_events where store_id='${store}';delete from public.takeaway_payment_renewals where store_id='${store}';
    delete from public.payment_intents where store_id='${store}';delete from public.takeaway_requests where store_id='${store}';
    delete from public.order_items where store_id='${store}';delete from public.orders where store_id='${store}';
    delete from public.qr_codes where store_id='${store}';delete from public.menu_items where store_id='${store}';
    delete from public.menu_categories where store_id='${store}';delete from public.stores where id='${store}';
    delete from public.guest_browser_contexts where token_hash='${browserHash}';commit;`);
  evidence.providerCalls = providerCalls;
  evidence.finishedAt = new Date().toISOString();
  mkdirSync(join(root, 'docs/reports/evidence'), { recursive: true });
  writeFileSync(join(root, 'docs/reports/evidence/TAKEAWAY_PAYMENT_RENEWAL_BROWSER.json'), JSON.stringify(evidence, null, 2) + '\n');
  assert(resolve(appDir).startsWith(resolve(root, 'tmp') + '\\') || resolve(appDir).startsWith(resolve(root, 'tmp') + '/'));
  rmSync(appDir, { recursive: true, force: true });
}
