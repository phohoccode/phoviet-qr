/** Reproducible local QA command ledger. Persists summaries, never raw output. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const status = JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/supabase/dist/supabase.js'), 'status', '-o', 'json'], {
  cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
}));
assert.equal(status.API_URL, 'http://127.0.0.1:15421', 'Only verified local Supabase supported');
const next = ['node_modules/next/dist/bin/next'];
const vitest = ['node_modules/vitest/vitest.mjs', 'run', '--config'];
const suites = [
  { id: 'typecheck', command: 'npm run typecheck', steps: [[...next, 'typegen'], ['node_modules/typescript/bin/tsc', '--noEmit']] },
  { id: 'lint', command: 'npm run lint', steps: [['node_modules/eslint/bin/eslint.js', '.', '--max-warnings=0']] },
  { id: 'build', command: 'npm run build', steps: [[...next, 'build']] },
  ...['unit', 'ui', 'auth', 'db', 'integration'].map(id => ({ id, command: `npx vitest run --config tests/${id}/vitest.config.mts`, steps: [[...vitest, `tests/${id}/vitest.config.mts`]] })),
  { id: 'http', command: 'npm run test:http', steps: [['tests/db/http-smoke.mjs']] },
  { id: 'cross-mode', command: 'node tests/integration/exclusive-session/i02-runtime.mjs', steps: [['tests/integration/exclusive-session/i02-runtime.mjs']] },
  { id: 'realtime-browser', command: 'npm run test:realtime:browser', steps: [['tests/integration/realtime/browser-acceptance.mjs']], artifact: 'REALTIME_QA01_BROWSER.json' },
  { id: 'quick-pin-browser', command: 'node tests/integration/payments/quick-pin-browser.mjs', steps: [['tests/integration/payments/quick-pin-browser.mjs']], artifact: 'OWNER_TAKEAWAY_QUICK_PIN_FIX01_BROWSER.json' },
  { id: 'renewal-browser', command: 'node tests/integration/payments/renewal-browser.mjs', steps: [['tests/integration/payments/renewal-browser.mjs']], artifact: 'TAKEAWAY_PAYMENT_RENEWAL_BROWSER.json' },
];
const selected = new Set(process.argv.slice(2));
const output = join(root, 'docs/reports/evidence/API_PERFORMANCE_P01_QA.json');
mkdirSync(join(root, 'docs/reports/evidence'), { recursive: true });
const evidence = {
  startedAt: new Date().toISOString(), result: 'RUNNING', node: process.version,
  head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  scope: 'Current worktree. Local Docker Supabase only; existing suite fixtures, no production traffic. Signed local payment provider fixtures prove contracts only, not external payOS latency.',
  commands: [],
};
const save = () => writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
save();
for (const suite of suites.filter(suite => !selected.size || selected.has(suite.id))) {
  const result = { id: suite.id, command: suite.command, startedAt: new Date().toISOString(), status: 'RUNNING', steps: [] };
  evidence.commands.push(result); save();
  console.log(JSON.stringify({ id: suite.id, status: 'RUNNING' }));
  for (const args of suite.steps) {
    const at = performance.now();
    let captured = '';
    const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const collect = chunk => { captured = (captured + chunk.toString()).slice(-200000); };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    const exitCode = await new Promise((done, reject) => { child.once('error', reject); child.once('exit', done); });
    const clean = captured.replace(/\u001b\[[0-9;]*m/g, '');
    const counts = [...clean.matchAll(/(?:Test Files|Tests)\s+(\d+) passed[^\n]*/g)].map(match => match[0].trim());
    // Only small explicit status lines; arbitrary bodies, error values and SQL never persist.
    const cases = clean.split(/\r?\n/).filter(line => /^(?:PASS |FAIL [A-Za-z]|PASS: |FAIL: )/.test(line)).map(line => line
      .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '{id}')
      .replace(/\b\d{6}\b/g, '[number]').slice(0, 220));
    result.steps.push({ exitCode, durationMs: Math.round(performance.now() - at), counts, cases });
    if (exitCode !== 0) { result.status = 'FAIL'; break; }
  }
  if (result.status !== 'FAIL') result.status = 'PASS';
  if (suite.artifact) {
    try {
      const bytes = readFileSync(join(root, 'docs/reports/evidence', suite.artifact));
      const artifact = JSON.parse(bytes.toString().replace(/^\uFEFF/, ''));
      result.artifact = { file: suite.artifact, sha256: createHash('sha256').update(bytes).digest('hex'), result: artifact.result, cases: artifact.cases };
      if (artifact.result !== 'PASS') result.status = 'FAIL';
    } catch { result.status = 'FAIL'; result.artifact = { file: suite.artifact, error: 'Missing or invalid evidence' }; }
  }
  result.completedAt = new Date().toISOString(); save();
  console.log(JSON.stringify({ id: suite.id, status: result.status, counts: result.steps.flatMap(step => step.counts), cases: result.steps.flatMap(step => step.cases).length }));
}
evidence.result = evidence.commands.every(command => command.status === 'PASS') ? 'PASS' : 'FAIL';
evidence.completedAt = new Date().toISOString(); save();
console.log(JSON.stringify({ result: evidence.result, artifact: 'docs/reports/evidence/API_PERFORMANCE_P01_QA.json' }));
if (evidence.result !== 'PASS') process.exitCode = 1;
