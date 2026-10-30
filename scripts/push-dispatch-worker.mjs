// Durable service runner: no business state in memory; DB leases own every job.
import { createServer } from 'node:http';

const origin = new URL(process.env.WEB_PUSH_WORKER_ORIGIN || 'http://app:3000');
if (origin.origin !== origin.href.replace(/\/$/, '') || !['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password) throw Error('Invalid worker origin');
const secret = process.env.WEB_PUSH_DISPATCH_SECRET ?? '';
if (secret.length < 32) throw Error('Dispatcher secret required');
const backlogAlertSeconds = 300;
let lastOk = 0, stopping = false, backlogAlert = false, lastDead = 0;
const shutdown = new AbortController();
let wake;
const server = createServer((_req, res) => {
  const healthy = !!lastOk && Date.now() - lastOk < 120000 && !backlogAlert;
  res.writeHead(healthy ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ healthy }));
});
server.listen(3001, '127.0.0.1');
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => {
  stopping = true; shutdown.abort(); wake?.(); server.close();
});
while (!stopping) {
  const started = Date.now();
  try {
    const response = await fetch(new URL('/api/internal/push/dispatch', origin), { method: 'POST',
      headers: { authorization: `Bearer ${secret}` }, redirect: 'error', signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(55000)]) });
    // Log only a fixed event/status. Never serialize request, response body or error.
    if (!response.ok) throw Error('Dispatch failed');
    await response.body?.cancel();
    const health = await fetch(new URL('/api/internal/push/health', origin), {
      headers: { authorization: `Bearer ${secret}` }, redirect: 'error', signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(5000)]),
    });
    if (!health.ok) throw Error('Health failed');
    const { data } = await health.json();
    if (!Number.isFinite(data?.oldestPendingSeconds) || !Number.isFinite(data?.dead)) throw Error('Health invalid');
    const alert = data.oldestPendingSeconds > backlogAlertSeconds;
    if (alert && !backlogAlert) process.stderr.write('{"event":"push.backlog_alert"}\n');
    if (data.dead > lastDead) process.stderr.write('{"event":"push.dead_letters_detected"}\n');
    backlogAlert = alert; lastDead = data.dead; lastOk = Date.now();
  } catch { if (!stopping) process.stderr.write('{"event":"push.dispatch_cycle_failed"}\n'); }
  if (!stopping) await new Promise(resolve => {
    const finish = () => { clearTimeout(timer); wake = undefined; resolve(); };
    const timer = setTimeout(finish, Math.max(250, 5000 - (Date.now() - started)));
    wake = finish; timer.unref();
  });
}
