import "server-only";
import { randomBytes } from "node:crypto";
import type { OwnerContext } from "@/server/auth/verify-owner";
import type { PushDeviceState } from "@/types/contracts/push";
import { pushRpc } from "./database";
import { pushConfig } from "./config";
import { pushHash, sealSubscription, subscriptionAad } from "./crypto";
import { endpointUrl, resolvePushHost, validateSubscription } from "./subscription";

export const PUSH_DEVICE_COOKIE = "pv_owner_push_device";
export type PushOwner = OwnerContext & { sessionId: string };
export function deviceToken(value?: string) { return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null; }
function identity(owner: PushOwner, token: string | null) {
  return { ownerId: owner.authUserId, storeId: owner.storeId, sessionId: owner.sessionId,
    deviceHash: pushHash(token ?? "unregistered-device"), vapidKeyId: process.env.VAPID_KEY_ID ?? "v1" };
}
export function currentPushDevice(owner: PushOwner, token: string | null) {
  return pushRpc<PushDeviceState>("push_owner_execute", "get", identity(owner, token));
}
export async function registerPushDevice(owner: PushOwner, token: string | null, raw: unknown) {
  const config = pushConfig(), subscription = validateSubscription(raw);
  // Validate actual DNS at registration and again (pinned) before each send.
  await resolvePushHost(endpointUrl(subscription.endpoint).hostname);
  const currentToken = token ?? randomBytes(32).toString("base64url");
  const ids = identity(owner, currentToken), endpointHash = pushHash(subscription.endpoint);
  const sealed = sealSubscription(subscription, subscriptionAad(owner.storeId, owner.authUserId, ids.deviceHash, endpointHash));
  const state = await pushRpc<PushDeviceState>("push_owner_execute", "upsert", { ...ids, endpointHash, vapidKeyId: config.keyId,
    subscriptionCiphertext: sealed.artifact, encryptionKeyId: sealed.keyId,
    expirationAt: subscription.expirationTime === null ? null : new Date(subscription.expirationTime).toISOString() });
  return { state, token: currentToken };
}
export function removePushDevice(owner: PushOwner, token: string | null) {
  return pushRpc<{ removed: true }>("push_owner_execute", "remove", identity(owner, token));
}
export function updatePushPreferences(owner: PushOwner, token: string | null, preferences: unknown) {
  return pushRpc<PushDeviceState>("push_owner_execute", "preferences", { ...identity(owner, token), preferences });
}
export function queuePushTest(owner: PushOwner, token: string | null, requestId: string) {
  const config = pushConfig(), ids = identity(owner, token);
  // Stable, scoped UUID: arbitrary request UUID cannot target another device/event.
  const digest = pushHash(JSON.stringify(["push-test", ids.ownerId, ids.storeId, ids.deviceHash, requestId]));
  const eventId = `${digest.slice(0,8)}-${digest.slice(8,12)}-4${digest.slice(13,16)}-a${digest.slice(17,20)}-${digest.slice(20,32)}`;
  return pushRpc<{ queued: true; eventId: string }>("push_owner_execute", "test", { ...ids, vapidKeyId: config.keyId, eventId });
}
