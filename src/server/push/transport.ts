import "server-only";
import { request } from "node:https";
import { createHash } from "node:crypto";
import webpush from "web-push";
import type { PushPayload } from "@/types/contracts/push";
import type { PushSubscriptionInput } from "@/lib/validations/push";
import { isCloudflareWorkersRuntime } from "@/server/runtime/cloudflare";
import { pushConfig } from "./config";
import { endpointUrl, resolvePushHost } from "./subscription";

export type PushTransportResult = { status: number; retryAfter: number | null };
export function retryAfterSeconds(value: string | undefined, now = Date.now()) {
  if (!value) return null;
  const n = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(n) ? Math.max(0, Math.min(3600, n)) : null;
}

/**
 * Standard RFC 8291 encryption & VAPID signing.
 * - On Cloudflare Workers: sends via native `fetch` with `redirect: "manual"` to allowlisted HTTPS hosts.
 * - On Node.js: sends via custom `node:https` pinning resolved public DNS records and never redirecting.
 * No SDK error/body/endpoint/header is returned to logs or callers.
 */
export async function sendWebPush(subscription: PushSubscriptionInput, payload: PushPayload): Promise<PushTransportResult> {
  const url = endpointUrl(subscription.endpoint), config = pushConfig();
  const json = JSON.stringify(payload);
  if (Buffer.byteLength(json) > 2048) throw Error("PUSH_PAYLOAD_LIMIT");

  if (isCloudflareWorkersRuntime()) {
    const details = webpush.generateRequestDetails(subscription, json, {
      TTL: 3600,
      contentEncoding: "aes128gcm",
      urgency: "normal",
      topic: createHash("sha256").update(payload.eventId).digest("base64url").slice(0, 32),
      vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
    });
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(details.headers)) {
        if (value !== undefined) headers.set(key, String(value));
      }
      const res = await fetch(url.href, {
        method: "POST",
        headers,
        body: details.body ? new Uint8Array(details.body) : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      await res.body?.cancel();
      return {
        status: res.status,
        retryAfter: retryAfterSeconds(res.headers.get("retry-after") ?? undefined),
      };
    } catch {
      throw Error("PUSH_NETWORK_FAILURE");
    }
  }

  const records = await resolvePushHost(url.hostname);
  const details = webpush.generateRequestDetails(subscription, json, { TTL: 3600, contentEncoding: "aes128gcm", urgency: "normal",
    topic: createHash("sha256").update(payload.eventId).digest("base64url").slice(0,32),
    vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey } });
  return new Promise((resolve, reject) => {
    const address = records[0];
    const req = request(url, { method: "POST", headers: details.headers, agent: false, family: address.family,
      servername: url.hostname, signal: AbortSignal.timeout(8000),
      lookup: (_host, _opts, callback) => callback(null, address.address, address.family),
    }, res => {
      // Do not accumulate or expose a push-provider response body.
      const result = { status: res.statusCode ?? 0, retryAfter: retryAfterSeconds(typeof res.headers["retry-after"] === "string" ? res.headers["retry-after"] : undefined) };
      res.destroy(); resolve(result);
    });
    req.once("error", () => reject(Error("PUSH_NETWORK_FAILURE")));
    req.end(details.body);
  });
}
