import "server-only";
import type { CreateOrderV1Input, OrderDetail } from "@contracts";
import { createOrderInput, dineInOrderResponse, orderId } from "@/lib/validations/orders";
import { validate } from "@/server/security/api";
import type { GuestRequestContext } from "@/server/security/request-context";
import { executeOrder, OrderFault } from "./database";

function proof(context: GuestRequestContext) { return { browserHash: context.browserHash, grantProof: context.grantProof }; }
export async function createDineInOrder(input: CreateOrderV1Input, context: GuestRequestContext): Promise<OrderDetail> {
  return snapshot(await executeOrder("create", { command: validate(createOrderInput, input), ...proof(context) }));
}
function snapshot(value: unknown): OrderDetail {
  const parsed = dineInOrderResponse.safeParse(value);
  if (!parsed.success) throw new OrderFault("INTERNAL_ERROR");
  return parsed.data;
}
export async function getGuestOrder(id: string, context: GuestRequestContext): Promise<OrderDetail> {
  const value = await executeOrder<unknown>("get", { orderId: validate(orderId, id), includePickup: false, ...proof(context) });
  return snapshot(value);
}
