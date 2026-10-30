/** P01-v1. Owned by Codex; Gemini consumes read-only. */
export const PUSH_EVENT_TYPES = ["dine_in_order", "takeaway_paid", "cash_requested", "payment_review", "kitchen_ready", "test"] as const;
export type PushEventType = typeof PUSH_EVENT_TYPES[number];
export type PushPreferences = { orders: boolean; cashRequests: boolean; paymentAlerts: boolean; kitchenUpdates: boolean };
export type PushDeviceState = {
  status: "unregistered" | "active" | "revoked" | "expired" | "resubscribe_required";
  preferences: PushPreferences; lastVerifiedAt: string | null; lastSuccessAt: string | null;
  lastFailureAt: string | null; lastError: string | null; keyId: string | null;
};
export type PushPayload = { v: 1; eventId: string; type: PushEventType; title: string; body: string; tag: string; url: "/dashboard?tab=orders"; timestamp: string };
