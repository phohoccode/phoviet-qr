import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';

// Disposable HTTP peer only: never forwards credentials or reaches the app/DB.
const secret = randomBytes(32).toString('base64url');
let oldestPendingSeconds = 0, dead = 0, authorized = 0, logs = '';
const peer = createServer((request, response) => {
  assert.equal(request.headers.authorization, `Bearer ${secret}`);
  authorized++;
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify({ data: request.url === '/api/internal/push/health'
    ? { oldestPendingSeconds, dead } : { claimed: 0 }, error: null }));
});
await new Promise(resolve => peer.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${peer.address().port}`;
const child = spawn(process.execPath, ['scripts/push-dispatch-worker.mjs'], {
  env: { ...process.env, WEB_PUSH_WORKER_ORIGIN: origin, WEB_PUSH_DISPATCH_SECRET: secret },
  windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'],
});
child.stderr.on('data', data => { logs += data; });
async function waitFor(check) {
  const until = Date.now() + 15000;
  while (Date.now() < until) {
    try { if (await check()) return; } catch { /* Wait for listener/cycle. */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error('Worker smoke observation timed out');
}
const health = async () => (await fetch('http://127.0.0.1:3001')).status;
try {
  await waitFor(async () => (await health()) === 200);
  oldestPendingSeconds = 600;
  await waitFor(async () => (await health()) === 503 && logs.includes('push.backlog_alert'));
  oldestPendingSeconds = 0; dead = 1;
  await waitFor(async () => (await health()) === 200 && logs.includes('push.dead_letters_detected'));
  assert.ok(authorized >= 6);
  assert.ok(!logs.includes(secret));
  console.log(JSON.stringify({ result: 'TESTED', scope: 'local mock HTTP only',
    assertions: ['Bearer-only internal calls', 'healthy cycle', 'backlog causes unhealthy and fixed alert',
      'recovery restores healthy', 'dead-letter alert', 'no secret in worker logs'] }));
} finally {
  child.kill();
  await new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit', resolve));
  peer.closeAllConnections();
  await new Promise(resolve => peer.close(resolve));
}
