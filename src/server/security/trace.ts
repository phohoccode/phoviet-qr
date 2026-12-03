import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { incrementMetric } from "./metrics";

const context = new AsyncLocalStorage<{ correlationId: string }>();
export type TraceEvent = "api.internal_failure" | "payment.provision_pending" | "pickup.recovery_pending" |
  "payment.reconcile_failed" | "realtime.publish_failed" | "receipt.read_denied" | "supabase.timeout" |
  "pickup.quick_pin_config_invalid";
export function currentCorrelationId(): string | undefined { return context.getStore()?.correlationId; }
// Deliberately accepts no arbitrary fields, request headers, provider errors or bodies.
export function traceEvent(event: TraceEvent) {
  const correlationId = context.getStore()?.correlationId ?? randomUUID();
  const metric = event === "api.internal_failure" ? "api_errors_total"
    : event === "payment.reconcile_failed" ? "payment_reconcile_failed_total"
    : event === "realtime.publish_failed" ? "outbox_publish_failed_total"
    : event === "receipt.read_denied" ? "receipt_read_denied_total"
    : event === "supabase.timeout" ? "supabase_timeout_total" : undefined;
  if (metric) incrementMetric(metric);
  // Preserve the existing internal-failure log contract consumed by the
  // regression suite; request logs carry the full structured allowlist below.
  const entry = event === "api.internal_failure"
    ? JSON.stringify({ event, correlationId })
    : JSON.stringify({ timestamp: new Date().toISOString(), level: "warn", service: "next-api", event, correlationId,
      deployVersion: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? "local" });
  if (event === "api.internal_failure") console.error(entry);
  else console.warn(entry);
}
export type ApiTraceOperation =
  | "public.menu"
  | "owner.ordering"
  | "owner.store_profile"
  | "owner.store_logo_upload"
  | "owner.payos_status"
  | "owner.table_session_add_order"
  | "admin.stores.list"
  | "admin.stores.create"
  | "admin.stores.update"
  | "admin.stores.assign_owner"
  | "admin.stores.kds_provision"
  | "admin.stores.kds_manage"
  | "admin.stores.seed_preset"
  | "admin.stores.payos.upsert"
  | "admin.stores.payos.delete";
export async function withApiTrace<T extends Response>(request: Request, action: () => Promise<T>, operation?: ApiTraceOperation): Promise<T> {
  // Never trust or reflect an inbound X-Request-Id (may contain secrets or log injection).
  const correlationId = randomUUID(), started = performance.now();
  return context.run({ correlationId }, async () => {
    try {
      const response = await action();
      response.headers.set("X-Request-Id", correlationId);
      incrementMetric("api_requests_total");
      console.info(JSON.stringify({ event: "api.request", correlationId, timestamp: new Date().toISOString(), level: "info", service: "next-api",
        method: request.method, status: response.status, statusClass: `${Math.floor(response.status / 100)}xx`,
        durationMs: Math.round(performance.now() - started), deployVersion: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? "local",
        ...(operation ? { operation } : {}) }));
      return response;
    } catch (error) {
      traceEvent("api.internal_failure");
      throw error;
    }
  });
}
