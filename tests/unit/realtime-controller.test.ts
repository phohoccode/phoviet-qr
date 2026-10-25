import { afterEach, expect, it, vi } from 'vitest';
import { SnapshotController, type HintTransport, type TransportState } from '@/features/realtime/controller';
import { parseRealtimeHint, type RealtimeHint } from '@/features/realtime/types';

afterEach(() => vi.useRealTimers());
const hint = (n = 1, type: RealtimeHint['type'] = 'order.ready'): RealtimeHint => ({
  eventId: `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`, type,
  aggregateId: '20000000-0000-4000-8000-000000000001', aggregateType: 'order', version: n,
  occurredAt: new Date().toISOString(),
});
function transport() {
  let onHint: (h: RealtimeHint) => void = () => {};
  let onState: (s: TransportState) => void = () => {};
  const unsubscribe = vi.fn();
  const api: HintTransport = { subscribe(h, s) { onHint = h; onState = s; return unsubscribe; } };
  return { api, unsubscribe, emit: (h: RealtimeHint) => onHint(h), mode: (s: TransportState) => onState(s) };
}
async function tick(ms = 0) { await vi.advanceTimersByTimeAsync(ms); }

it('schema rejects secret fields, fake topics and wrong aggregate kinds', () => {
  expect(parseRealtimeHint(hint())).not.toBeNull();
  expect(parseRealtimeHint({ ...hint(), pickupCode: 'secret' })).toBeNull();
  expect(parseRealtimeHint({ ...hint(), type: 'payment.succeeded' })).toBeNull();
  expect(parseRealtimeHint({ ...hint(), aggregateType: 'payment_intent' })).toBeNull();
  expect(parseRealtimeHint({ ...hint(), version: Number.MAX_SAFE_INTEGER + 1 })).toBeNull();
});
it('starts authorized polling before subscribe, then baseline closes join gap', async () => {
  vi.useFakeTimers(); const ws = transport(); const fetchSnapshot = vi.fn(async () => 1); const onState = vi.fn();
  const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState, transport: ws.api });
  c.start(); await tick(); expect(fetchSnapshot).toHaveBeenCalledTimes(1);
  await tick(6000); expect(fetchSnapshot).toHaveBeenCalledTimes(2);
  ws.mode('live'); await tick(); expect(fetchSnapshot).toHaveBeenCalledTimes(3);
  await tick(6000); expect(fetchSnapshot).toHaveBeenCalledTimes(3);
  await tick(24000); expect(fetchSnapshot).toHaveBeenCalledTimes(4);
  expect(onState.mock.lastCall?.[0].mode).toBe('live'); c.stop();
});
it('100 hints coalesce, event and semantic duplicates do not refetch', async () => {
  vi.useFakeTimers(); const ws = transport(); const fetchSnapshot = vi.fn(async () => 1);
  const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState: vi.fn(), transport: ws.api });
  c.start(); await tick(); ws.mode('live'); await tick(); fetchSnapshot.mockClear();
  for (let i = 1; i <= 100; i++) ws.emit(hint(i));
  await tick(199); expect(fetchSnapshot).not.toHaveBeenCalled();
  await tick(1); expect(fetchSnapshot).toHaveBeenCalledTimes(1);
  ws.emit(hint(100)); ws.emit({ ...hint(100), eventId: hint(101).eventId });
  await tick(200); expect(fetchSnapshot).toHaveBeenCalledTimes(1); c.stop();
});
it('topic semantics preserve same-version distinct transitions', async () => {
  vi.useFakeTimers(); const ws = transport(); const fetchSnapshot = vi.fn(async () => 1);
  const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState: vi.fn(), transport: ws.api });
  c.start(); await tick(); ws.mode('live'); await tick(); fetchSnapshot.mockClear();
  ws.emit(hint(1, 'order.created')); await tick(200);
  ws.emit({ ...hint(1, 'order.accepted'), eventId: hint(2).eventId }); await tick(200);
  expect(fetchSnapshot).toHaveBeenCalledTimes(1);
  ws.emit({ ...hint(1, 'order.ready'), eventId: hint(3).eventId }); await tick(200);
  expect(fetchSnapshot).toHaveBeenCalledTimes(2); c.stop();
});
it('inflight hint requests one trailing GET, never overlaps requests', async () => {
  vi.useFakeTimers(); const ws = transport(); let resolve!: (v: number) => void;
  const fetchSnapshot = vi.fn(() => new Promise<number>(r => { resolve = r; }));
  const applySnapshot = vi.fn(); const c = new SnapshotController({ fetchSnapshot, applySnapshot, onState: vi.fn(), transport: ws.api });
  c.start(); ws.mode('live'); ws.emit(hint()); await tick(200);
  expect(fetchSnapshot).toHaveBeenCalledTimes(1); resolve(1); await tick(200);
  expect(fetchSnapshot).toHaveBeenCalledTimes(2); c.stop(); resolve(2); await tick();
  expect(applySnapshot).toHaveBeenCalledTimes(1);
});
it('WS failure polls automatically; recovered join establishes fresh baseline', async () => {
  vi.useFakeTimers(); const ws = transport(); const fetchSnapshot = vi.fn(async () => 1);
  const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState: vi.fn(), transport: ws.api });
  c.start(); await tick(); ws.mode('live'); await tick(); fetchSnapshot.mockClear();
  ws.mode('reconnecting'); await tick(6000); expect(fetchSnapshot).toHaveBeenCalledTimes(1);
  ws.mode('live'); await tick(); expect(fetchSnapshot).toHaveBeenCalledTimes(2); c.stop();
});
it.each([401, 403, 410])('HTTP %i stops retries and unsubscribes', async status => {
  vi.useFakeTimers(); const ws = transport(); const fetchSnapshot = vi.fn(async () => { throw { status }; }); const onState = vi.fn();
  const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState, transport: ws.api });
  c.start(); await tick(); await tick(120000); await c.refresh();
  expect(fetchSnapshot).toHaveBeenCalledTimes(1); expect(ws.unsubscribe).toHaveBeenCalledTimes(1);
  expect(onState.mock.lastCall?.[0]).toMatchObject({ mode: 'unauthorized', retryAvailable: false }); c.stop();
});
it('offline suspends GET; online/focus recovery debounces to one GET', async () => {
  vi.useFakeTimers(); const fetchSnapshot = vi.fn(async () => 1); const onState = vi.fn();
  const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState });
  c.start(false); await tick(12000); expect(fetchSnapshot).not.toHaveBeenCalled();
  c.environment(true, true); c.environment(true, true); await tick(200);
  expect(fetchSnapshot).toHaveBeenCalledTimes(1); expect(onState.mock.lastCall?.[0].mode).toBe('fallback'); c.stop();
});
it('429 obeys Retry-After, preserves stale state and bounded recovery', async () => {
  vi.useFakeTimers(); const fetchSnapshot = vi.fn().mockRejectedValueOnce({ status: 429, retryAfterSeconds: 45 }).mockResolvedValue(2);
  const onState = vi.fn(); const c = new SnapshotController({ fetchSnapshot, applySnapshot: vi.fn(), onState });
  c.start(); await tick(); expect(onState.mock.lastCall?.[0].isStale).toBe(true);
  await tick(44999); expect(fetchSnapshot).toHaveBeenCalledTimes(1); await tick(1);
  expect(fetchSnapshot).toHaveBeenCalledTimes(2); expect(onState.mock.lastCall?.[0].isStale).toBe(false); c.stop();
});
it('StrictMode destroyed scope cannot apply late snapshots or leave timers', async () => {
  vi.useFakeTimers(); const ws = transport(); let resolve!: (v: number) => void;
  const applySnapshot = vi.fn(); const c = new SnapshotController({ fetchSnapshot: () => new Promise<number>(r => { resolve = r; }), applySnapshot, onState: vi.fn(), transport: ws.api });
  c.start(); c.stop(); resolve(1); await tick(120000);
  expect(applySnapshot).not.toHaveBeenCalled(); expect(ws.unsubscribe).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
});
it('transport denial aborts an already authorized inflight GET and discards its late response', async () => {
  vi.useFakeTimers(); const ws = transport(); let resolve!: (value: number) => void;
  const applySnapshot = vi.fn(), onState = vi.fn();
  const c = new SnapshotController({ fetchSnapshot: () => new Promise<number>(done => { resolve = done; }), applySnapshot, onState, transport: ws.api });
  c.start(); ws.mode('unauthorized'); resolve(1); await tick(120000);
  expect(applySnapshot).not.toHaveBeenCalled(); expect(onState.mock.lastCall?.[0].mode).toBe('unauthorized'); expect(vi.getTimerCount()).toBe(0); c.stop();
});
it('live is withheld until the snapshot begun after SUBSCRIBED has succeeded', async () => {
  vi.useFakeTimers(); const ws = transport(); const responses: ((value: number) => void)[] = [], onState = vi.fn();
  const c = new SnapshotController({ fetchSnapshot: () => new Promise<number>(done => responses.push(done)), applySnapshot: vi.fn(), onState, transport: ws.api });
  c.start(); ws.mode('live'); expect(onState.mock.lastCall?.[0].mode).toBe('connecting');
  responses[0](1); await tick(200); expect(onState.mock.lastCall?.[0].mode).toBe('reconnecting');
  responses[1](2); await tick(); expect(onState.mock.lastCall?.[0].mode).toBe('live'); c.stop();
});
