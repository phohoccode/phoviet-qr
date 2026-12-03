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
import {
  extractAnyStoreStoragePath,
  extractStoreBrandingStoragePath,
  removeUnreferencedStoreBrandingLogo,
} from "@/server/menu/storage";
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

export async function isCashTakeawayEnabledForStore(
  storeId: string,
): Promise<boolean> {
  if (process.env.OWNER_TAKEAWAY_CASH_ENABLED === "false") {
    return false;
  }
  try {
    const store = await getStoreRuntimeRecord(storeId);
    return store ? store.profileConfig.features.enableCashTakeaway : true;
  } catch {
    return true;
  }
}

export async function isCashTakeawayEnabledForQrCode(
  qrCode: string,
): Promise<boolean> {
  if (process.env.OWNER_TAKEAWAY_CASH_ENABLED === "false") {
    return false;
  }
  try {
    const client = getServiceRoleSupabaseClient(10000);
    const { data } = await client
      .from("qr_codes")
      .select("store_id")
      .eq("public_code", qrCode)
      .maybeSingle<{ store_id: string }>();
    if (!data?.store_id) return true;
    return isCashTakeawayEnabledForStore(data.store_id);
  } catch {
    return true;
  }
}

export async function isCashTakeawayEnabledForOrder(
  orderId: string,
): Promise<boolean> {
  if (process.env.OWNER_TAKEAWAY_CASH_ENABLED === "false") {
    return false;
  }
  try {
    const client = getServiceRoleSupabaseClient(10000);
    const { data } = await client
      .from("orders")
      .select("store_id")
      .eq("id", orderId)
      .maybeSingle<{ store_id: string }>();
    if (!data?.store_id) return true;
    return isCashTakeawayEnabledForStore(data.store_id);
  } catch {
    return true;
  }
}

/**
 * Allows a store owner to update display name, branding, station display labels,
 * and station split toggle while preserving platform-managed storeType, status,
 * station keys/keywords, and ordering/table feature flags.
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

  const incomingLogoUrl = parsed.data.branding?.logoUrl;
  if (typeof incomingLogoUrl === "string" && incomingLogoUrl.length > 0) {
    const parsedStorage = extractAnyStoreStoragePath(incomingLogoUrl);
    if (
      parsedStorage &&
      (parsedStorage.storeId !== storeId || parsedStorage.folder !== "branding")
    ) {
      throw new ApiFault("FORBIDDEN");
    }
  }

  let nextStations = current.profileConfig.kitchen.stations;
  if (parsed.data.kitchen?.stations !== undefined) {
    const existingKeys = new Set(
      current.profileConfig.kitchen.stations.map((s) => s.key),
    );
    const patchMap = new Map<
      string,
      { label: string; shortLabel?: string }
    >();
    for (const st of parsed.data.kitchen.stations) {
      if (!existingKeys.has(st.key)) {
        throw new ApiFault("VALIDATION_ERROR");
      }
      patchMap.set(st.key, { label: st.label, shortLabel: st.shortLabel });
    }
    nextStations = current.profileConfig.kitchen.stations.map((st) => {
      const incoming = patchMap.get(st.key);
      if (!incoming) return st;
      return {
        ...st,
        label: incoming.label,
        shortLabel: incoming.shortLabel ?? incoming.label,
      };
    });
  }

  const hasProfileUpdate =
    parsed.data.branding !== undefined ||
    parsed.data.kitchen?.stations !== undefined ||
    parsed.data.features?.enableStationSplit !== undefined;

  const nextProfileConfig = hasProfileUpdate
    ? {
        ...current.profileConfig,
        ...(parsed.data.branding
          ? {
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
          : {}),
        ...(parsed.data.kitchen?.stations !== undefined
          ? {
              kitchen: {
                ...current.profileConfig.kitchen,
                stations: nextStations,
              },
            }
          : {}),
        ...(parsed.data.features?.enableStationSplit !== undefined
          ? {
              features: {
                ...current.profileConfig.features,
                enableStationSplit: parsed.data.features.enableStationSplit,
              },
            }
          : {}),
      }
    : undefined;

  const updatePayload: Record<string, unknown> = {};
  if (parsed.data.name !== undefined) {
    updatePayload.name = parsed.data.name;
  }
  if (nextProfileConfig !== undefined) {
    updatePayload.profile_config = nextProfileConfig;
  }

  const previousLogoPath = extractStoreBrandingStoragePath(
    storeId,
    current.profileConfig.branding.logoUrl,
  );
  const nextLogoUrl = nextProfileConfig?.branding.logoUrl;
  const nextLogoPath =
    parsed.data.branding?.logoUrl !== undefined
      ? extractStoreBrandingStoragePath(storeId, nextLogoUrl ?? null)
      : previousLogoPath;

  const client = getServiceRoleSupabaseClient(15000);
  const { data, error } = await client
    .from("stores")
    .update(updatePayload)
    .eq("id", storeId)
    .select(
      "id, name, timezone, accepting_orders, store_type, status, slug, profile_config",
    )
    .maybeSingle<StoreProfileRow>();

  if (error || !data) {
    if (nextLogoPath && nextLogoPath !== previousLogoPath) {
      await removeUnreferencedStoreBrandingLogo(storeId, nextLogoPath).catch(
        () => undefined,
      );
    }
    if (error) {
      if (error.code === "23514" || error.code === "22023") {
        throw new ApiFault("VALIDATION_ERROR");
      }
      throw new ApiFault("INTERNAL_ERROR");
    }
    throw new ApiFault("RESOURCE_NOT_FOUND");
  }

  if (
    parsed.data.branding?.logoUrl !== undefined &&
    previousLogoPath &&
    previousLogoPath !== nextLogoPath
  ) {
    await removeUnreferencedStoreBrandingLogo(storeId, previousLogoPath).catch(
      () => undefined,
    );
  }

  return toStoreRuntimeRecord(data);
}
