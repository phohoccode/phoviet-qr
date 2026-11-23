export const REALTIME_TOPICS = [
  'order.created', 'order.accepted', 'order.preparing', 'order.ready', 'order.completed', 'order.cancelled',
  'order.payment_updated', 'payment.updated', 'payment.exception', 'payment.review_required',
  'payment.expired', 'payment.instructions', 'pickup.issued', 'table_session.opened',
  'table_session.updated', 'table_session.closed', 'table_session.receipt_ready',
  'menu.updated', 'qr.updated', 'store.updated',
] as const;
export type RealtimeHint = {
  eventId: string;
  type: typeof REALTIME_TOPICS[number];
  aggregateId: string;
  aggregateType: 'order' | 'payment_intent' | 'table_session' | 'menu' | 'store';
  version: number;
  occurredAt: string;
};
export type ConnectionMode = 'connecting' | 'live' | 'reconnecting' | 'fallback' | 'offline' | 'unauthorized' | 'error';
export type ConnectionViewState = {
  mode: ConnectionMode;
  lastSyncedAt: string | null;
  hasLoadedSnapshot: boolean;
  isStale: boolean;
  retryAvailable: boolean;
};
export type DeliveryBlockReason = 'DISABLED' | 'GUEST_RT_BLOCKED' | null;
export type SnapshotRealtimeAuthorization = {
  enabled: true;
  principalId: string;
  storeId: string;
  topic: string;
  accessToken: string;
  expiresAt: number;
  /** Server opt-in after environment-specific voice acceptance; absent is OFF. */
  voiceEnabled?: boolean;
} | { enabled: false; reason: 'DISABLED' };
export type OwnerRealtimeAuthorization = SnapshotRealtimeAuthorization;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseRealtimeHint(input: unknown): RealtimeHint | null {
  if (!input || typeof input !== 'object') return null;
  const x = input as Record<string, unknown>;
  if (Object.keys(x).sort().join(',') !== 'aggregateId,aggregateType,eventId,occurredAt,type,version' ||
      typeof x.eventId !== 'string' || !uuid.test(x.eventId) ||
      typeof x.aggregateId !== 'string' || !uuid.test(x.aggregateId) ||
      !REALTIME_TOPICS.includes(x.type as RealtimeHint['type']) ||
      !Number.isSafeInteger(x.version) || (x.version as number) < 0 ||
      typeof x.occurredAt !== 'string' || !Number.isFinite(Date.parse(x.occurredAt))) return null;
  const kind = x.type === 'payment.updated' ? 'payment_intent' : String(x.type).startsWith('table_session.') ? 'table_session'
    : x.type === 'menu.updated' ? 'menu' : x.type === 'store.updated' || x.type === 'qr.updated' ? 'store' : 'order';
  if (x.aggregateType !== kind) return null;
  return x as RealtimeHint;
}
