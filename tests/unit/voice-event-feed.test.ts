import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  rows: [] as Array<{ id: string; topic: string; aggregate_id: string; version: number; created_at: string }>,
  order: null as FixtureOrder | null,
  bill: null as FixtureBill | null,
  receipt: null as FixtureBill | null,
}));

type FixtureOrder = {
  id: string; type: 'takeaway'; status: string; version: number; ticketNo: number;
  paymentStatus: string; paymentReviewRequired: boolean;
  payment: { intentStatus: string; reconciliationRequired: boolean };
};
type FixtureBill = {
  table: { id: string; label: string };
  session: { id: string; status: 'closed'; paymentStatus: 'paid'; version: number };
  kind: 'paid_receipt'; receiptId: string; receiptVersion: number; settledAt: string;
};
vi.mock('@/lib/env/server', () => ({ getServerEnv: () => ({ SUPABASE_SERVICE_ROLE_KEY: 'unit-only-service-key' }) }));
vi.mock('@/server/payments/database', () => ({ paymentDatabase: () => ({ from: () => ({ select: () => ({ eq: () => ({ in: () => ({ gte: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: state.rows, error: null, count: state.rows.length }) }) }) }) }) }) }) }) }) }));
vi.mock('@/server/payments/service', () => ({ getTakeawayOrder: vi.fn(async () => state.order) }));
vi.mock('@/server/orders/service', () => ({ getGuestOrder: vi.fn(async () => { throw new Error('fallback should not run'); }) }));
vi.mock('@/server/table-sessions/billing', () => ({ getGuestSessionBill: vi.fn(async () => state.bill), getGuestSessionReceipt: vi.fn(async () => state.receipt) }));
import { getGuestVoiceEvents } from '@/server/voice/event-feed';
import { getTakeawayOrder } from '@/server/payments/service';
import { getGuestSessionBill, getGuestSessionReceipt } from '@/server/table-sessions/billing';

const orderId = '10000000-0000-4000-8000-000000000001';
const sessionId = '10000000-0000-4000-8000-000000000002';
const context = { token: 'a'.repeat(43), browserHash: 'b'.repeat(64), grantProof: 'c'.repeat(64), isNew: false };
const baseOrder = () => ({ id: orderId, type: 'takeaway', status: 'accepted', version: 3, ticketNo: 17, paymentStatus: 'paid',
  paymentReviewRequired: false, payment: { intentStatus: 'succeeded', reconciliationRequired: false } });
const baseBill = () => ({ table: { id: '10000000-0000-4000-8000-000000000003', label: 'Bàn 2' },
  session: { id: sessionId, status: 'closed', paymentStatus: 'paid', version: 4 }, kind: 'paid_receipt', receiptId: '10000000-0000-4000-8000-000000000004', receiptVersion: 4,
  settledAt: '2026-10-25T00:00:00.000Z' });
const row = (id: string, topic: string, aggregateId = orderId) => ({ id, topic, aggregate_id: aggregateId, version: 3, created_at: '2026-10-25T00:00:00.000Z' });

beforeEach(() => { vi.stubEnv('SMART_VOICE_ENABLED', 'true'); state.rows = []; state.order = baseOrder(); state.bill = baseBill(); state.receipt = baseBill(); vi.mocked(getTakeawayOrder).mockClear(); vi.mocked(getGuestSessionBill).mockClear(); vi.mocked(getGuestSessionReceipt).mockClear(); });

describe('authorized guest event feed (unit/fixture, no live DB)', () => {
  it('returns a silent baseline and cursor, then only new allowlisted outbox hints', async () => {
    state.rows = [row('10000000-0000-4000-8000-000000000011', 'order.accepted')];
    const baseline = await getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, context);
    expect(baseline.transport).toBe('AUTHORIZED_EVENT_FEED'); expect(baseline.enabled).toBe(true);
    expect(baseline.events).toEqual([]); expect(baseline.cursor).toBeTruthy();
    state.rows.push(row('10000000-0000-4000-8000-000000000012', 'order.ready'));
    const next = await getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, context, baseline.cursor);
    expect(next.events.map(event => event.type)).toEqual(['order.ready']);
    expect(next.events[0].eventId).toBe('10000000-0000-4000-8000-000000000012');
    // The second poll reauthorizes after reading the outbox so a revoked
    // capability cannot deliver a late event.
    expect(vi.mocked(getTakeawayOrder)).toHaveBeenCalledTimes(3);
  });
  it('does not leak rows from another order or unsupported topics', async () => {
    state.rows = [row('10000000-0000-4000-8000-000000000021', 'order.accepted'), row('10000000-0000-4000-8000-000000000022', 'payment.updated'), row('10000000-0000-4000-8000-000000000023', 'order.ready', '10000000-0000-4000-8000-000000000099')];
    const result = await getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, context);
    expect(result.events).toEqual([]); // initial baseline never replays history
    expect(JSON.stringify(result)).not.toContain('payment.updated');
  });
  it('binds cursor to browser/scope and rejects tampering', async () => {
    state.rows = [row('10000000-0000-4000-8000-000000000031', 'order.accepted')];
    const baseline = await getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, context);
    await expect(getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, { ...context, browserHash: 'd'.repeat(64) }, baseline.cursor)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(getGuestVoiceEvents({ audience: 'guest_takeaway', orderId: '10000000-0000-4000-8000-000000000099' }, context, baseline.cursor)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('reauthorizes closed dine-in receipt with independent receipt capability', async () => {
    vi.mocked(getGuestSessionBill).mockRejectedValueOnce(Object.assign(new Error('expired'), { code: 'SESSION_EXPIRED' }));
    const result = await getGuestVoiceEvents({ audience: 'guest_dinein', sessionId, qrCode: 'QRCODE123' }, context);
    expect(result.snapshot.tableSession?.status).toBe('closed'); expect(getGuestSessionReceipt).toHaveBeenCalledWith(sessionId, context);
  });
  it('keeps voice disabled without reading outbox events when the server flag is off', async () => {
    vi.stubEnv('SMART_VOICE_ENABLED', 'false'); state.rows = [row('10000000-0000-4000-8000-000000000041', 'order.accepted')];
    const result = await getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, context);
    expect(result.enabled).toBe(false); expect(result.events).toEqual([]); expect(result.cursor).toBe('');
  });
  it('fails closed when more than 100 recent rows would be truncated', async () => {
    state.rows = Array.from({ length: 101 }, (_, i) => row(`10000000-0000-4000-8000-${String(i + 100).padStart(12, '0')}`, 'order.ready'));
    const result = await getGuestVoiceEvents({ audience: 'guest_takeaway', orderId }, context);
    expect(result.enabled).toBe(false); expect(result.events).toEqual([]); expect(result.cursor).toBe('');
  });
});
