import { describe, expect, it, vi } from 'vitest';
import { VoiceScheduler } from '@/features/voice/scheduler';
import { selectVoiceEvent } from '@/features/voice/selector';
import type { RealtimeHint } from '@/features/realtime/types';
import type { VoiceEvent } from '@/features/voice/types';

const hint = (type: RealtimeHint['type'], id = '10000000-0000-4000-8000-000000000001'): RealtimeHint => ({ eventId: id, type, aggregateId: id, aggregateType: type.startsWith('table_session.') ? 'table_session' : type === 'payment.updated' ? 'payment_intent' : 'order', version: 2, occurredAt: new Date().toISOString() });
const event = (n: number, priority: VoiceEvent['priority'] = 'normal'): VoiceEvent => ({ eventId: `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`, semanticKey: `s-${n}`, audience: 'owner', principalId: 'owner-1', storeId: 'store-1', aggregateType: 'order', aggregateId: `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`, transition: 'order_accepted', version: n, priority, kind: 'order_accepted', text: `Có đơn ${n}`, occurredAt: new Date().toISOString(), createdAt: 0 });

describe('voice selector', () => {
  it('requires authorized, settled takeaway payment', () => {
    const base = { principalId: 'guest-1', audience: 'guest_takeaway' as const, order: { id: hint('order.accepted').aggregateId, channel: 'takeaway' as const, status: 'accepted', version: 2, ticketNo: '123', paymentIntentStatus: 'pending', paymentStatus: 'paid', reconciliationRequired: false, paymentReviewRequired: false } };
    expect(selectVoiceEvent(hint('order.accepted'), base)).toBeNull();
    expect(selectVoiceEvent(hint('order.accepted'), { ...base, order: { ...base.order, paymentIntentStatus: 'succeeded' } })?.kind).toBe('takeaway_paid');
  });
  it('rejects stale or unsafe snapshots', () => {
    const h = hint('order.accepted');
    expect(selectVoiceEvent(h, { principalId: 'o', audience: 'owner', storeId: 's', order: { id: h.aggregateId, ownerStoreId: 'x', channel: 'dine_in', status: 'accepted', version: 2, ticketNo: '123', tableLabel: '123456' } })).toBeNull();
  });
  it('uses generic table label for secret-shaped or injected labels', () => {
    const h = hint('order.accepted');
    const result = selectVoiceEvent(h, { principalId: 'o', audience: 'owner', storeId: 's', order: { id: h.aggregateId, ownerStoreId: 's', channel: 'dine_in', status: 'accepted', version: 2, ticketNo: 123456, tableLabel: 'PIN 123456 <script>' } });
    expect(result?.text).toContain('không xác định');
    expect(result?.text).not.toMatch(/123456|script|PIN/);
  });
  it('rejects foreign, stale and review-held ready hints', () => {
    const h = hint('order.ready');
    const snapshot = { principalId: 'g', audience: 'guest_takeaway' as const, order: { id: h.aggregateId, channel: 'takeaway' as const, status: 'ready', version: 2, ticketNo: 1, paymentIntentStatus: 'succeeded', paymentStatus: 'paid', reconciliationRequired: false, paymentReviewRequired: false } };
    expect(selectVoiceEvent(h, snapshot)?.kind).toBe('order_ready');
    expect(selectVoiceEvent(h, { ...snapshot, order: { ...snapshot.order, version: 1 } })).toBeNull();
    expect(selectVoiceEvent(h, { ...snapshot, order: { ...snapshot.order, id: 'foreign' } })).toBeNull();
    expect(selectVoiceEvent(h, { ...snapshot, order: { ...snapshot.order, paymentReviewRequired: true } })).toBeNull();
  });
  it('deduplicates immutable receipt identity independently of session hint version', () => {
    const h = hint('table_session.receipt_ready');
    const snapshot = { principalId: 'g', audience: 'guest_dinein' as const, tableSession: { id: h.aggregateId, status: 'closed' as const, version: 9, receipt: { id: 'receipt-1', version: 1, kind: 'paid_receipt' as const, settledAt: new Date().toISOString() } } };
    expect(selectVoiceEvent(h, snapshot)?.semanticKey).toBe(selectVoiceEvent({ ...h, version: 3 }, snapshot)?.semanticKey);
  });
  it('never invents speech from invalidation-only topics', () => {
    for (const type of ['order.created', 'order.preparing', 'order.completed', 'payment.updated', 'pickup.issued', 'table_session.closed', 'store.updated'] as const) expect(selectVoiceEvent(hint(type), { principalId: 'o', audience: 'owner', storeId: 's' })).toBeNull();
  });
});

describe('VoiceScheduler', () => {
  it('batches owner accepted orders within three seconds', async () => {
    vi.useFakeTimers(); let now = 0; const spoken: string[] = [];
    const scheduler = new VoiceScheduler({ now: () => now, speech: { speak: async text => { spoken.push(text); } } });
    scheduler.enqueue(event(1)); now = 1000; scheduler.enqueue(event(2));
    expect(scheduler.pending).toHaveLength(1); expect(scheduler.metrics.batched).toBe(1);
    now = 3000; vi.advanceTimersByTime(3000); await scheduler.flush();
    expect(spoken).toEqual(['Có 2 đơn mới trong hàng đợi.']); vi.useRealTimers();
  });
  it('keeps pending queue bounded and prioritizes critical before normal', async () => {
    let release!: () => void; const gate = new Promise<void>(r => { release = r; }); const spoken: string[] = [];
    const scheduler = new VoiceScheduler({ speech: { speak: async text => { spoken.push(text); await gate; } } });
    scheduler.enqueue(event(1, 'high')); for (let i = 2; i < 12; i++) scheduler.enqueue(event(i)); scheduler.enqueue(event(20, 'critical'));
    expect(scheduler.pending.length).toBeLessThanOrEqual(5); release(); await scheduler.flush(); expect(spoken[0]).toBe('Có đơn 1');
  });
  it('deduplicates event and semantic identities', () => {
    const scheduler = new VoiceScheduler({ speech: { speak: async () => {} } }); const e = event(1);
    expect(scheduler.enqueue(e)).toBe(true); expect(scheduler.enqueue({ ...e, eventId: '10000000-0000-4000-8000-000000000099' })).toBe(false);
  });
  it.each([1, 10, 50, 100])('V-02/V-06 unit benchmark %i simultaneous accepted orders', async count => {
    vi.useFakeTimers();
    try {
      let now = 0; const spoken: string[] = [];
      const scheduler = new VoiceScheduler({ now: () => now, speech: { speak: async text => { spoken.push(text); } } });
      const started = process.hrtime.bigint();
      for (let n = 1; n <= count; n++) scheduler.enqueue(event(n));
      const enqueueMs = Number(process.hrtime.bigint() - started) / 1e6;
      expect(scheduler.pending).toHaveLength(1);
      expect(spoken).toHaveLength(0);
      now = 3000;
      await vi.advanceTimersByTimeAsync(3000);
      expect(spoken).toEqual([count === 1 ? 'Có đơn 1' : `Có ${count} đơn mới trong hàng đợi.`]);
      expect(scheduler.metrics.spoken).toBe(1);
      expect(scheduler.metrics.batched).toBe(count - 1);
      console.info('VOICE_UNIT_BENCHMARK', JSON.stringify({ count, enqueueMs, pendingPeak: 1, metrics: scheduler.metrics, scope: 'unit fixture only; no database/UI/audio benchmark' }));
      scheduler.dispose();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it('drops stale pending normal speech after 15 seconds and leaves no timer', async () => {
    vi.useFakeTimers();
    try {
      let now = 0;
      const speak = vi.fn(async () => {});
      const scheduler = new VoiceScheduler({ now: () => now, speech: { speak } });
      scheduler.enqueue(event(1)); now = 16000;
      await scheduler.flush();
      expect(speak).not.toHaveBeenCalled();
      expect(scheduler.metrics.dropped).toBe(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it('does not interrupt current speech for a critical warning', async () => {
    vi.useFakeTimers();
    try {
      let now = 0; let finish!: () => void;
      const spoken: string[] = [];
      const cancel = vi.fn();
      const scheduler = new VoiceScheduler({ now: () => now, speech: { cancel, speak: text => { spoken.push(text); return spoken.length === 1 ? new Promise<void>(r => { finish = r; }) : Promise.resolve(); } } });
      scheduler.enqueue(event(1)); now = 3000; await vi.advanceTimersByTimeAsync(3000);
      scheduler.enqueue({ ...event(2, 'critical'), kind: 'payment_exception' });
      expect(spoken).toEqual(['Có đơn 1']); expect(cancel).not.toHaveBeenCalled();
      finish(); await vi.advanceTimersByTimeAsync(0);
      expect(spoken).toEqual(['Có đơn 1', 'Có đơn 2']);
      scheduler.dispose();
    } finally { vi.useRealTimers(); }
  });
});
