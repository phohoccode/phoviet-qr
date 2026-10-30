import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const image = 'qr-ordering-pv:p01-local-smoke';
function docker(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, 'Local Docker smoke command failed');
  return result.stdout;
}
// Dedicated local tag; no existing container/service is restarted.
docker(['build', '--build-arg', 'NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:15421',
  '--build-arg', 'APP_BASE_URL=http://127.0.0.1:3000', '--tag', image, '.']);
const output = docker(['run', '--rm', '--network', 'none', '--read-only', '--entrypoint', 'node', image, '-e', `
const assert=require('node:assert/strict'),fs=require('node:fs');
for(const p of ['server.js','public/sw.js','public/site.webmanifest','public/icons/icon-192.png','public/icons/icon-512.png','scripts/push-dispatch-worker.mjs'])assert.ok(fs.existsSync(p));
assert.ok(!fs.existsSync('.env.production'));assert.ok(!fs.existsSync('.env.local'));
assert.equal(JSON.parse(fs.readFileSync('public/site.webmanifest')).scope,'/');
assert.ok(fs.readFileSync('scripts/push-dispatch-worker.mjs','utf8').includes('push.backlog_alert'));
assert.equal(process.getuid(),1001);console.log('standalone assets, current worker, nonroot user and no env files verified');
`]);
const compose = JSON.parse(docker(['compose', '-f', 'compose.production.yaml', '-f', 'compose.push.yaml',
  'config', '--no-env-resolution', '--no-interpolate', '--format', 'json']));
assert.ok(compose.services['push-worker']);
assert.ok(!compose.services['push-worker'].ports);
console.log(JSON.stringify({ result: 'TESTED', scope: 'local isolated Docker build and filesystem only',
  image, imageId: docker(['image', 'inspect', '--format', '{{.Id}}', image]).trim(), assertions: output.trim(),
  composeOverlayValidated: true, productionStarted: false, outboundProviderDelivery: false }));
