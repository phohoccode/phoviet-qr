// Read-only public HTTPS observations. No cookies, auth, deployment or DB access.
const origin = 'https://phoviet.work';
const paths = ['/', '/api/health', '/sw.js', '/site.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];
const results = await Promise.all(paths.map(async path => {
  try {
    const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
    const result = { path, status: response.status, contentType: response.headers.get('content-type'),
      cacheControl: response.headers.get('cache-control'), workerScope: response.headers.get('service-worker-allowed'),
      transport: 'HTTPS with default TLS validation', redirect: response.status >= 300 && response.status < 400 };
    if (path === '/site.webmanifest' && response.ok) {
      try { const manifest = await response.json(); result.manifest = {
        id: manifest.id ?? null, scope: manifest.scope ?? null, startUrl: manifest.start_url ?? null,
        display: manifest.display ?? null,
      }; } catch { result.manifest = 'not JSON'; }
    } else await response.body?.cancel();
    return result;
  } catch { return { path, result: 'NOT VERIFIED', reason: 'public HTTPS request failed; no raw error logged' }; }
}));
console.log(JSON.stringify({ mode: 'read-only public HTTPS only', origin, results,
  limits: 'Observed headers/assets only; no proof of deployed P01 revision, login, push provider, proxy configuration or device delivery.' }));
