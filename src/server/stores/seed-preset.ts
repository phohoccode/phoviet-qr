import "server-only";

import { z } from "zod";
import { getStoreTypePreset } from "@/lib/stores/presets";
import { storeTypeSchema } from "@/lib/validations/store-profile";
import { resourceId } from "@/lib/validations/table-sessions";
import { ApiFault, validate } from "@/server/security/api";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";
import type {
  StoreSeedPreset,
  StoreType,
} from "@/types/contracts/store-profile";

export interface SeedStorePresetInput {
  storeId: string;
  storeType: StoreType;
  seedSampleTables?: boolean;
  seedSampleMenu?: boolean;
}

export interface SeedStorePresetResult {
  tablesCreated: number;
  qrCodesCreated: number;
  categoriesCreated: number;
  itemsCreated: number;
  variantsCreated: number;
  optionsCreated: number;
}

const seedInputSchema = z.strictObject({
  storeId: resourceId,
  storeType: storeTypeSchema,
  seedSampleTables: z.boolean().default(true),
  seedSampleMenu: z.boolean().default(true),
});

const seedResultSchema = z.strictObject({
  tablesCreated: z.number().int().nonnegative(),
  qrCodesCreated: z.number().int().nonnegative(),
  categoriesCreated: z.number().int().nonnegative(),
  itemsCreated: z.number().int().nonnegative(),
  variantsCreated: z.number().int().nonnegative(),
  optionsCreated: z.number().int().nonnegative(),
});

export function buildSeedPayloadForStoreType(
  storeType: StoreType,
  options: { seedSampleTables: boolean; seedSampleMenu: boolean },
): StoreSeedPreset {
  const preset = getStoreTypePreset(storeType).seedPreset;
  return {
    tableLabels: options.seedSampleTables ? [...preset.tableLabels] : [],
    createTakeawayQr: options.seedSampleTables ? preset.createTakeawayQr : false,
    categories: options.seedSampleMenu
      ? preset.categories.map((cat) => ({
          ...cat,
          items: cat.items.map((item) => ({
            ...item,
            variants: item.variants ? [...item.variants] : undefined,
            options: item.options ? [...item.options] : undefined,
          })),
        }))
      : [],
  };
}

export async function seedStoreFromPreset(
  rawInput: SeedStorePresetInput,
): Promise<SeedStorePresetResult> {
  const input = validate(seedInputSchema, rawInput);
  const payload = buildSeedPayloadForStoreType(input.storeType, {
    seedSampleTables: input.seedSampleTables,
    seedSampleMenu: input.seedSampleMenu,
  });

  const client = getServiceRoleSupabaseClient(15000);
  const { data, error } = await client.rpc("admin_seed_store_preset", {
    p_store_id: input.storeId,
    p_payload: payload,
  });

  if (error || !data || typeof data !== "object") {
    throw new ApiFault("INTERNAL_ERROR");
  }

  const record = data as { error?: unknown; data?: unknown };
  if (record.error === "RESOURCE_NOT_FOUND") {
    throw new ApiFault("RESOURCE_NOT_FOUND");
  }
  if (record.error === "VALIDATION_ERROR") {
    throw new ApiFault("VALIDATION_ERROR");
  }
  if (record.error) {
    throw new ApiFault("INTERNAL_ERROR");
  }

  const parsed = seedResultSchema.safeParse(record.data);
  if (!parsed.success) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return parsed.data;
}
