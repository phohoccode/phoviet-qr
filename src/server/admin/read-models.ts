import "server-only";

import {
  listStoreTypePresets,
  normalizeStoreType,
  resolveStoreProfileConfig,
} from "@/lib/stores/presets";
import { resourceId } from "@/lib/validations/table-sessions";
import { ApiFault, validate } from "@/server/security/api";
import { getStorePayosSummaryMap } from "@/server/payments/store-configs";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";
import type {
  AdminAuditLogItem,
  AdminKdsDeviceSummary,
  AdminOverviewPayload,
  AdminStorePayosConfigSummary,
  AdminStoreSummary,
} from "@/types/contracts/admin";
import type { StoreStatus } from "@/types/contracts/store-profile";
import { resolveAuthUserEmailMap } from "./auth-users";

export interface StoreDbRow {
  id: string;
  name: string;
  slug: string | null;
  store_type: string;
  status: StoreStatus;
  timezone: string;
  accepting_orders: boolean;
  profile_config: unknown;
  created_at: string;
  updated_at: string;
}

export interface OwnerMemberDbRow {
  store_id: string;
  auth_user_id: string;
  created_at: string;
}

export interface KdsDeviceDbRow {
  auth_user_id: string;
  store_id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface AuditLogDbRow {
  id: string;
  admin_user_id: string;
  action: string;
  target_store_id: string | null;
  target_user_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export function buildStoreSummary(
  row: StoreDbRow,
  ownersByStore: Map<string, OwnerMemberDbRow>,
  kdsByStore: Map<string, KdsDeviceDbRow[]>,
  tableCounts: Map<string, number>,
  itemCounts: Map<string, number>,
  orderCounts: Map<string, number>,
  emailById: Map<string, string>,
  payosByStore: Map<string, AdminStorePayosConfigSummary>,
): AdminStoreSummary {
  const storeType = normalizeStoreType(row.store_type);
  const ownerRow = ownersByStore.get(row.id) ?? null;
  const kdsRows = kdsByStore.get(row.id) ?? [];
  const nowMs = Date.now();
  const payosConfig: AdminStorePayosConfigSummary = payosByStore.get(row.id) ?? {
    configured: false,
    source: "none",
    enabled: false,
    clientIdMasked: null,
    accountNumberMasked: null,
    returnOrigin: null,
    updatedAt: null,
    hasDbRecord: false,
  };

  const kdsDevices: AdminKdsDeviceSummary[] = kdsRows.map((d) => {
    const active =
      d.revoked_at === null &&
      Number.isFinite(Date.parse(d.expires_at)) &&
      Date.parse(d.expires_at) > nowMs;
    return {
      authUserId: d.auth_user_id,
      email: emailById.get(d.auth_user_id) ?? null,
      createdAt: d.created_at,
      expiresAt: d.expires_at,
      revokedAt: d.revoked_at,
      active,
    };
  });

  return {
    id: row.id,
    name: row.name,
    slug: row.slug ?? null,
    storeType,
    status: row.status === "suspended" ? "suspended" : "active",
    timezone: row.timezone || "Asia/Ho_Chi_Minh",
    acceptingOrders: Boolean(row.accepting_orders),
    payosConfigured: payosConfig.configured,
    payosConfig,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    profileConfig: resolveStoreProfileConfig(storeType, row.profile_config),
    owner: ownerRow
      ? {
          authUserId: ownerRow.auth_user_id,
          email: emailById.get(ownerRow.auth_user_id) ?? null,
          assignedAt: ownerRow.created_at,
        }
      : null,
    kdsDevices,
    stats: {
      tablesCount: tableCounts.get(row.id) ?? 0,
      menuItemsCount: itemCounts.get(row.id) ?? 0,
      ordersCount: orderCounts.get(row.id) ?? 0,
      activeKdsCount: kdsDevices.filter((d) => d.active).length,
    },
  };
}

export async function getAdminStoreSummary(
  storeId: string,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const client = getServiceRoleSupabaseClient(15000);

  const [storeRes, ownerRes, kdsRes, tablesRes, itemsRes, ordersRes] =
    await Promise.all([
      client
        .from("stores")
        .select(
          "id, name, slug, store_type, status, timezone, accepting_orders, profile_config, created_at, updated_at",
        )
        .eq("id", id)
        .maybeSingle<StoreDbRow>(),
      client
        .from("owner_members")
        .select("store_id, auth_user_id, created_at")
        .eq("store_id", id)
        .returns<OwnerMemberDbRow[]>(),
      client
        .from("kds_devices")
        .select("auth_user_id, store_id, created_at, expires_at, revoked_at")
        .eq("store_id", id)
        .order("created_at", { ascending: false })
        .returns<KdsDeviceDbRow[]>(),
      client
        .from("dining_tables")
        .select("id", { count: "exact", head: true })
        .eq("store_id", id)
        .is("archived_at", null),
      client
        .from("menu_items")
        .select("id", { count: "exact", head: true })
        .eq("store_id", id)
        .is("archived_at", null),
      client
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("store_id", id),
    ]);

  if (storeRes.error) throw new ApiFault("INTERNAL_ERROR");
  if (!storeRes.data) throw new ApiFault("RESOURCE_NOT_FOUND");
  if (
    ownerRes.error ||
    kdsRes.error ||
    tablesRes.error ||
    itemsRes.error ||
    ordersRes.error
  ) {
    throw new ApiFault("INTERNAL_ERROR");
  }

  const [emailById, payosByStore] = await Promise.all([
    resolveAuthUserEmailMap(client, [
      ...(ownerRes.data ?? []).map((row) => row.auth_user_id),
      ...(kdsRes.data ?? []).map((row) => row.auth_user_id),
    ]),
    getStorePayosSummaryMap([id]),
  ]);

  const ownersByStore = new Map<string, OwnerMemberDbRow>();
  if (ownerRes.data[0]) ownersByStore.set(id, ownerRes.data[0]);
  const kdsByStore = new Map<string, KdsDeviceDbRow[]>();
  kdsByStore.set(id, kdsRes.data ?? []);

  return buildStoreSummary(
    storeRes.data,
    ownersByStore,
    kdsByStore,
    new Map([[id, tablesRes.count ?? 0]]),
    new Map([[id, itemsRes.count ?? 0]]),
    new Map([[id, ordersRes.count ?? 0]]),
    emailById,
    payosByStore,
  );
}

export async function listAdminOverview(): Promise<AdminOverviewPayload> {
  const client = getServiceRoleSupabaseClient(15000);

  const [storesRes, ownersRes, kdsRes, statsRes, auditRes] = await Promise.all([
    client
      .from("stores")
      .select(
        "id, name, slug, store_type, status, timezone, accepting_orders, profile_config, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
      .returns<StoreDbRow[]>(),
    client
      .from("owner_members")
      .select("store_id, auth_user_id, created_at")
      .returns<OwnerMemberDbRow[]>(),
    client
      .from("kds_devices")
      .select("auth_user_id, store_id, created_at, expires_at, revoked_at")
      .order("created_at", { ascending: false })
      .returns<KdsDeviceDbRow[]>(),
    client.rpc("admin_store_stats_summary"),
    client
      .from("admin_audit_logs")
      .select(
        "id, admin_user_id, action, target_store_id, target_user_id, metadata, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(30)
      .returns<AuditLogDbRow[]>(),
  ]);

  if (
    storesRes.error ||
    ownersRes.error ||
    kdsRes.error ||
    statsRes.error ||
    auditRes.error
  ) {
    throw new ApiFault("INTERNAL_ERROR");
  }

  const [emailById, payosByStore] = await Promise.all([
    resolveAuthUserEmailMap(client, [
      ...(ownersRes.data ?? []).map((row) => row.auth_user_id),
      ...(kdsRes.data ?? []).map((row) => row.auth_user_id),
      ...(auditRes.data ?? []).map((row) => row.admin_user_id),
    ]),
    getStorePayosSummaryMap((storesRes.data ?? []).map((row) => row.id)),
  ]);

  const ownersByStore = new Map<string, OwnerMemberDbRow>();
  for (const row of ownersRes.data ?? []) {
    if (!ownersByStore.has(row.store_id)) {
      ownersByStore.set(row.store_id, row);
    }
  }

  const kdsByStore = new Map<string, KdsDeviceDbRow[]>();
  for (const row of kdsRes.data ?? []) {
    const arr = kdsByStore.get(row.store_id) ?? [];
    arr.push(row);
    kdsByStore.set(row.store_id, arr);
  }

  const tableCounts = new Map<string, number>();
  const itemCounts = new Map<string, number>();
  const orderCounts = new Map<string, number>();
  const statsRows = (statsRes.data ?? []) as Array<{
    store_id: string;
    tables_count: number | string;
    menu_items_count: number | string;
    orders_count: number | string;
  }>;
  for (const row of statsRows) {
    tableCounts.set(row.store_id, Number(row.tables_count ?? 0));
    itemCounts.set(row.store_id, Number(row.menu_items_count ?? 0));
    orderCounts.set(row.store_id, Number(row.orders_count ?? 0));
  }

  const storeNameById = new Map(
    (storesRes.data ?? []).map((s) => [s.id, s.name]),
  );

  const stores = (storesRes.data ?? []).map((row) =>
    buildStoreSummary(
      row,
      ownersByStore,
      kdsByStore,
      tableCounts,
      itemCounts,
      orderCounts,
      emailById,
      payosByStore,
    ),
  );

  const auditLogs: AdminAuditLogItem[] = (auditRes.data ?? []).map((row) => ({
    id: row.id,
    adminUserId: row.admin_user_id,
    adminEmail: emailById.get(row.admin_user_id) ?? null,
    action: row.action,
    targetStoreId: row.target_store_id,
    targetStoreName: row.target_store_id
      ? (storeNameById.get(row.target_store_id) ?? null)
      : null,
    targetUserId: row.target_user_id,
    metadata:
      row.metadata && typeof row.metadata === "object" ? row.metadata : {},
    createdAt: row.created_at,
  }));

  const storeTypes = listStoreTypePresets().map((preset) => ({
    type: preset.type,
    label: preset.label,
    description: preset.description,
    defaultProfile: preset.defaultProfile,
  }));

  return { stores, auditLogs, storeTypes };
}
