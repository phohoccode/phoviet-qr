import "server-only";
import type { OwnerContext } from "@/server/auth/verify-owner";
import { paymentDatabase } from "@/server/payments/database";
import { OrderFault } from "./database";
export async function legacyOwnerCashRpc(
  owner: OwnerContext,
  action: "lookup" | "handoff" | "reconcile",
  input: Record<string, unknown> = {},
) {
  const { data, error } = await paymentDatabase().rpc("h01_cash_execute", {
    action,
    input: { ...input, storeId: owner.storeId, ownerId: owner.authUserId },
  });
  if (error || !data || typeof data !== "object")
    throw new OrderFault("INTERNAL_ERROR");
  if (data.error) {
    switch (data.error) {
      case "RATE_LIMITED":
        throw new OrderFault("RATE_LIMITED", {
          retryAfterSeconds: Math.max(
            1,
            Math.min(60, Number(data.retryAfterSeconds) || 60),
          ),
        });
      case "FORBIDDEN":
      case "VALIDATION_ERROR":
      case "DUPLICATE_REQUEST_CONFLICT":
      case "INVALID_STATE_TRANSITION":
      case "ORDER_NOT_FOUND":
        throw new OrderFault(data.error);
      default:
        throw new OrderFault("INTERNAL_ERROR");
    }
  }
  if (!Object.hasOwn(data, "data")) throw new OrderFault("INTERNAL_ERROR");
  return data.data;
}
