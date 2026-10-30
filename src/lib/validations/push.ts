import { z } from "zod";

export const pushPreferences = z.strictObject({ orders: z.boolean(), cashRequests: z.boolean(), paymentAlerts: z.boolean(), kitchenUpdates: z.boolean() });
export const pushPreferencePatch = pushPreferences.partial().refine(v => Object.keys(v).length > 0);
export const pushSubscription = z.strictObject({
  endpoint: z.string().min(1).max(2048),
  expirationTime: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
  keys: z.strictObject({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/) }),
});
export const pushSubscribeInput = z.strictObject({ subscription: pushSubscription });
export const pushTestInput = z.strictObject({ requestId: z.uuid() });
export const pushEmptyInput = z.strictObject({});
export type PushSubscriptionInput = z.infer<typeof pushSubscription>;
