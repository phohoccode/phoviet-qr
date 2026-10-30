import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : e.isFile() ? [`${dir}/${e.name}`] : []);
}
const docs = [...files('docs/handoffs'), ...files('docs/reports')].filter(p => /\/WEB_PUSH_P01_[^/]+\.(md|json)$/.test(p));
const secrets = new Set();
for (const envPath of ['.env.local', '.env.production']) {
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (!match || match[1].startsWith('NEXT_PUBLIC_') || match[1] === 'VAPID_PUBLIC_KEY' ||
      !/KEY|SECRET|PASSWORD/.test(match[1])) continue;
    const value = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    if (value.length >= 16) secrets.add(value);
    try { for (const nested of Object.values(JSON.parse(value))) if (typeof nested === 'string' && nested.length >= 16) secrets.add(nested); } catch { /* Scalar value. */ }
  }
}
const clientBuildAvailable = existsSync('.next/static');
const clientFiles = clientBuildAvailable ? files('.next/static') : [];
const targets = [...docs, ...clientFiles];
const findings = [], brokenLinks = [], evidenceParseErrors = [];
for (const path of targets) {
  const text = readFileSync(path, 'utf8');
  if ([...secrets].some(secret => text.includes(secret))) findings.push({ path, risk: 'local private env value match' });
  if (docs.includes(path) && (/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(text) ||
      /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|\bsb_secret_[A-Za-z0-9_-]+/.test(text))) findings.push({ path, risk: 'credential pattern' });
  if (path.endsWith('.json') && docs.includes(path)) {
    try { JSON.parse(text); } catch { evidenceParseErrors.push(path); }
  }
  if (path.endsWith('.md') && docs.includes(path)) {
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const href = match[1].split('#')[0];
      if (!href || /^(?:https?:|app:|mailto:|file:)/.test(href)) continue;
      if (!existsSync(resolve(dirname(path), href))) brokenLinks.push({ path, href });
    }
  }
}
console.log(JSON.stringify({ scope: clientBuildAvailable ? 'P01 docs/evidence and local Next static chunks' : 'P01 docs/evidence only; local Next static build unavailable', filesScanned: targets.length,
  docsScanned: docs.length, clientBuildAvailable, clientFilesScanned: clientFiles.length, findings, brokenLinks, evidenceParseErrors,
  limits: 'Exact private env values >=16 chars and credential patterns only; not a proof against all secrets/PII. Six-digit PIN substring scanning is excluded to avoid false positives. No secret values are output.' }));
assert.equal(findings.length, 0, 'Secret findings require private review');
assert.equal(brokenLinks.length, 0, 'Broken report links');
assert.equal(evidenceParseErrors.length, 0, 'Invalid evidence JSON');
assert.ok(docs.length > 0, 'P01 reports/evidence must exist');
