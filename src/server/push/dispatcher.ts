import "server-only";
import { timingSafeEqual } from "node:crypto";
import { ApiFault } from "@/server/security/api";
import { PUSH_EVENT_TYPES, type PushEventType } from "@/types/contracts/push";
import { paymentDatabase } from "@/server/payments/database";
import { pushRpc } from "./database";
import { pushConfig } from "./config";
import { openSubscription, subscriptionAad } from "./crypto";
import { validateSubscription } from "./subscription";
import { pushPayload } from "./payload";
import { sendWebPush, type PushTransportResult } from "./transport";

type Job = { deliveryId: string; leaseToken: string; eventId: string; eventType: PushEventType; storeId: string;
  subscriptionId: string; ownerId: string; deviceHash: string; endpointHash: string; subscriptionCiphertext: unknown;
  encryptionKeyId: string; subscriptionUpdatedAt: string; createdAt: string; attempt: number };
export function verifyPushDispatchSecret(request: Request) {
  const expected = process.env.WEB_PUSH_DISPATCH_SECRET ?? "", actual = request.headers.get("authorization") ?? "";
  const wanted = `Bearer ${expected}`;
  if (expected.length < 32 || Buffer.byteLength(actual) !== Buffer.byteLength(wanted) || !timingSafeEqual(Buffer.from(actual), Buffer.from(wanted))) throw new ApiFault("UNAUTHORIZED");
}
export function deliveryOutcome(result: PushTransportResult) {
  if (result.status >= 200 && result.status < 300) return { success: true } as const;
  if ([404,410].includes(result.status)) return { success: false, terminal: true, error: result.status === 404 ? "PROVIDER_404" : "PROVIDER_410" } as const;
  if ([401,403].includes(result.status)) return { success: false, terminal: true, error: "KEY_ROTATION" } as const;
  return { success: false, terminal: result.status >= 300 && result.status < 500 && result.status !== 429 && result.status !== 408,
    error: result.status === 429 ? "RATE_LIMITED" : "TEMPORARY" } as const;
}
export async function dispatchPushBatch() {
  const { keyId } = pushConfig();
  await pushRpc("push_dispatch_execute", "cleanup", { vapidKeyId: keyId });
  await pushRpc("push_dispatch_execute", "materialize", { vapidKeyId: keyId });
  const jobs = await pushRpc<Job[]>("push_dispatch_execute", "claim", { vapidKeyId: keyId });
  const storeNameById = new Map<string, string>();
  if (jobs.length > 0) {
    try {
      const storeIds = Array.from(new Set(jobs.map(job => job.storeId)));
      const { data } = await paymentDatabase()
        .from("stores")
        .select("id, name")
        .in("id", storeIds);
      for (const row of (data ?? []) as Array<{ id: string; name: string | null }>) {
        if (row.id && row.name?.trim()) {
          storeNameById.set(row.id, row.name.trim());
        }
      }
    } catch {
      /* Fallback safely to default store name in pushPayload */
    }
  }
  const completed = await Promise.all(jobs.map(async job => {
    const command = { deliveryId: job.deliveryId, leaseToken: job.leaseToken };
    if (!PUSH_EVENT_TYPES.includes(job.eventType)) throw new ApiFault("INTERNAL_ERROR");
    let result: PushTransportResult = { status: 0, retryAfter: null };
    try {
      const subscription = validateSubscription(openSubscription(job.subscriptionCiphertext, job.encryptionKeyId, subscriptionAad(job.storeId, job.ownerId, job.deviceHash, job.endpointHash)));
      const authorized = await pushRpc<boolean>("push_dispatch_execute", "authorize", {
        ...command, vapidKeyId: keyId, subscriptionUpdatedAt: job.subscriptionUpdatedAt,
      });
      if (!authorized) {
        return {
          status: "revoked",
          update: { ...command, action: "failure", terminal: true, error: "AUTH_REVOKED", providerStatus: null },
        };
      }
      result = await sendWebPush(subscription, pushPayload(job.eventId, job.eventType, job.createdAt, storeNameById.get(job.storeId)));
    } catch { /* Uncertain transport outcome is retryable; never log capabilities. */ }
    const outcome = deliveryOutcome(result);
    if (outcome.success) {
      return { status: "providerAccepted", update: { ...command, action: "success", providerStatus: result.status } };
    }
    return {
      status: outcome.terminal ? "terminal" : "retry",
      update: { ...command, action: "failure", ...outcome, providerStatus: result.status || null, retryAfter: result.retryAfter },
    };
  }));
  if (completed.length) {
    const { failed } = await pushRpc<{ failed: number }>("push_dispatch_execute", "finalize_batch", {
      vapidKeyId: keyId, items: completed.map(result => result.update),
    });
    if (failed) throw new ApiFault("INTERNAL_ERROR");
  }
  const results = completed.map(result => result.status);
  return { claimed: jobs.length, providerAccepted: results.filter(x => x === "providerAccepted").length,
    retry: results.filter(x => x === "retry").length, terminal: results.filter(x => x === "terminal" || x === "revoked").length };
}
export function pushHealth() { return pushRpc("push_dispatch_execute", "health"); }
