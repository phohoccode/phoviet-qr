import { z } from "zod";
import { orderId } from "./orders";

export const requestTakeawayCashInput = z.strictObject({ requestId: orderId });
export const confirmTakeawayCashInput = requestTakeawayCashInput.extend({ receivedConfirmed: z.literal(true) });
export type ConfirmTakeawayCashInput = z.infer<typeof confirmTakeawayCashInput>;
