import "server-only";
import { OrderFault } from "./database";
import { ApiFault } from "@/server/security/api";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";

export async function executeOwnerOrder(action: "list" | "claim" | "ready" | "complete" | "serve_items", input: Record<string, unknown>): Promise<unknown> {
  return executeOwnerRpc("p3_owner_orders_execute", { action, input });
}
export async function executeOwnerOrdersSync(input: Record<string, unknown>): Promise<unknown> {
  return executeOwnerRpc("p02_owner_orders_sync", { input });
}
export async function executeOwnerOrderCancellation(input: Record<string, unknown>): Promise<unknown> {
  return executeOwnerRpc('p3_owner_order_cancel', { input });
}
export async function executeOwnerDineInOrderCreate(input: Record<string, unknown>): Promise<unknown> {
  return executeOwnerRpc("p3_owner_dine_in_order_create", { input });
}
async function executeOwnerRpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  try {
    const client = getServiceRoleSupabaseClient(15000);
    const { data, error } = await client.rpc(name, args);
    if (error || !data || typeof data !== "object") throw new OrderFault("INTERNAL_ERROR");
    if (data.error) {
      switch (data.error) {
        case "PAYMENT_REVIEW_REQUIRED": throw new ApiFault("PAYMENT_REVIEW_REQUIRED");
        case 'ORDER_ALREADY_CANCELLED': case 'ORDER_ALREADY_COMPLETED': case 'ORDER_VERSION_CONFLICT': case 'SESSION_EXPIRED': case 'SESSION_CHECKOUT_PENDING': throw new ApiFault(data.error);
        case "VALIDATION_ERROR": throw new ApiFault("VALIDATION_ERROR");
        case "FORBIDDEN": case "ORDER_NOT_FOUND": case "DUPLICATE_REQUEST_CONFLICT": case "INVALID_STATE_TRANSITION":
        case "OUT_OF_STOCK": case "VARIANT_REQUIRED": case "VARIANT_UNAVAILABLE": case "STORE_NOT_ACCEPTING_ORDERS":
          throw new OrderFault(data.error);
        case "RATE_LIMITED": throw new OrderFault("RATE_LIMITED", { retryAfterSeconds: Math.max(1, Math.min(60, Number(data.retryAfterSeconds) || 60)) });
        default: throw new OrderFault("INTERNAL_ERROR");
      }
    }
    if (!Object.hasOwn(data, "data")) throw new OrderFault("INTERNAL_ERROR");
    return data.data;
  } catch (error) {
    if (error instanceof OrderFault || error instanceof ApiFault) throw error;
    // A timeout is uncertain; caller retries the SAME key. No automatic new claim.
    throw new OrderFault("INTERNAL_ERROR");
  }
}
