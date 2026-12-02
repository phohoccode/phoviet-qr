import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  listStoreTypePresets,
  normalizeStoreType,
  resolveStoreProfileConfig,
} from "@/lib/stores/presets";
import {
  assignStoreOwnerInput,
  createStoreAdminInput,
  manageStoreKdsInput,
  provisionStoreKdsInput,
  seedPresetAdminInput,
  updateStoreAdminInput,
  upsertStorePayosInput,
  type AssignStoreOwnerInput,
  type CreateStoreAdminInput,
  type ManageStoreKdsInput,
  type ProvisionStoreKdsInput,
  type SeedPresetAdminInput,
  type UpdateStoreAdminInput,
  type UpsertStorePayosInput,
} from "@/lib/validations/admin";
import { resourceId } from "@/lib/validations/table-sessions";
import type { PlatformAdminContext } from "@/server/auth/verify-platform-admin";
import { ApiFault, validate } from "@/server/security/api";
import {
  seedStoreFromPreset,
  type SeedStorePresetResult,
} from "@/server/stores/seed-preset";
import {
  deleteStorePayosConfig,
  getStorePayosSummaryMap,
  upsertStorePayosConfig,
} from "@/server/payments/store-configs";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";
import type {
  AdminAuditLogItem,
  AdminKdsDeviceSummary,
  AdminOverviewPayload,
  AdminStorePayosConfigSummary,
  AdminStoreSummary,
} from "@/types/contracts/admin";
import type {
  StoreProfileOverride,
  StoreStatus,
} from "@/types/contracts/store-profile";

interface StoreDbRow {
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

interface OwnerMemberDbRow {
  store_id: string;
  auth_user_id: string;
  created_at: string;
}

interface KdsDeviceDbRow {
  auth_user_id: string;
  store_id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

interface AuditLogDbRow {
  id: string;
  admin_user_id: string;
  action: string;
  target_store_id: string | null;
  target_user_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

function mergeProfileOverride(
  existingRaw: unknown,
  patch: StoreProfileOverride | undefined,
): Record<string, unknown> {
  const current =
    existingRaw && typeof existingRaw === "object" && !Array.isArray(existingRaw)
      ? (existingRaw as StoreProfileOverride)
      : {};
  if (!patch) return current as Record<string, unknown>;

  const next: StoreProfileOverride = { ...current };
  if (patch.branding) {
    next.branding = { ...(current.branding ?? {}), ...patch.branding };
  }
  if (patch.kitchen) {
    next.kitchen = { ...(current.kitchen ?? {}), ...patch.kitchen };
  }
  if (patch.features) {
    next.features = { ...(current.features ?? {}), ...patch.features };
  }
  return next as Record<string, unknown>;
}

async function resolveAuthUserEmailMap(
  client: SupabaseClient,
  userIds: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id))),
  );
  const emailById = new Map<string, string>();
  const concurrency = 8;
  for (let i = 0; i < uniqueIds.length; i += concurrency) {
    const batch = uniqueIds.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map((id) =>
        client.auth.admin.getUserById(id).catch(() => null),
      ),
    );
    for (const res of results) {
      const user = res?.data?.user;
      if (user?.id && user.email) {
        emailById.set(user.id, user.email.toLowerCase());
      }
    }
  }
  return emailById;
}

async function findAuthUserByEmail(
  client: SupabaseClient,
  email: string,
): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  const { data: userId, error: rpcErr } = await client.rpc(
    "admin_find_auth_user_id_by_email",
    { p_email: normalized },
  );
  if (rpcErr) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  if (!userId || typeof userId !== "string") {
    return null;
  }
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return data.user ?? null;
}

async function getOrCreateAuthUser(
  client: SupabaseClient,
  options: {
    email: string;
    password?: string;
    appMetadata?: Record<string, unknown>;
    requirePasswordForNew?: boolean;
  },
): Promise<{ user: User; created: boolean }> {
  const existing = await findAuthUserByEmail(client, options.email);
  if (existing) {
    if (options.password || options.appMetadata) {
      const mergedAppMetadata = options.appMetadata
        ? { ...(existing.app_metadata ?? {}), ...options.appMetadata }
        : undefined;
      const { data, error } = await client.auth.admin.updateUserById(
        existing.id,
        {
          ...(options.password ? { password: options.password } : {}),
          ...(mergedAppMetadata ? { app_metadata: mergedAppMetadata } : {}),
          email_confirm: true,
        },
      );
      if (error || !data.user) {
        throw new ApiFault("INTERNAL_ERROR");
      }
      return { user: data.user, created: false };
    }
    return { user: existing, created: false };
  }

  if (!options.password) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const { data, error } = await client.auth.admin.createUser({
    email: options.email,
    password: options.password,
    email_confirm: true,
    ...(options.appMetadata ? { app_metadata: options.appMetadata } : {}),
  });

  if (error || !data.user) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return { user: data.user, created: true };
}

async function assertNotPlatformAdmin(
  client: SupabaseClient,
  userId: string,
): Promise<void> {
  const { data, error } = await client
    .from("platform_admins")
    .select("auth_user_id")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (error) throw new ApiFault("INTERNAL_ERROR");
  if (data) throw new ApiFault("INVALID_STATE_TRANSITION");
}

async function recordAdminAuditLog(
  client: SupabaseClient,
  entry: {
    adminUserId: string;
    action: string;
    targetStoreId?: string | null;
    targetUserId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await client.from("admin_audit_logs").insert({
    admin_user_id: entry.adminUserId,
    action: entry.action,
    target_store_id: entry.targetStoreId ?? null,
    target_user_id: entry.targetUserId ?? null,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
}

function buildStoreSummary(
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
      d.revoked_at === null && Number.isFinite(Date.parse(d.expires_at)) && Date.parse(d.expires_at) > nowMs;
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
  if (ownerRes.error || kdsRes.error || tablesRes.error || itemsRes.error || ordersRes.error) {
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

  const [
    storesRes,
    ownersRes,
    kdsRes,
    statsRes,
    auditRes,
  ] = await Promise.all([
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

interface ProvisionedAuthResult {
  userId: string;
  created: boolean;
}

async function assignOwnerInternal(
  client: SupabaseClient,
  storeId: string,
  input: AssignStoreOwnerInput,
): Promise<ProvisionedAuthResult> {
  const { user, created } = await getOrCreateAuthUser(client, {
    email: input.email,
    password: input.password,
    requirePasswordForNew: true,
  });

  await assertNotPlatformAdmin(client, user.id);

  const { data: kdsConflict, error: kdsErr } = await client
    .from("kds_devices")
    .select("auth_user_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (kdsErr) throw new ApiFault("INTERNAL_ERROR");
  if (kdsConflict) throw new ApiFault("INVALID_STATE_TRANSITION");

  const { data: existingMembership, error: memErr } = await client
    .from("owner_members")
    .select("store_id, auth_user_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (memErr) throw new ApiFault("INTERNAL_ERROR");
  if (existingMembership && existingMembership.store_id !== storeId) {
    throw new ApiFault("INVALID_STATE_TRANSITION");
  }

  // Enforce 1 store = 1 owner by replacing any previous owner for this store.
  const { error: deleteErr } = await client
    .from("owner_members")
    .delete()
    .eq("store_id", storeId)
    .neq("auth_user_id", user.id);
  if (deleteErr) throw new ApiFault("INTERNAL_ERROR");

  if (!existingMembership) {
    const { error: insertErr } = await client.from("owner_members").insert({
      store_id: storeId,
      auth_user_id: user.id,
      role: "owner",
    });
    if (insertErr) throw new ApiFault("INTERNAL_ERROR");
  }

  return { userId: user.id, created };
}

async function provisionKdsInternal(
  client: SupabaseClient,
  storeId: string,
  input: ProvisionStoreKdsInput,
): Promise<ProvisionedAuthResult> {
  const { user, created } = await getOrCreateAuthUser(client, {
    email: input.email,
    password: input.password,
    appMetadata: { qr_kds_bootstrap_store_id: storeId },
    requirePasswordForNew: true,
  });

  await assertNotPlatformAdmin(client, user.id);

  const { data: ownerConflict, error: ownerErr } = await client
    .from("owner_members")
    .select("auth_user_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (ownerErr) throw new ApiFault("INTERNAL_ERROR");
  if (ownerConflict) throw new ApiFault("INVALID_STATE_TRANSITION");

  const { data: existingDevice, error: devErr } = await client
    .from("kds_devices")
    .select("auth_user_id, store_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (devErr) throw new ApiFault("INTERNAL_ERROR");
  if (existingDevice && existingDevice.store_id !== storeId) {
    throw new ApiFault("INVALID_STATE_TRANSITION");
  }

  const expiresAt = new Date(
    Date.now() + input.ttlDays * 24 * 60 * 60 * 1000,
  ).toISOString();

  if (existingDevice) {
    const { error: updErr } = await client
      .from("kds_devices")
      .update({ expires_at: expiresAt, revoked_at: null })
      .eq("auth_user_id", user.id)
      .eq("store_id", storeId);
    if (updErr) throw new ApiFault("INTERNAL_ERROR");
  } else {
    const { error: insErr } = await client.from("kds_devices").insert({
      auth_user_id: user.id,
      store_id: storeId,
      expires_at: expiresAt,
    });
    if (insErr) throw new ApiFault("INTERNAL_ERROR");
  }

  return { userId: user.id, created };
}

export async function createAdminStore(
  admin: PlatformAdminContext,
  rawInput: CreateStoreAdminInput,
): Promise<{ store: AdminStoreSummary; seedSummary: SeedStorePresetResult | null }> {
  const input = validate(createStoreAdminInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  if (input.owner && input.kds && input.owner.email === input.kds.email) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  if (input.slug) {
    const { data: slugTaken, error: slugErr } = await client
      .from("stores")
      .select("id")
      .eq("slug", input.slug)
      .maybeSingle();
    if (slugErr) throw new ApiFault("INTERNAL_ERROR");
    if (slugTaken) throw new ApiFault("DUPLICATE_REQUEST_CONFLICT");
  }

  const resolvedProfile = resolveStoreProfileConfig(
    input.storeType,
    input.profileOverride,
  );

  const { data: createdStore, error: storeErr } = await client
    .from("stores")
    .insert({
      name: input.name,
      slug: input.slug ?? null,
      store_type: input.storeType,
      status: "active",
      accepting_orders: true,
      accept_dine_in: resolvedProfile.features.enableDineIn,
      accept_takeaway: resolvedProfile.features.enableTakeaway,
      profile_config: (input.profileOverride ?? {}) as Record<string, unknown>,
    })
    .select("id")
    .single<{ id: string }>();

  if (storeErr || !createdStore) {
    if (storeErr?.code === "23505") {
      throw new ApiFault("DUPLICATE_REQUEST_CONFLICT");
    }
    throw new ApiFault("INTERNAL_ERROR");
  }

  const storeId = createdStore.id;
  let ownerUserId: string | null = null;
  let kdsUserId: string | null = null;
  const createdAuthUserIds: string[] = [];
  let seedSummary: SeedStorePresetResult | null = null;

  try {
    if (input.owner) {
      const ownerRes = await assignOwnerInternal(client, storeId, input.owner);
      ownerUserId = ownerRes.userId;
      if (ownerRes.created) createdAuthUserIds.push(ownerRes.userId);
    }

    if (input.seedSampleTables || input.seedSampleMenu) {
      seedSummary = await seedStoreFromPreset({
        storeId,
        storeType: input.storeType,
        seedSampleTables: input.seedSampleTables,
        seedSampleMenu: input.seedSampleMenu,
      });
    }

    if (input.kds) {
      const kdsRes = await provisionKdsInternal(client, storeId, input.kds);
      kdsUserId = kdsRes.userId;
      if (kdsRes.created) createdAuthUserIds.push(kdsRes.userId);
    }
  } catch (error) {
    // Best-effort atomic rollback of newly created store, seeded rows, and newly provisioned Auth users
    try {
      await client.rpc("admin_rollback_unprovisioned_store", {
        p_store_id: storeId,
      });
    } catch {
      // Preserve original failure even if child cleanup partially fails
    }
    for (const authUid of createdAuthUserIds) {
      try {
        await client.auth.admin.deleteUser(authUid);
      } catch {
        // Best-effort Auth user rollback
      }
    }
    throw error;
  }

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.created",
    targetStoreId: storeId,
    targetUserId: ownerUserId,
    metadata: {
      storeType: input.storeType,
      name: input.name,
      hasOwner: Boolean(ownerUserId),
      hasKds: Boolean(kdsUserId),
      seedSummary,
    },
  });

  return {
    store: await getAdminStoreSummary(storeId),
    seedSummary,
  };
}

export async function updateAdminStore(
  admin: PlatformAdminContext,
  storeId: string,
  rawInput: UpdateStoreAdminInput,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const input = validate(updateStoreAdminInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: existing, error: fetchErr } = await client
    .from("stores")
    .select(
      "id, name, slug, store_type, status, timezone, accepting_orders, profile_config, created_at, updated_at",
    )
    .eq("id", id)
    .maybeSingle<StoreDbRow>();

  if (fetchErr) throw new ApiFault("INTERNAL_ERROR");
  if (!existing) throw new ApiFault("RESOURCE_NOT_FOUND");

  if (input.slug !== undefined && input.slug !== null && input.slug !== existing.slug) {
    const { data: slugTaken, error: slugErr } = await client
      .from("stores")
      .select("id")
      .eq("slug", input.slug)
      .neq("id", id)
      .maybeSingle();
    if (slugErr) throw new ApiFault("INTERNAL_ERROR");
    if (slugTaken) throw new ApiFault("DUPLICATE_REQUEST_CONFLICT");
  }

  const nextStoreType = normalizeStoreType(input.storeType ?? existing.store_type);
  const nextProfileConfig = input.resetProfileToPreset
    ? ((input.profileConfig ?? {}) as Record<string, unknown>)
    : mergeProfileOverride(existing.profile_config, input.profileConfig);
  const resolvedNextProfile = resolveStoreProfileConfig(
    nextStoreType,
    nextProfileConfig,
  );

  const nextStatus = input.status ?? existing.status;
  if (nextStatus === "suspended" && input.acceptingOrders === true) {
    throw new ApiFault("VALIDATION_ERROR");
  }
  const nextAcceptingOrders =
    nextStatus === "suspended"
      ? false
      : input.acceptingOrders !== undefined
        ? input.acceptingOrders
        : existing.accepting_orders;

  const shouldSyncDineIn =
    input.resetProfileToPreset ||
    input.profileConfig?.features?.enableDineIn !== undefined;
  const shouldSyncTakeaway =
    input.resetProfileToPreset ||
    input.profileConfig?.features?.enableTakeaway !== undefined;

  const { error: updateErr } = await client
    .from("stores")
    .update({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.storeType !== undefined ? { store_type: input.storeType } : {}),
      ...(input.status !== undefined ? { status: nextStatus } : {}),
      accepting_orders: nextAcceptingOrders,
      ...(shouldSyncDineIn
        ? { accept_dine_in: resolvedNextProfile.features.enableDineIn }
        : {}),
      ...(shouldSyncTakeaway
        ? { accept_takeaway: resolvedNextProfile.features.enableTakeaway }
        : {}),
      ...(input.profileConfig !== undefined || input.resetProfileToPreset
        ? { profile_config: nextProfileConfig }
        : {}),
    })
    .eq("id", id);

  if (updateErr) {
    if (updateErr.code === "23505") {
      throw new ApiFault("DUPLICATE_REQUEST_CONFLICT");
    }
    throw new ApiFault("INTERNAL_ERROR");
  }

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.updated",
    targetStoreId: id,
    metadata: {
      changedFields: Object.keys(input),
      storeType: input.storeType ?? existing.store_type,
      status: nextStatus,
    },
  });

  return getAdminStoreSummary(id);
}

export async function assignStoreOwnerByAdmin(
  admin: PlatformAdminContext,
  storeId: string,
  rawInput: AssignStoreOwnerInput,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const input = validate(assignStoreOwnerInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: storeRow, error: storeErr } = await client
    .from("stores")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (storeErr) throw new ApiFault("INTERNAL_ERROR");
  if (!storeRow) throw new ApiFault("RESOURCE_NOT_FOUND");

  const { userId: ownerUserId } = await assignOwnerInternal(client, id, input);

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.owner_assigned",
    targetStoreId: id,
    targetUserId: ownerUserId,
    metadata: { email: input.email },
  });

  return getAdminStoreSummary(id);
}

export async function provisionStoreKdsByAdmin(
  admin: PlatformAdminContext,
  storeId: string,
  rawInput: ProvisionStoreKdsInput,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const input = validate(provisionStoreKdsInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: storeRow, error: storeErr } = await client
    .from("stores")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (storeErr) throw new ApiFault("INTERNAL_ERROR");
  if (!storeRow) throw new ApiFault("RESOURCE_NOT_FOUND");

  const { userId: kdsUserId } = await provisionKdsInternal(client, id, input);

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.kds_provisioned",
    targetStoreId: id,
    targetUserId: kdsUserId,
    metadata: { email: input.email, ttlDays: input.ttlDays },
  });

  return getAdminStoreSummary(id);
}

export async function manageStoreKdsDeviceByAdmin(
  admin: PlatformAdminContext,
  storeId: string,
  rawInput: ManageStoreKdsInput,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const input = validate(manageStoreKdsInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: device, error: devErr } = await client
    .from("kds_devices")
    .select("auth_user_id, store_id")
    .eq("store_id", id)
    .eq("auth_user_id", input.authUserId)
    .maybeSingle();
  if (devErr) throw new ApiFault("INTERNAL_ERROR");
  if (!device) throw new ApiFault("RESOURCE_NOT_FOUND");

  if (input.action === "revoke") {
    const { error: updErr } = await client
      .from("kds_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("store_id", id)
      .eq("auth_user_id", input.authUserId);
    if (updErr) throw new ApiFault("INTERNAL_ERROR");
  } else {
    const ttlDays = input.ttlDays ?? 30;
    const expiresAt = new Date(
      Date.now() + ttlDays * 24 * 60 * 60 * 1000,
    ).toISOString();
    const { error: updErr } = await client
      .from("kds_devices")
      .update({ revoked_at: null, expires_at: expiresAt })
      .eq("store_id", id)
      .eq("auth_user_id", input.authUserId);
    if (updErr) throw new ApiFault("INTERNAL_ERROR");
  }

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action:
      input.action === "revoke" ? "store.kds_revoked" : "store.kds_renewed",
    targetStoreId: id,
    targetUserId: input.authUserId,
    metadata:
      input.action === "renew" ? { ttlDays: input.ttlDays ?? 30 } : {},
  });

  return getAdminStoreSummary(id);
}

export async function seedStorePresetByAdmin(
  admin: PlatformAdminContext,
  storeId: string,
  rawInput: SeedPresetAdminInput,
): Promise<{ store: AdminStoreSummary; summary: SeedStorePresetResult }> {
  const id = validate(resourceId, storeId);
  const input = validate(seedPresetAdminInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: storeRow, error: storeErr } = await client
    .from("stores")
    .select("id, store_type")
    .eq("id", id)
    .maybeSingle<{ id: string; store_type: string }>();
  if (storeErr) throw new ApiFault("INTERNAL_ERROR");
  if (!storeRow) throw new ApiFault("RESOURCE_NOT_FOUND");

  const storeType = input.storeType ?? normalizeStoreType(storeRow.store_type);
  const summary = await seedStoreFromPreset({
    storeId: id,
    storeType,
    seedSampleTables: input.seedSampleTables,
    seedSampleMenu: input.seedSampleMenu,
  });

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.preset_seeded",
    targetStoreId: id,
    metadata: { storeType, summary },
  });

  return {
    store: await getAdminStoreSummary(id),
    summary,
  };
}

export async function upsertStorePayosByAdmin(
  admin: PlatformAdminContext,
  storeId: string,
  rawInput: UpsertStorePayosInput,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const input = validate(upsertStorePayosInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: storeRow, error: storeErr } = await client
    .from("stores")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (storeErr) throw new ApiFault("INTERNAL_ERROR");
  if (!storeRow) throw new ApiFault("RESOURCE_NOT_FOUND");

  const summary = await upsertStorePayosConfig(id, input, admin.authUserId);

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.payos_updated",
    targetStoreId: id,
    metadata: {
      enabled: summary.enabled,
      accountNumberMasked: summary.accountNumberMasked,
      clientIdMasked: summary.clientIdMasked,
      returnOrigin: summary.returnOrigin,
    },
  });

  return getAdminStoreSummary(id);
}

export async function deleteStorePayosByAdmin(
  admin: PlatformAdminContext,
  storeId: string,
): Promise<AdminStoreSummary> {
  const id = validate(resourceId, storeId);
  const client = getServiceRoleSupabaseClient(15000);

  const { data: storeRow, error: storeErr } = await client
    .from("stores")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (storeErr) throw new ApiFault("INTERNAL_ERROR");
  if (!storeRow) throw new ApiFault("RESOURCE_NOT_FOUND");

  await deleteStorePayosConfig(id);

  await recordAdminAuditLog(client, {
    adminUserId: admin.authUserId,
    action: "store.payos_deleted",
    targetStoreId: id,
    metadata: {},
  });

  return getAdminStoreSummary(id);
}
