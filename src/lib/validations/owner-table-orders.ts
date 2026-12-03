import { z } from "zod";
import { dineInOrderResponse } from "./orders";
import { tableBillResponse } from "./session-billing";
import { resourceId } from "./table-sessions";

const id = resourceId.transform((value) => value.toLowerCase());
const note = z
  .string()
  .max(500)
  .transform((value) => value.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim() || null)
  .nullable()
  .default(null);

export const ownerTableOrderFulfillmentModeSchema = z.enum(["kitchen", "served"]);
export type OwnerTableOrderFulfillmentMode = z.infer<
  typeof ownerTableOrderFulfillmentModeSchema
>;

export const ownerAddTableOrderInput = z.strictObject({
  requestId: id,
  fulfillmentMode: ownerTableOrderFulfillmentModeSchema.default("kitchen"),
  items: z
    .array(
      z.strictObject({
        menuItemId: id,
        variantId: id.nullable().default(null),
        quantity: z.number().int().min(1).max(99),
        optionIds: z
          .array(id)
          .max(50)
          .default([])
          .refine((ids) => new Set(ids).size === ids.length)
          .transform((ids) => [...ids].sort()),
        note,
      }),
    )
    .min(1)
    .max(100),
  note,
});

export type OwnerAddTableOrderInput = z.input<typeof ownerAddTableOrderInput>;

export const ownerAddTableOrderResponse = z.strictObject({
  order: dineInOrderResponse,
  bill: tableBillResponse,
});

export type OwnerAddTableOrderResult = z.infer<typeof ownerAddTableOrderResponse>;
