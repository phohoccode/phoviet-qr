import { z } from "zod";
import {
  STORE_STATUSES,
  STORE_TYPES,
  type StoreProfileOverride,
} from "@/types/contracts/store-profile";

export const storeTypeSchema = z.enum(STORE_TYPES);
export const storeStatusSchema = z.enum(STORE_STATUSES);

export const storeSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const stationKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[a-z][a-z0-9_]{0,31}$/);

const shortLabelSchema = z.string().trim().min(1).max(60);
const keywordListSchema = z.array(z.string().trim().min(1).max(60)).max(50);

export const kitchenStationConfigSchema = z.strictObject({
  key: stationKeySchema,
  label: shortLabelSchema,
  shortLabel: shortLabelSchema.optional(),
  categoryKeywords: keywordListSchema.default([]),
  itemKeywords: keywordListSchema.default([]),
  protectedFoodKeywords: keywordListSchema.optional(),
});

export const storeBrandingProfileSchema = z.strictObject({
  logoUrl: z.string().trim().max(2048).nullable(),
  tagline: z.string().trim().max(160).nullable(),
  receiptFooter: z.string().trim().max(160).nullable(),
});

export const storeKitchenProfileSchema = z
  .strictObject({
    stations: z.array(kitchenStationConfigSchema).min(1).max(6),
    defaultStationKey: stationKeySchema,
    showSummaryBar: z.boolean(),
    layoutMode: z.enum(["batch_summary", "ticket_detail"]),
    allowStationServe: z.boolean(),
  })
  .refine(
    (kitchen) => {
      const keys = kitchen.stations.map((s) => s.key);
      return (
        new Set(keys).size === keys.length &&
        keys.includes(kitchen.defaultStationKey)
      );
    },
    "Mã trạm mặc định và danh sách trạm bếp phải duy nhất và khớp nhau.",
  );

export const storeFeaturesProfileSchema = z.strictObject({
  enableDineIn: z.boolean(),
  enableTakeaway: z.boolean(),
  enableStationSplit: z.boolean(),
  defaultTableEntryMode: z.enum([
    "PIN_REQUIRED",
    "QR_QUICK",
    "QR_QUICK_WITH_LOCATION",
  ]),
  enableCashTakeaway: z.boolean(),
});

export const storeProfileConfigSchema = z.strictObject({
  branding: storeBrandingProfileSchema,
  kitchen: storeKitchenProfileSchema,
  features: storeFeaturesProfileSchema,
});

const brandingOverrideSchema = z
  .object({
    logoUrl: z.string().trim().max(2048).nullable().optional(),
    tagline: z.string().trim().max(160).nullable().optional(),
    receiptFooter: z.string().trim().max(160).nullable().optional(),
  })
  .strict();

const kitchenOverrideSchema = z
  .object({
    stations: z.array(kitchenStationConfigSchema).min(1).max(6).optional(),
    defaultStationKey: stationKeySchema.optional(),
    showSummaryBar: z.boolean().optional(),
    layoutMode: z.enum(["batch_summary", "ticket_detail"]).optional(),
    allowStationServe: z.boolean().optional(),
  })
  .strict();

const featuresOverrideSchema = z
  .object({
    enableDineIn: z.boolean().optional(),
    enableTakeaway: z.boolean().optional(),
    enableStationSplit: z.boolean().optional(),
    defaultTableEntryMode: z
      .enum(["PIN_REQUIRED", "QR_QUICK", "QR_QUICK_WITH_LOCATION"])
      .optional(),
    enableCashTakeaway: z.boolean().optional(),
  })
  .strict();

export const storeProfileOverrideSchema: z.ZodType<StoreProfileOverride> = z
  .object({
    branding: brandingOverrideSchema.optional(),
    kitchen: kitchenOverrideSchema.optional(),
    features: featuresOverrideSchema.optional(),
  })
  .strict();

export const storeLogoUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (value.startsWith("/")) {
      return !value.startsWith("//") && !value.includes("..");
    }
    try {
      const parsed = new URL(value);
      if (parsed.username || parsed.password) return false;
      if (parsed.protocol === "https:") return true;
      // Allow local Supabase Storage URLs during local development only.
      if (
        parsed.protocol === "http:" &&
        (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
        parsed.pathname.startsWith("/storage/v1/object/public/menu-images/")
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, "Logo phải là đường dẫn nội bộ hợp lệ hoặc URL HTTPS.");

export const ownerKitchenStationPatchSchema = z
  .object({
    key: stationKeySchema,
    label: shortLabelSchema,
    shortLabel: shortLabelSchema.optional(),
  })
  .strict();

export const ownerStoreProfilePatchSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    branding: z
      .object({
        logoUrl: storeLogoUrlSchema.nullable().optional(),
        tagline: z.string().trim().max(160).nullable().optional(),
        receiptFooter: z.string().trim().max(160).nullable().optional(),
      })
      .strict()
      .optional(),
    kitchen: z
      .object({
        stations: z
          .array(ownerKitchenStationPatchSchema)
          .min(1)
          .max(6)
          .optional(),
      })
      .strict()
      .refine(
        (kitchen) => {
          if (!kitchen.stations) return true;
          const keys = kitchen.stations.map((s) => s.key);
          return new Set(keys).size === keys.length;
        },
        "Mã khu vực chế biến không được trùng lặp.",
      )
      .optional(),
    features: z
      .object({
        enableStationSplit: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.branding !== undefined ||
      value.kitchen?.stations !== undefined ||
      value.features?.enableStationSplit !== undefined,
    "Cần ít nhất một thông tin quán, nhận diện hoặc cấu hình bếp để cập nhật.",
  );

export type OwnerStoreProfilePatch = z.infer<typeof ownerStoreProfilePatchSchema>;
