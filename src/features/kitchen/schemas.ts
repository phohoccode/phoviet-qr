import { z } from "zod";
import {
  stationKeySchema,
  storeStatusSchema,
  storeTypeSchema,
} from "@/lib/validations/store-profile";

export const kitchenLogin = z.strictObject({
  email: z.string().trim().max(254).pipe(z.email()),
  password: z.string().min(1).max(1024),
});

const line = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  quantity: z.number().int().min(1).max(99),
  variantName: z.string().nullable(),
  toppings: z.array(z.string()).max(50),
  note: z.string().nullable(),
  station: stationKeySchema.optional(),
  categoryName: z.string().nullable().optional(),
});

export const kitchenStoreView = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  storeType: storeTypeSchema.optional(),
  status: storeStatusSchema.optional(),
  profileConfig: z.record(z.string(), z.unknown()).optional(),
});

export const kitchenSnapshot = z.strictObject({
  storeId: z.uuid(),
  store: kitchenStoreView.optional(),
  orders: z.array(z.strictObject({
    id: z.uuid(),
    ticketNo: z.number().int().positive(),
    serviceDate: z.iso.date(),
    type: z.enum(["dine_in", "takeaway"]),
    tableLabel: z.string().nullable(),
    claimedAt: z.iso.datetime({ offset: true }).nullable(),
    status: z.literal("preparing"),
    note: z.string().nullable(),
    lines: z.array(line).min(1).max(100),
  })),
});

export type KitchenSnapshot = z.infer<typeof kitchenSnapshot>;
