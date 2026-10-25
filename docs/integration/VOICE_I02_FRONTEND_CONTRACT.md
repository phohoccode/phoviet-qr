# VOICE I02 frontend contract

This document is the boundary between the voice runtime (Codex) and the presentation surfaces (Gemini). Voice is an optional, best-effort rendering of an already-authorized event. The database/API remains the source of truth.

## Public facade

The runtime provider is mounted once below the authenticated app shell and above owner/customer screens. Screens consume the facade; they do not subscribe to Supabase or call `speechSynthesis` directly.

```ts
export type VoiceUiState =
  | 'off' | 'enabling' | 'on' | 'blocked' | 'unsupported' | 'error';
export type VoiceAudience = 'owner' | 'guest_takeaway' | 'guest_dinein';

export interface VoiceScope {
  audience: VoiceAudience;
  storeId?: string;             // owner only
  orderId?: string;             // takeaway guest only
  tableSessionId?: string;      // dine-in guest only
  principalKey: string;         // non-secret, scoped identity key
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

export interface VoiceProviderProps {
  scope: VoiceScope;
  children: React.ReactNode;
  onDelivery?: (status: VoiceDeliveryStatus) => void;
}

export type VoiceDeliveryStatus =
  | 'queued' | 'batched' | 'spoken' | 'dropped' | 'blocked' | 'stale' | 'unauthorized';
```

The current presentation compatibility facade (`VoiceControlFacade` in `src/components/voice/types.ts`) may adapt to this interface, but it must not create a second scheduler or transport. If the runtime exposes a different import, add a small adapter at `src/features/voice/adapter.ts` and keep the component API stable.

## Mounting and scope

Mount one provider at the authenticated owner shell for `{ audience: 'owner', storeId, principalKey }`, and one provider in each guest order/session root for either `guest_takeaway` (`orderId`) or `guest_dinein` (`tableSessionId`). Guest state starts `off` for every new QR/order/session. Owner preference may be persisted device-locally; guest preference and capability data must never be persisted in localStorage.

The provider receives authorized typed hints from the existing realtime transport (`src/features/realtime/owner-transport.ts`) for owners. Guests use the cursor-based `AUTHORIZED_EVENT_FEED` at `/api/public/voice/events` through `useGuestVoiceControls` in `src/features/voice/guest-runtime.ts`; this is an HTTP fallback and must never be described as WebSocket delivery. Neither path opens a second Supabase channel. A hint is only a trigger to use the scoped authorized snapshot; it is not proof of payment, readiness, or audience.

## Event and snapshot rules

Only server-derived allowlisted metadata is accepted: `eventId`, `type`, `aggregateId`, `aggregateType`, `version`, `occurredAt`, and `audience`. The provider refetches the authorized snapshot before enqueueing. It then verifies the principal/scope, transition, current status, payment review state, capability expiry, and version before selecting a message. Initial hydration, polling re-hydration, reconnect replay, filter changes, and owner actions by the current actor never enqueue speech.

Eligible messages are limited to the catalog in `VOICE_NOTIFICATION_EVENT_PROPOSAL.md`: owner payment exception/review-required, owner accepted order, guest own takeaway payment acceptance/ready, and authorized closed dine-in receipt. No PIN, pickup code, token, account number, full bill, raw exception, or unsafe label may enter an event, log, persisted preference, or utterance.

## Lifecycle and cleanup

`disable()`, logout, owner store change, guest QR/order/session rotation, capability revoke/expiry, unmount, and principal change cancel queued/in-flight speech, clear scoped dedupe state, and unsubscribe through the shared transport. A scope change must not replay events in the new scope. UI badges/toasts/order lists continue independently when voice is blocked or unavailable.

## Preference and error handling

`enableFromGesture()` and `testFromGesture()` may call Web Speech only from a real user gesture. The engine selects a real `vi-VN` voice after `voiceschanged`; it never falls back to an English voice. Unsupported voice, autoplay denial, hidden-tab policy, timeout, and speech errors resolve to a visual state and bounded retry; they do not reject or delay order/payment mutations. Owner preference is device-scoped and non-sensitive. Guests remain off by default.

## Avoiding duplicate subscriptions

Presentation components receive `VoiceControls` through context or props and must not call `useVoiceControlFacade` independently when a provider is mounted. The existing realtime controller remains the single subscription; voice observes its typed event callback. One scheduler is allowed per tab. Owner tabs coordinate audible leadership with Web Locks/BroadcastChannel; if exclusive ownership cannot be established, all tabs remain visual-only.

## Current integration status

The Gemini presentation surfaces and both runtime adapters are present. Owner delivery is private Realtime transport; guest delivery is `AUTHORIZED_EVENT_FEED` polling with an encrypted, principal-bound cursor and a silent initial baseline. This contract is not evidence that a live private WebSocket or real Vietnamese speech path has passed. Until local/staging evidence covers authorized outbox delivery and audible browser behavior, keep production voice disabled and report the missing prerequisite explicitly.

## Import and scope examples

```ts
import { useVoiceControlFacade } from '@/components/voice';

// Owner: scope is obtained from the existing owner transport authorization.
const ownerVoice = useVoiceControlFacade({ audience: 'owner' });

// Takeaway guest: capability remains in the existing browser cookie; only the
// order id is sent as a validated scope parameter.
const takeawayVoice = useVoiceControlFacade({
  audience: 'guest',
  guestScope: { audience: 'guest_takeaway', orderId },
});

// Dine-in guest: the QR code is required to authorize the current session.
const dineInVoice = useVoiceControlFacade({
  audience: 'guest',
  guestScope: { audience: 'guest_dinein', sessionId, qrCode },
});
```

`guestScope` changes clear the in-memory cursor, scheduler, leader lease, and in-flight speech. Guest preference and capability material are never written to localStorage. The feed cursor is sent in `X-Voice-Cursor`, is bound to the server-derived browser principal and scope, and is treated as dedupe state only.
