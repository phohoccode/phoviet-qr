import { z } from "zod";
import {
  storeProfileOverrideSchema,
  storeSlugSchema,
  storeStatusSchema,
  storeTypeSchema,
} from "@/lib/validations/store-profile";
import { resourceId } from "@/lib/validations/table-sessions";

const storeNameSchema = z.string().trim().min(1).max(120);
const emailSchema = z.email("Email không hợp lệ.").trim().toLowerCase().max(254);
const ownerPasswordSchema = z.string().min(8).max(72);
const kdsPasswordSchema = z.string().min(12).max(72);

export const createStoreOwnerPayloadSchema = z.strictObject({
  email: emailSchema,
  password: ownerPasswordSchema,
});

export const createStoreKdsPayloadSchema = z.strictObject({
  email: emailSchema,
  password: kdsPasswordSchema,
  ttlDays: z.number().int().min(1).max(365).default(30),
});

export const createStoreAdminInput = z.strictObject({
  name: storeNameSchema,
  slug: storeSlugSchema.nullable().optional(),
  storeType: storeTypeSchema,
  seedSampleTables: z.boolean().default(true),
  seedSampleMenu: z.boolean().default(true),
  owner: createStoreOwnerPayloadSchema.optional(),
  kds: createStoreKdsPayloadSchema.optional(),
  profileOverride: storeProfileOverrideSchema.optional(),
});

export type CreateStoreAdminInput = z.infer<typeof createStoreAdminInput>;

export const updateStoreAdminInput = z
  .strictObject({
    name: storeNameSchema.optional(),
    slug: storeSlugSchema.nullable().optional(),
    storeType: storeTypeSchema.optional(),
    status: storeStatusSchema.optional(),
    acceptingOrders: z.boolean().optional(),
    profileConfig: storeProfileOverrideSchema.optional(),
    resetProfileToPreset: z.boolean().optional(),
  })
  .refine(
    (input) =>
      [
        "name",
        "slug",
        "storeType",
        "status",
        "acceptingOrders",
        "profileConfig",
        "resetProfileToPreset",
      ].some((key) => key in input),
    "Vui lòng chọn ít nhất một thông tin cần cập nhật.",
  );

export type UpdateStoreAdminInput = z.infer<typeof updateStoreAdminInput>;

export const assignStoreOwnerInput = z.strictObject({
  email: emailSchema,
  password: ownerPasswordSchema.optional(),
});

export type AssignStoreOwnerInput = z.infer<typeof assignStoreOwnerInput>;

export const provisionStoreKdsInput = z.strictObject({
  email: emailSchema,
  password: kdsPasswordSchema,
  ttlDays: z.number().int().min(1).max(365).default(30),
});

export type ProvisionStoreKdsInput = z.infer<typeof provisionStoreKdsInput>;

export const manageStoreKdsInput = z
  .strictObject({
    action: z.enum(["revoke", "renew"]),
    authUserId: resourceId,
    ttlDays: z.number().int().min(1).max(365).optional(),
  })
  .refine(
    (input) => input.action !== "renew" || input.ttlDays !== undefined,
    "Vui lòng nhập số ngày gia hạn (1–365).",
  );

export type ManageStoreKdsInput = z.infer<typeof manageStoreKdsInput>;

export const seedPresetAdminInput = z.strictObject({
  storeType: storeTypeSchema.optional(),
  seedSampleTables: z.boolean().default(true),
  seedSampleMenu: z.boolean().default(true),
});

export type SeedPresetAdminInput = z.infer<typeof seedPresetAdminInput>;

export const upsertStorePayosInput = z.strictObject({
  clientId: z.string().trim().max(128).optional(),
  apiKey: z.string().trim().max(512).optional(),
  checksumKey: z.string().trim().max(512).optional(),
  accountNumber: z
    .string()
    .trim()
    .refine(
      (value) => !value || /^\d{4,40}$/.test(value),
      "Số tài khoản ngân hàng chỉ gồm 4–40 chữ số.",
    )
    .optional(),
  returnOrigin: z
    .string()
    .trim()
    .max(255)
    .optional()
    .refine(
      (value) => {
        if (!value) return true;
        try {
          const u = new URL(value);
          return (
            u.origin === value &&
            !u.username &&
            !u.password &&
            (u.protocol === "https:" || u.protocol === "http:")
          );
        } catch {
          return false;
        }
      },
      "Tên miền chuyển hướng không hợp lệ (ví dụ: https://ten-mien.vn).",
    ),
  enabled: z.boolean().default(true),
});

export type UpsertStorePayosInput = z.infer<typeof upsertStorePayosInput>;
