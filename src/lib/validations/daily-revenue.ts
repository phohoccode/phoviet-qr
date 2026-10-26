import { z } from "zod";

export const dailyRevenueQuery = z.strictObject({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  format: z.enum(["json", "csv"]).default("json"),
  channel: z.enum(["dine_in", "takeaway"]).optional(),
});

const moneyVnd = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const signedVnd = z.number().int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);

/** Runtime guard for the service-role RPC response at the DB trust boundary. */
export const dailyRevenueReportSchema = z.strictObject({
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timezone: z.string().min(1),
  currency: z.literal("VND"),
  generatedAt: z.string().datetime({ offset: true }),
  sourceOfTruth: z.string().min(1),
  totals: z.strictObject({
    grossItemSales: moneyVnd,
    netCollected: moneyVnd,
    attributedCategoryNet: moneyVnd,
    unallocatedAdjustments: signedVnd,
    paidOrderCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    paidSessionCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    quantitySold: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  }),
  categories: z.array(z.strictObject({
    categoryId: z.string().uuid().nullable(),
    categoryName: z.string(),
    quantity: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    grossItemSales: moneyVnd,
    attributedNet: moneyVnd,
  })),
  channels: z.array(z.strictObject({
    channel: z.enum(["DINE_IN", "TAKEAWAY"]),
    netCollected: moneyVnd,
    paidOrderCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    grossItemSales: moneyVnd,
    quantitySold: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })),
  paymentMethods: z.array(z.strictObject({
    method: z.string().min(1),
    netCollected: moneyVnd,
    paidOrderCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })),
  reconciliation: z.strictObject({
    difference: signedVnd,
    warnings: z.array(z.string()),
    refundSupport: z.literal(false),
    unallocatedAdjustments: signedVnd,
  }),
});
