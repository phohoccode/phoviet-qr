import { z } from "zod";

export const dailyRevenueQuery = z.strictObject({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  format: z.enum(["json", "csv"]).default("json"),
  channel: z.enum(["dine_in", "takeaway"]).optional(),
});
