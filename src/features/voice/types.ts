export type VoiceUiState = 'off' | 'enabling' | 'on' | 'blocked' | 'unsupported' | 'error';
export type VoiceAudience = 'owner' | 'guest_takeaway' | 'guest_dinein';
export type VoicePriority = 'critical' | 'high' | 'normal' | 'low';
export type VoiceMessageKind = 'payment_exception' | 'order_accepted' | 'accepted_batch' | 'takeaway_paid' | 'order_ready' | 'receipt_ready';
export type VoiceDeliveryStatus = 'queued' | 'speaking' | 'spoken' | 'dropped' | 'blocked' | 'stale' | 'unauthorized' | 'error';

export interface VoiceEvent {
  eventId: string;
  semanticKey: string;
  audience: VoiceAudience;
  principalId: string;
  storeId?: string;
  aggregateType: 'order' | 'payment_intent' | 'table_session';
  aggregateId: string;
  transition: string;
  version: number;
  priority: VoicePriority;
  kind: VoiceMessageKind;
  text: string;
  occurredAt: string;
  createdAt: number;
  status?: VoiceDeliveryStatus;
  orderIds?: string[];
  orderVersions?: Record<string, number>;
}

export interface VoiceControls {
  state: VoiceUiState;
  enabled: boolean;
  enableFromGesture(): Promise<void>;
  disable(): void;
  testFromGesture(): Promise<void>;
  supportedVietnameseVoice: boolean | null;
  lastErrorCode?: string;
}

export const PRIORITY_WEIGHT: Record<VoicePriority, number> = { critical: 4, high: 3, normal: 2, low: 1 };
export const VOICE_MAX_PENDING = 5;
export const VOICE_BATCH_WINDOW_MS = 3000;
export const VOICE_NORMAL_MAX_WAIT_MS = 15000;
export const VOICE_EVENT_TTL_MS = 120000;
