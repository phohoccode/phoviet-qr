import "server-only";
import type { OwnerContext } from "@/server/auth/verify-owner";
import { validate } from "@/server/security/api";
import {
  ownerAddTableOrderInput,
  ownerAddTableOrderResponse,
  type OwnerAddTableOrderResult,
} from "@/lib/validations/owner-table-orders";
import { resourceId } from "@/lib/validations/table-sessions";
import { OrderFault } from "./database";
import { executeOwnerDineInOrderCreate } from "./owner-database";

export async function createOwnerDineInOrder(
  owner: OwnerContext,
  sessionId: string,
  rawInput: unknown,
): Promise<OwnerAddTableOrderResult> {
  const validSessionId = validate(resourceId, sessionId).toLowerCase();
  const parsedInput = validate(ownerAddTableOrderInput, rawInput);
  const rawResult = await executeOwnerDineInOrderCreate({
    storeId: owner.storeId,
    ownerId: owner.authUserId,
    sessionId: validSessionId,
    requestId: parsedInput.requestId,
    fulfillmentMode: parsedInput.fulfillmentMode,
    items: parsedInput.items,
    note: parsedInput.note,
  });
  const parsedResult = ownerAddTableOrderResponse.safeParse(rawResult);
  if (
    !parsedResult.success ||
    parsedResult.data.order.storeId !== owner.storeId ||
    parsedResult.data.order.tableSessionId !== validSessionId ||
    parsedResult.data.bill.session.id !== validSessionId
  ) {
    throw new OrderFault("INTERNAL_ERROR");
  }
  return parsedResult.data;
}
