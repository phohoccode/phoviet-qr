import "server-only";

import {
  normalizeStoreType,
  resolveStoreProfileConfig,
} from "@/lib/stores/presets";
import { storeStatusSchema } from "@/lib/validations/store-profile";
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
