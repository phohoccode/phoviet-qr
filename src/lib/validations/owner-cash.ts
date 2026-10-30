import { z } from "zod";
import { createOrderInput, orderId } from "./orders";

export const cashDraft = createOrderInput.omit({
  qrCode: true,
  clientRequestId: true,
});
export const cashQuoteInput = z.strictObject({ command: cashDraft });
export const cashCreateInput = cashQuoteInput.extend({
  requestId: orderId,
  expectedTotalVnd: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  receivedConfirmed: z.literal(true),
});
export type CashCreateInput = z.infer<typeof cashCreateInput>;
export const cashLookupInput = z.strictObject({ requestId: orderId });
export const cashReconcileInput = z.strictObject({
  businessDate: z.iso.date(),
});
export const cashQuoteResponse = z.strictObject({
  totalVnd: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  itemCount: z.number().int().positive(),
  menuRevision: orderId,
});
