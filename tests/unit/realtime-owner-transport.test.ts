import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const host = vi.hoisted(() => ({
  authorize: vi.fn(), clients: [] as { disconnect: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn>; status?: (s: string) => void; message?: (e: { payload: unknown }) => void }[],
}));
vi.mock('@/lib/env/client', () => ({ getClientEnv: () => ({ NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:15421', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'TEST_ONLY' }) }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => {
  const item: typeof host.clients[number] = { disconnect: vi.fn(), remove: vi.fn(async () => {}) };
  const channel = { on: vi.fn((_type, _filter, cb) => { item.message = cb; return channel; }), subscribe: vi.fn(cb => { item.status = cb; }) };
  host.clients.push(item);
  return { realtime: { setAuth: vi.fn(async () => {}), disconnect: item.disconnect }, channel: vi.fn((_topic, config) => {
    expect(config.config.private).toBe(true); return channel;
  }), removeChannel: item.remove };
}) }));
import { ownerHintTransport } from '@/features/realtime/owner-transport';
const auth = () => ({ enabled: true, topic: 'owner:10000000-0000-4000-8000-000000000001', storeId: '10000000-0000-4000-8000-000000000001', principalId: 'OWNER_A', accessToken: 'IN_MEMORY_TEST_ONLY', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
const cleanup: (() => void)[] = [];
const subscribe = (onState = vi.fn()) => { const off = ownerHintTransport.subscribe(vi.fn(), onState); cleanup.push(off); return { off, onState }; };
const flush = async () => { await vi.advanceTimersByTimeAsync(0); };
beforeEach(() => {
  vi.useFakeTimers(); host.clients = []; host.authorize.mockReset();
  host.authorize.mockImplementation(async () => new Response(JSON.stringify({ data: auth() }), { status: 200 }));
  vi.stubGlobal('fetch', host.authorize);
});
afterEach(() => { cleanup.splice(0).forEach(fn => fn()); vi.useRealTimers(); vi.unstubAllGlobals(); });

it('shares one private channel per tab and removes it only after the last scope', async () => {
  const a = subscribe(), b = subscribe(); await flush();
  expect(host.authorize).toHaveBeenCalledTimes(1); expect(host.clients).toHaveLength(1);
  host.clients[0].status?.('SUBSCRIBED'); expect(a.onState).toHaveBeenLastCalledWith('live'); expect(b.onState).toHaveBeenLastCalledWith('live');
  a.off(); await flush(); expect(host.clients[0].remove).not.toHaveBeenCalled();
  b.off(); await flush(); expect(host.clients[0].remove).toHaveBeenCalledTimes(1); expect(host.clients[0].disconnect).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});
it('unmount aborts authorization and late token cannot create a channel', async () => {
  let resolve!: (response: Response) => void;
  host.authorize.mockImplementation(() => new Promise<Response>(done => { resolve = done; }));
  const scope = subscribe(); await flush(); scope.off();
  expect(host.authorize.mock.calls[0][1].signal.aborted).toBe(true);
  resolve(new Response(JSON.stringify({ data: auth() }))); await flush(); expect(host.clients).toHaveLength(0);
});
it('revalidates an open socket and membership denial removes it without auth loops', async () => {
  const scope = subscribe(); await flush(); const first = host.clients[0]; first.status?.('SUBSCRIBED');
  host.authorize.mockResolvedValue(new Response('{}', { status: 403 }));
  await vi.advanceTimersByTimeAsync(60000);
  expect(first.remove).toHaveBeenCalled(); expect(scope.onState).toHaveBeenLastCalledWith('unauthorized');
  first.status?.('SUBSCRIBED'); expect(scope.onState).toHaveBeenLastCalledWith('unauthorized');
  await vi.advanceTimersByTimeAsync(120000); expect(host.authorize).toHaveBeenCalledTimes(2);
});
it('authorization 429 respects Retry-After before trying a new private connection', async () => {
  host.authorize.mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'Retry-After': '45' } }));
  subscribe(); await flush(); await vi.advanceTimersByTimeAsync(44999); expect(host.authorize).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1); expect(host.authorize).toHaveBeenCalledTimes(2); expect(host.clients).toHaveLength(1);
});
it('principal switch during refresh requires a fresh authorized page scope', async () => {
  const scope = subscribe(); await flush(); host.clients[0].status?.('SUBSCRIBED');
  host.authorize.mockImplementation(async () => new Response(JSON.stringify({ data: { ...auth(), principalId: 'OWNER_B' } })));
  await vi.advanceTimersByTimeAsync(60000); expect(scope.onState).toHaveBeenLastCalledWith('unauthorized'); expect(host.clients).toHaveLength(1);
});
