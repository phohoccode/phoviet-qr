import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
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
  upsertStorePayosConfig,
} from "@/server/payments/store-configs";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";
import type { AdminStoreSummary } from "@/types/contracts/admin";
import type { StoreProfileOverride } from "@/types/contracts/store-profile";
import {
  assertNotPlatformAdmin,
  getOrCreateAuthUser,
  recordAdminAuditLog,
} from "./auth-users";
import {
  getAdminStoreSummary,
  listAdminOverview,
  type StoreDbRow,
} from "./read-models";

export { getAdminStoreSummary, listAdminOverview };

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

  if (
    input.slug !== undefined &&
    input.slug !== null &&
    input.slug !== existing.slug
  ) {
    const { data: slugTaken, error: slugErr } = await client
      .from("stores")
      .select("id")
      .eq("slug", input.slug)
      .neq("id", id)
      .maybeSingle();
    if (slugErr) throw new ApiFault("INTERNAL_ERROR");
    if (slugTaken) throw new ApiFault("DUPLICATE_REQUEST_CONFLICT");
  }

  const nextStoreType = normalizeStoreType(
    input.storeType ?? existing.store_type,
  );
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
