import "server-only";

import {
  normalizeStoreType,
  resolveStoreProfileConfig,
} from "@/lib/stores/presets";
import {
  ownerStoreProfilePatchSchema,
  storeStatusSchema,
  type OwnerStoreProfilePatch,
} from "@/lib/validations/store-profile";
import { ApiFault } from "@/server/security/api";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";
import type { StoreRuntimeRecord } from "@/types/contracts/store-profile";

interface StoreProfileRow {
  id: string;
  name: string;
  timezone: string;
  accepting_orders: boolean;
  store_type?: string | null;
  status?: string | null;
  slug?: string | null;
  profile_config?: unknown;
}

function isMissingProfileColumnsError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    Boolean(
      error.message &&
        /store_type|profile_config|status|slug/i.test(error.message),
    )
  );
}

function toStoreRuntimeRecord(row: StoreProfileRow): StoreRuntimeRecord {
  const storeType = normalizeStoreType(row.store_type);
  const parsedStatus = storeStatusSchema.safeParse(row.status);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug ?? null,
    storeType,
    status: parsedStatus.success ? parsedStatus.data : "active",
    timezone: row.timezone || "Asia/Ho_Chi_Minh",
    acceptingOrders: Boolean(row.accepting_orders),
    profileConfig: resolveStoreProfileConfig(storeType, row.profile_config),
  };
}

export async function getStoreRuntimeRecord(
  storeId: string,
): Promise<StoreRuntimeRecord | null> {
  const client = getServiceRoleSupabaseClient(15000);
  const { data, error } = await client
    .from("stores")
    .select(
      "id, name, timezone, accepting_orders, store_type, status, slug, profile_config",
    )
    .eq("id", storeId)
    .maybeSingle<StoreProfileRow>();

  if (!error) {
    return data ? toStoreRuntimeRecord(data) : null;
  }

  if (!isMissingProfileColumnsError(error)) {
    throw new ApiFault("INTERNAL_ERROR");
  }

  // Fallback safely if local DB hasn't applied the Phase 1 migration yet.
  const fallback = await client
    .from("stores")
    .select("id, name, timezone, accepting_orders")
    .eq("id", storeId)
    .maybeSingle<StoreProfileRow>();

  if (fallback.error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return fallback.data ? toStoreRuntimeRecord(fallback.data) : null;
}

/**
 * Allows a store owner to update display name and branding fields while preserving
 * platform-managed storeType, status, kitchen station presets, and feature flags.
 */
export async function updateOwnerStoreBranding(
  storeId: string,
  patch: OwnerStoreProfilePatch,
): Promise<StoreRuntimeRecord> {
  const parsed = ownerStoreProfilePatchSchema.safeParse(patch);
  if (!parsed.success) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const current = await getStoreRuntimeRecord(storeId);
  if (!current) {
    throw new ApiFault("RESOURCE_NOT_FOUND");
  }

  const nextProfileConfig = parsed.data.branding
    ? {
        ...current.profileConfig,
        branding: {
          ...current.profileConfig.branding,
          ...(parsed.data.branding.logoUrl !== undefined
            ? { logoUrl: parsed.data.branding.logoUrl }
            : {}),
          ...(parsed.data.branding.tagline !== undefined
            ? { tagline: parsed.data.branding.tagline }
            : {}),
          ...(parsed.data.branding.receiptFooter !== undefined
            ? { receiptFooter: parsed.data.branding.receiptFooter }
            : {}),
        },
      }
    : undefined;

  const updatePayload: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) {
    updatePayload.name = parsed.data.name;
  }
  if (nextProfileConfig !== undefined) {
    updatePayload.profile_config = nextProfileConfig;
  }

  const client = getServiceRoleSupabaseClient(15000);
  const { data, error } = await client
    .from("stores")
    .update(updatePayload)
    .eq("id", storeId)
    .select(
      "id, name, timezone, accepting_orders, store_type, status, slug, profile_config",
    )
    .maybeSingle<StoreProfileRow>();

  if (error) {
    if (error.code === "23514" || error.code === "22023") {
      throw new ApiFault("VALIDATION_ERROR");
    }
    throw new ApiFault("INTERNAL_ERROR");
  }
  if (!data) {
    throw new ApiFault("RESOURCE_NOT_FOUND");
  }

  return toStoreRuntimeRecord(data);
}
