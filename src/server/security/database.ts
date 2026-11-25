import "server-only";
import { ApiFault } from "./api";
import type { ApiErrorCode } from "@contracts";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";

type DbResult<T> = { data: T; error?: string; delivery?: unknown; keyId?: string; expiresAt?: string };
const knownCodes = new Set<ApiErrorCode>(["TABLE_IN_USE", "GUEST_GRANT_EXPIRED", "INVALID_QR", "SESSION_REQUIRED", "SESSION_EXPIRED", "SESSION_CHECKOUT_PENDING", "INVALID_SESSION_CODE", "INVALID_STATE_TRANSITION", "RESOURCE_NOT_FOUND", "FORBIDDEN", "UNAUTHORIZED", "DUPLICATE_REQUEST_CONFLICT", "RATE_LIMITED", "LOCATION_REQUIRED", "LOCATION_OUTSIDE_ALLOWED_AREA", "LOCATION_ACCURACY_INSUFFICIENT", "STORE_NOT_ACCEPTING_ORDERS", "RECEIPT_NOT_READY", "RECEIPT_ACCESS_DENIED", "RECEIPT_EXPIRED"]);
export async function executePhase2<T>(action: string, input: Record<string, unknown>): Promise<DbResult<T>> {
  try {
    // Privileged client exists only inside server modules; never expose generic RPC to browsers.
    const client = getServiceRoleSupabaseClient(15000);
    const { data, error } = await client.rpc("p2_execute", { action, input });
    if (error || !data || typeof data !== "object") throw new ApiFault("INTERNAL_ERROR");
    if (data.error) {
      const code = knownCodes.has(data.error) ? data.error as ApiErrorCode : "INTERNAL_ERROR";
      throw new ApiFault(code, code === "RATE_LIMITED" ? { retryAfterSeconds: Math.max(1, Math.min(60, Number(data.retryAfterSeconds) || 60)) } : undefined);
    }
    return data as DbResult<T>;
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    throw new ApiFault("INTERNAL_ERROR");
  }
}
