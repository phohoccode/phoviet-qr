import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
const [tag, ...args] = process.argv.slice(2);
if (!tag || !args.length) throw Error('Usage: node scripts/h01-run.mjs tag node-script [args]');
const startedAt = new Date().toISOString();
const run = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, env: process.env });
let output = (run.stdout ?? '') + (run.stderr ?? '');
// Keep real command output, with credentials scrubbed before persistence.
let localSecrets = [];
try {
  const status = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }));
  localSecrets = ['SERVICE_ROLE_KEY', 'ANON_KEY', 'PUBLISHABLE_KEY', 'SECRET_KEY', 'JWT_SECRET'].map(key => status[key]).filter(Boolean);
} catch { /* Non-DB checks can run without the local stack. */ }
for (const secret of localSecrets) output = output.replaceAll(secret, '[REDACTED]');
output = output.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]');
const artifact = { tag, command: [process.execPath, ...args], startedAt, completedAt: new Date().toISOString(), host: hostname(), fixtureScope: 'local-only; disposable test fixtures; no hosted/provider execution', exitCode: run.status, signal: run.signal, error: run.error?.message, output };
mkdirSync('docs/reports/evidence', { recursive: true });
const file = `docs/reports/evidence/HYBRID_TAKEAWAY_CASH_H01_${tag}_${startedAt.replaceAll(/[:.]/g, '-')}.json`;
writeFileSync(file, JSON.stringify(artifact, null, 2), { flag: 'wx' });
process.stdout.write(output.slice(-18000));
process.stdout.write(`\nEvidence: ${file}\n`);
process.exitCode = run.status ?? 1;
