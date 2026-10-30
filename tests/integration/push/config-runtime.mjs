import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';

// Probe the running local dev server using Next's real development env precedence.
// Never output raw responses, cookies, credentials or SDK errors.
nextEnv.loadEnvConfig(process.cwd(), true);
const api = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(new URL(api).origin, 'http://127.0.0.1:15421', 'Disposable local Supabase required');
const origin = new URL(process.env.APP_ORIGIN || process.env.APP_BASE_URL);
assert.ok(['localhost', '127.0.0.1'].includes(origin.hostname) && origin.protocol === 'http:' && origin.port === '3000', 'Local dev origin required');
const startedAt = new Date().toISOString(), store = randomUUID(), checks = [];
const admin = createClient(api, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let userId, storeCreated = false, phase = 'setup', exitCode = 0;
function successful(result) { assert.equal(result.error, null, 'Local fixture operation failed'); return result.data; }
try {
  phase = 'guest config';
  assert.equal((await fetch(`${origin.origin}/api/owner/push/config`)).status, 401);
  checks.push('guest config denied');
  successful(await admin.from('stores').insert({ id: store, name: 'P01 disposable config runtime' })); storeCreated = true;
  const email = `p01-${randomUUID()}@example.invalid`, password = `${randomUUID()}aA!9`;
  userId = successful(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user.id;
  successful(await admin.from('owner_members').insert({ store_id: store, auth_user_id: userId }));
  const jar = new Map();
  const client = createServerClient(api, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: values => values.forEach(({ name, value }) => jar.set(name, value)) },
  });
  successful(await client.auth.signInWithPassword({ email, password }));
  phase = 'authenticated runtime config';
  const response = await fetch(`${origin.origin}/api/owner/push/config`, { headers: { cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; ') } });
  const text = await response.text(), body = JSON.parse(text);
  assert.equal(response.status, 200); assert.equal(body.data.enabled, true);
  assert.equal(body.data.publicKey, process.env.VAPID_PUBLIC_KEY);
  assert.equal(body.data.configurationIssue, null); assert.equal(body.data.configurationMessage, null);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  for (const name of ['VAPID_PRIVATE_KEY', 'WEB_PUSH_ENCRYPTION_KEYS', 'WEB_PUSH_DISPATCH_SECRET', 'SUPABASE_SERVICE_ROLE_KEY']) {
    const value = process.env[name]; if (value) assert.equal(text.includes(value), false, 'Private env value in response');
  }
  checks.push('running dev server enabled with corrected local VAPID contact URI', 'public key matches local env; no private env values in response', 'private no-store config response');
} catch {
  exitCode = 1; checks.push(`FAIL: ${phase}; raw response and errors suppressed`);
} finally {
  if (userId) successful(await admin.from('owner_members').delete().eq('store_id', store).eq('auth_user_id', userId));
  if (storeCreated) successful(await admin.from('stores').delete().eq('id', store));
  if (userId) successful(await admin.auth.admin.deleteUser(userId));
  const report = { startedAt, completedAt: new Date().toISOString(), exitCode, scope: 'running local dev API plus disposable local Auth/store fixture only', checks, fixtureCleanupCompleted: true, providerDeliveryVerified: false };
  const path = `docs/reports/evidence/WEB_PUSH_P01_config-runtime_${startedAt.replaceAll(/[:.]/g, '-')}.json`;
  mkdirSync('docs/reports/evidence', { recursive: true }); writeFileSync(path, JSON.stringify(report, null, 2), { flag: 'wx' });
  console.log(JSON.stringify({ ...report, evidence: path })); process.exitCode = exitCode;
}
