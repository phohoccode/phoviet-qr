import "server-only";
import { ApiFault } from "@/server/security/api";
import type { ApiErrorCode } from "@contracts";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";
export type PinResult<T> = { data: T; delivery?: unknown; keyId?: string };
const codes = new Set<ApiErrorCode>(["TABLE_IN_USE", "GUEST_GRANT_EXPIRED", "INVALID_QR", "SESSION_EXPIRED", "SESSION_CHECKOUT_PENDING", "INVALID_SESSION_CODE", "INVALID_STATE_TRANSITION", "RESOURCE_NOT_FOUND", "FORBIDDEN", "UNAUTHORIZED", "DUPLICATE_REQUEST_CONFLICT", "RATE_LIMITED", "VALIDATION_ERROR"]);
export async function executePin<T>(action: "open" | "inspect" | "reveal" | "rotate" | "locate" | "verify", input: Record<string, unknown>): Promise<PinResult<T>> {
  try {
    const client = getServiceRoleSupabaseClient(15000);
    const { data, error } = await client.rpc("p2_pin_execute", { action, input });
    if (error || !data || typeof data !== "object") throw new ApiFault("INTERNAL_ERROR");
    if (data.error) throw new ApiFault(codes.has(data.error) ? data.error as ApiErrorCode : "INTERNAL_ERROR",
      data.error === "RATE_LIMITED" ? { retryAfterSeconds: Math.max(1, Math.min(60, Number(data.retryAfterSeconds) || 60)) } : undefined);
    if (!Object.hasOwn(data, "data")) throw new ApiFault("INTERNAL_ERROR");
    return data;
  } catch (error) { if (error instanceof ApiFault) throw error; throw new ApiFault("INTERNAL_ERROR"); }
}
