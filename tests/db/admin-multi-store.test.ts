/** Real local PostgreSQL + Auth + RLS integration test for Phase 2 Super Admin. */
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { PayOS } from "@payos/node";

const transport = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  redirect: (path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...transport.jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => {
      transport.jar.set(name, value);
    },
  }),
}));

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: transport.redirect,
}));

import {
  assignStoreOwnerByAdmin,
  createAdminStore,
  deleteStorePayosByAdmin,
  listAdminOverview,
  manageStoreKdsDeviceByAdmin,
  provisionStoreKdsByAdmin,
  seedStorePresetByAdmin,
  updateAdminStore,
  upsertStorePayosByAdmin,
} from "../../src/server/admin/service";
import { PayosGateway } from "../../src/server/payments/payos";
import {
  resolveAllPaymentConfigs,
  resolvePaymentConfigForStore,
  resolvePaymentConfigsForWebhook,
} from "../../src/server/payments/store-configs";
import { signInPlatformAdminAction } from "../../src/features/admin/auth-actions";
import { getCurrentPlatformAdmin } from "../../src/server/auth/require-platform-admin";

const status = JSON.parse(
  execFileSync(
    process.execPath,
    [
      "node_modules/supabase/dist/supabase.js",
      "--workdir",
      resolve(process.cwd()),
      "status",
      "-o",
      "json",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ),
) as Record<string, string>;

if (status.API_URL !== "http://127.0.0.1:15421") {
  throw new Error("Refusing non-isolated API URL");
}

const container = "supabase_db_qr-ordering-p1c02-local";
const sql = (input: string) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      container,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
    ],
    { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();

const publicKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
const sbAdmin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const createdUserIds: string[] = [];
const createdStoreIds: string[] = [];
const adminPassword = `Adm!${randomUUID()}`;
const adminEmail = `adm-${randomUUID()}@example.invalid`;
let adminUserId = "";

beforeAll(async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publicKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = status.SERVICE_ROLE_KEY;

  const created = await sbAdmin.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    throw new Error("Failed to create test platform admin user");
  }
  adminUserId = created.data.user.id;
  createdUserIds.push(adminUserId);

  sql(
    `insert into public.platform_admins (auth_user_id, label, active) values ('${adminUserId}', 'Test Boss', true);`,
  );
});

afterAll(async () => {
  for (const sid of createdStoreIds) {
    sql(`
      begin;
      set local session_replication_role = replica;
      delete from public.admin_audit_logs where target_store_id = '${sid}';
      delete from public.kds_devices where store_id = '${sid}';
      delete from public.owner_members where store_id = '${sid}';
      delete from public.qr_codes where store_id = '${sid}';
      delete from public.dining_tables where store_id = '${sid}';
      delete from public.menu_item_options where store_id = '${sid}';
      delete from public.menu_item_variants where store_id = '${sid}';
      delete from public.menu_items where store_id = '${sid}';
      delete from public.menu_categories where store_id = '${sid}';
      delete from public.stores where id = '${sid}';
      commit;
    `);
  }
  if (adminUserId) {
    sql(`
      begin;
      delete from public.admin_audit_logs where admin_user_id = '${adminUserId}';
      delete from public.platform_admins where auth_user_id = '${adminUserId}';
      commit;
    `);
  }
  for (const uid of createdUserIds) {
    await sbAdmin.auth.admin.deleteUser(uid).catch(() => {});
  }
});

describe("Phase 2 Super Admin real DB & Auth lifecycle", () => {
  it("authenticates platform admin via signInPlatformAdminAction and reads session", async () => {
    const fd = new FormData();
    fd.set("email", adminEmail);
    fd.set("password", adminPassword);

    await expect(
      signInPlatformAdminAction({ status: "idle" }, fd),
    ).rejects.toThrow("NEXT_REDIRECT:/admin");

    const current = await getCurrentPlatformAdmin();
    expect(current).toEqual({
      authUserId: adminUserId,
      label: "Test Boss",
    });
  });

  it("creates store by storeType with preset seed, owner, KDS, updates & revokes", async () => {
    const ownerEmail = `own-${randomUUID()}@example.invalid`;
    const secondOwnerEmail = `own2-${randomUUID()}@example.invalid`;
    const kdsEmail = `kds-${randomUUID()}@example.invalid`;
    const slug = `cafe-${randomUUID().slice(0, 8)}`;

    const created = await createAdminStore(
      { authUserId: adminUserId, label: "Test Boss" },
      {
        name: "Cafe Test Multi-Store",
        slug,
        storeType: "cafe_tea",
        seedSampleTables: true,
        seedSampleMenu: true,
        owner: { email: ownerEmail, password: "OwnerPassword123!" },
        kds: { email: kdsEmail, password: "KdsPassword12345!", ttlDays: 30 },
      },
    );

    createdStoreIds.push(created.store.id);
    if (created.store.owner?.authUserId) {
      createdUserIds.push(created.store.owner.authUserId);
    }
    for (const d of created.store.kdsDevices) {
      createdUserIds.push(d.authUserId);
    }

    expect(created.store.storeType).toBe("cafe_tea");
    expect(created.store.owner?.email).toBe(ownerEmail);
    expect(created.store.stats.tablesCount).toBe(4);
    expect(created.store.stats.menuItemsCount).toBe(5);
    expect(created.store.stats.activeKdsCount).toBe(1);
    expect(created.seedSummary?.categoriesCreated).toBe(3);

    // Check category stations in real PostgreSQL
    const stations = sql(
      `select string_agg(distinct station, ',' order by station) from public.menu_categories where store_id = '${created.store.id}';`,
    );
    expect(stations).toBe("bar,pastry");

    // Suspend store and verify acceptingOrders flips to false
    const suspended = await updateAdminStore(
      { authUserId: adminUserId, label: "Test Boss" },
      created.store.id,
      { status: "suspended" },
    );
    expect(suspended.status).toBe("suspended");
    expect(suspended.acceptingOrders).toBe(false);

    // Admin cannot keep acceptingOrders=true when store is suspended
    await expect(
      updateAdminStore(
        { authUserId: adminUserId, label: "Test Boss" },
        created.store.id,
        { status: "suspended", acceptingOrders: true },
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    // Owner cannot re-enable acceptingOrders via p6_ordering_execute while suspended
    const currentStoreVersion = Number(
      sql(`select version from public.stores where id = '${created.store.id}';`),
    );
    const ownerResumeBlocked = await sbAdmin.rpc("p6_ordering_execute", {
      action: "patch",
      input: {
        storeId: created.store.id,
        ownerId: created.store.owner!.authUserId,
        expectedVersion: currentStoreVersion,
        acceptingOrders: true,
        requestId: randomUUID(),
      },
    });
    expect(ownerResumeBlocked.error).toBeNull();
    expect(ownerResumeBlocked.data).toMatchObject({
      error: "INVALID_STATE_TRANSITION",
    });

    // Even if accepting_orders column is forced true while status='suspended', p6_availability & p4_checkout stay blocked
    const forcedAvailabilitySql = sql(
      `update public.stores set accepting_orders = true where id = '${created.store.id}'; select (public.p6_availability(st, 'dine_in')->>'acceptingOrders')::boolean from public.stores st where st.id = '${created.store.id}';`,
    );
    expect(forcedAvailabilitySql.trim().split("\n").pop()).toBe("f");
    sql(
      `update public.stores set accepting_orders = false where id = '${created.store.id}';`,
    );

    // Reassign store owner
    const reassigned = await assignStoreOwnerByAdmin(
      { authUserId: adminUserId, label: "Test Boss" },
      created.store.id,
      { email: secondOwnerEmail, password: "NewOwnerPassword123!" },
    );
    if (reassigned.owner?.authUserId) {
      createdUserIds.push(reassigned.owner.authUserId);
    }
    expect(reassigned.owner?.email).toBe(secondOwnerEmail);

    // Provision another KDS device & revoke it
    const kdsEmail2 = `kds2-${randomUUID()}@example.invalid`;
    const withSecondKds = await provisionStoreKdsByAdmin(
      { authUserId: adminUserId, label: "Test Boss" },
      created.store.id,
      { email: kdsEmail2, password: "KdsPasswordTwo123!", ttlDays: 15 },
    );
    const secondDev = withSecondKds.kdsDevices.find(
      (d) => d.email === kdsEmail2,
    );
    expect(secondDev?.active).toBe(true);
    if (secondDev) createdUserIds.push(secondDev.authUserId);

    const revoked = await manageStoreKdsDeviceByAdmin(
      { authUserId: adminUserId, label: "Test Boss" },
      created.store.id,
      { action: "revoke", authUserId: secondDev!.authUserId },
    );
    expect(
      revoked.kdsDevices.find((d) => d.authUserId === secondDev!.authUserId)
        ?.active,
    ).toBe(false);

    // Seed preset idempotently
    const seededAgain = await seedStorePresetByAdmin(
      { authUserId: adminUserId, label: "Test Boss" },
      created.store.id,
      { storeType: "cafe_tea", seedSampleTables: true, seedSampleMenu: true },
    );
    expect(seededAgain.summary.itemsCreated).toBe(0);

    // Overview lists store and audit logs (backed by admin_store_stats_summary RPC)
    const overview = await listAdminOverview();
    const overviewStore = overview.stores.find((s) => s.id === created.store.id);
    expect(overviewStore).toBeDefined();
    expect(overviewStore?.stats.tablesCount).toBe(4);
    expect(overviewStore?.stats.menuItemsCount).toBe(5);
    expect(
      overview.auditLogs.some(
        (l) =>
          l.targetStoreId === created.store.id && l.action === "store.created",
      ),
    ).toBe(true);

    // Non-service-role clients cannot invoke admin_store_stats_summary RPC
    const anonStatsRes = await createClient(status.API_URL, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).rpc("admin_store_stats_summary");
    expect(anonStatsRes.error).not.toBeNull();

    // Disabling features.enableTakeaway via Admin syncs stores.accept_takeaway = false and blocks owner override
    await updateAdminStore(
      { authUserId: adminUserId, label: "Test Boss" },
      created.store.id,
      {
        status: "active",
        acceptingOrders: true,
        profileConfig: { features: { enableTakeaway: false } },
      },
    );
    expect(
      sql(`select accept_takeaway from public.stores where id = '${created.store.id}';`),
    ).toBe("f");
    const verAfterDisableTakeaway = Number(
      sql(`select version from public.stores where id = '${created.store.id}';`),
    );
    const ownerEnableTakeawayBlocked = await sbAdmin.rpc("p6_ordering_execute", {
      action: "patch",
      input: {
        storeId: created.store.id,
        ownerId: reassigned.owner!.authUserId,
        expectedVersion: verAfterDisableTakeaway,
        acceptTakeaway: true,
        requestId: randomUUID(),
      },
    });
    expect(ownerEnableTakeawayBlocked.error).toBeNull();
    expect(ownerEnableTakeawayBlocked.data).toMatchObject({
      error: "INVALID_STATE_TRANSITION",
    });

    // Phase 3 DB checks: custom station on menu categories + kds_b01_execute store metadata + kds_resolve_station
    const activeOwnerId = reassigned.owner!.authUserId;
    const customCatRes = await sbAdmin.rpc("p2_menu_execute", {
      action: "create_category",
      input: {
        storeId: created.store.id,
        ownerId: activeOwnerId,
        name: "Bánh Ngọt Thủ Công",
        sortOrder: 9,
        active: true,
        station: "pastry",
        requestId: randomUUID(),
      },
    });
    expect(customCatRes.error).toBeNull();
    const customCat = (
      customCatRes.data as { data?: { id?: string; station?: string } }
    ).data!;
    expect(customCat.station).toBe("pastry");

    const patchedCatRes = await sbAdmin.rpc("p2_menu_execute", {
      action: "patch_category",
      input: {
        storeId: created.store.id,
        ownerId: activeOwnerId,
        id: customCat.id,
        station: "bar",
        requestId: randomUUID(),
      },
    });
    expect(patchedCatRes.error).toBeNull();
    expect(
      (patchedCatRes.data as { data?: { station?: string } }).data?.station,
    ).toBe("bar");

    const kdsClient = createClient(status.API_URL, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const kdsLogin = await kdsClient.auth.signInWithPassword({
      email: kdsEmail,
      password: "KdsPassword12345!",
    });
    expect(kdsLogin.error).toBeNull();

    const kdsSnapshotRes = await kdsClient.rpc("kds_b01_execute", {
      action: "snapshot",
    });
    expect(kdsSnapshotRes.error).toBeNull();
    const kdsSnapshot = (
      kdsSnapshotRes.data as {
        data?: {
          store?: { id: string; name: string; storeType: string; status: string };
        };
      }
    ).data!;
    expect(kdsSnapshot.store?.id).toBe(created.store.id);
    expect(kdsSnapshot.store?.storeType).toBe("cafe_tea");

    const resolvedStationSql = sql(
      `select public.kds_resolve_station('pastry', 'Đồ ăn vặt', 'Khoai tây lắc');`,
    );
    expect(resolvedStationSql).toBe("pastry");
  });

  it("rolls back store and newly created owner auth user when provisioning fails partway", async () => {
    const freshOwnerEmail = `rollback-${randomUUID()}@example.invalid`;
    const slug = `rollback-${randomUUID().slice(0, 8)}`;

    await expect(
      createAdminStore(
        { authUserId: adminUserId, label: "Test Boss" },
        {
          name: "Rollback Test Store",
          slug,
          storeType: "cafe_tea",
          seedSampleTables: true,
          seedSampleMenu: true,
          owner: { email: freshOwnerEmail, password: "OwnerPassword123!" },
          // Assigning platform admin as KDS fails in provisionKdsInternal after owner creation & preset seeding
          kds: { email: adminEmail, password: adminPassword, ttlDays: 30 },
        },
      ),
    ).rejects.toMatchObject({ code: "INVALID_STATE_TRANSITION" });

    const remainingStoreCount = sql(
      `select count(*) from public.stores where slug = '${slug}';`,
    );
    expect(remainingStoreCount).toBe("0");

    const remainingUserCount = sql(
      `select count(*) from auth.users where lower(email) = lower('${freshOwnerEmail}');`,
    );
    expect(remainingUserCount).toBe("0");
  });

  it("encrypts per-store PayOS credentials in DB vault, enforces RLS denial, resolves dynamically, and redacts audit logs", async () => {
    const slug = `payos-vault-${randomUUID().slice(0, 8)}`;
    const ownerEmail = `payos-own-${randomUUID()}@example.invalid`;
    const created = await createAdminStore(
      { authUserId: adminUserId, label: "Test Boss" },
      {
        name: "Quán PayOS Vault Test",
        slug,
        storeType: "cafe_tea",
        seedSampleTables: false,
        seedSampleMenu: false,
        owner: { email: ownerEmail, password: "OwnerPassword123!" },
      },
    );
    const sid = created.store.id;
    createdStoreIds.push(sid);
    if (created.store.owner?.authUserId) {
      createdUserIds.push(created.store.owner.authUserId);
    }

    vi.stubEnv(
      "PAYMENT_CREDENTIALS_ENCRYPTION_KEYS",
      JSON.stringify({ v1: randomBytes(32).toString("base64") }),
    );
    vi.stubEnv("PAYMENT_CREDENTIALS_ACTIVE_KEY_ID", "v1");

    try {
      expect(created.store.payosConfigured).toBe(false);
      expect(created.store.payosConfig?.source).toBe("none");

      const secretApiKey = "TEST_ONLY_DB_VAULT_API_KEY_9988";
      const secretChecksumKey = "TEST_ONLY_DB_VAULT_CHECKSUM_KEY_7766";

      const saved = await upsertStorePayosByAdmin(
        { authUserId: adminUserId, label: "Test Boss" },
        sid,
        {
          clientId: "VAULT_CLIENT_123456",
          apiKey: secretApiKey,
          checksumKey: secretChecksumKey,
          accountNumber: "19036868684321",
          returnOrigin: "https://vault.test.invalid",
          enabled: true,
        },
      );

      // Summary exposes only masked values, never secrets
      expect(saved.payosConfigured).toBe(true);
      expect(saved.payosConfig?.source).toBe("database");
      expect(saved.payosConfig?.hasDbRecord).toBe(true);
      expect(saved.payosConfig?.accountNumberMasked).toBe("••••••4321");
      expect(saved.payosConfig?.clientIdMasked).toBe("VAUL••••3456");
      expect(JSON.stringify(saved)).not.toContain(secretApiKey);
      expect(JSON.stringify(saved)).not.toContain(secretChecksumKey);

      // Raw DB row stores encrypted secrets (never plaintext)
      const rawEncrypted = sql(
        `select encrypted_secrets::text from public.store_payment_configs where store_id = '${sid}';`,
      );
      expect(rawEncrypted).toContain('"iv"');
      expect(rawEncrypted).toContain('"tag"');
      expect(rawEncrypted).toContain('"ciphertext"');
      expect(rawEncrypted).not.toContain(secretApiKey);
      expect(rawEncrypted).not.toContain(secretChecksumKey);

      // Anon and authenticated owner clients must be denied access to store_payment_configs
      const anonClient = createClient(status.API_URL, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const anonRead = await anonClient
        .from("store_payment_configs")
        .select("*")
        .eq("store_id", sid);
      expect(anonRead.error).not.toBeNull();

      const ownerClient = createClient(status.API_URL, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const ownerLogin = await ownerClient.auth.signInWithPassword({
        email: ownerEmail,
        password: "OwnerPassword123!",
      });
      expect(ownerLogin.error).toBeNull();
      const ownerRead = await ownerClient
        .from("store_payment_configs")
        .select("*")
        .eq("store_id", sid);
      expect(ownerRead.error).not.toBeNull();

      // Dynamic resolver returns decrypted PayosStoreConfig & verifies webhooks signed with that store's key
      const resolvedCfg = await resolvePaymentConfigForStore(sid);
      expect(resolvedCfg.PAYOS_API_KEY).toBe(secretApiKey);
      expect(resolvedCfg.PAYOS_CHECKSUM_KEY).toBe(secretChecksumKey);
      expect(resolvedCfg.PAYOS_ACCOUNT_NUMBER).toBe("19036868684321");

      const allCfgs = await resolveAllPaymentConfigs();
      expect(allCfgs.some((c) => c.PAYOS_STORE_ID === sid)).toBe(true);

      // Indexed webhook lookup resolves matching accountNumber directly without full scan
      const webhookLookup = await resolvePaymentConfigsForWebhook("19036868684321");
      expect(webhookLookup.exhaustedAll).toBe(false);
      expect(webhookLookup.candidates.some((c) => c.PAYOS_STORE_ID === sid)).toBe(true);

      // Non-service-role clients cannot invoke admin_find_auth_user_id_by_email RPC
      const anonEmailRpc = await anonClient.rpc("admin_find_auth_user_id_by_email", {
        p_email: ownerEmail,
      });
      expect(anonEmailRpc.error).not.toBeNull();

      // Fault isolation: one corrupted store_payment_configs row must not break healthy stores in resolveAllPaymentConfigs
      const brokenStore = await createAdminStore(
        { authUserId: adminUserId, label: "Test Boss" },
        {
          name: "Quán PayOS Broken Key Test",
          slug: `payos-broken-${randomUUID().slice(0, 8)}`,
          storeType: "cafe_tea",
          seedSampleTables: false,
          seedSampleMenu: false,
        },
      );
      createdStoreIds.push(brokenStore.store.id);
      await upsertStorePayosByAdmin(
        { authUserId: adminUserId, label: "Test Boss" },
        brokenStore.store.id,
        {
          clientId: "BROKEN_CLIENT_1234",
          apiKey: "BROKEN_API_1",
          checksumKey: "BROKEN_CHK_1",
          accountNumber: "999900001111",
          returnOrigin: "https://broken.test.invalid",
          enabled: true,
        },
      );
      // Corrupt tag on brokenStore only
      sql(
        `update public.store_payment_configs set encrypted_secrets = jsonb_set(encrypted_secrets, '{tag}', '"AAAAAAAAAAAAAAAAAAAAAA=="') where store_id = '${brokenStore.store.id}';`,
      );
      const isolatedCfgs = await resolveAllPaymentConfigs();
      expect(isolatedCfgs.some((c) => c.PAYOS_STORE_ID === sid)).toBe(true);
      expect(isolatedCfgs.some((c) => c.PAYOS_STORE_ID === brokenStore.store.id)).toBe(false);

      const sdk = new PayOS({
        clientId: "VAULT_CLIENT_123456",
        apiKey: secretApiKey,
        checksumKey: secretChecksumKey,
        logLevel: "off",
      });
      const sampleWebhookData = {
        orderCode: 1000000000099,
        amount: 45000,
        description: "QR ORDER",
        accountNumber: "19036868684321",
        reference: "VAULT_TX_1",
        transactionDateTime: "2026-12-02 10:15:00",
        currency: "VND",
        paymentLinkId: "0123456789abcdef0123456789abcdef",
        code: "00",
      };
      const signedWebhook = {
        data: sampleWebhookData,
        code: "00",
        success: true,
        signature: await sdk.crypto.createSignatureFromObj(
          sampleWebhookData,
          secretChecksumKey,
        ),
      };
      await expect(
        new PayosGateway(resolvedCfg).verifyWebhook(signedWebhook),
      ).resolves.toMatchObject({ accountNumber: "19036868684321" });

      // Partial update (toggling enabled=false without re-submitting secrets) preserves secrets and blocks checkout resolution
      const disabled = await upsertStorePayosByAdmin(
        { authUserId: adminUserId, label: "Test Boss" },
        sid,
        { enabled: false },
      );
      expect(disabled.payosConfigured).toBe(false);
      expect(disabled.payosConfig?.hasDbRecord).toBe(true);
      await expect(resolvePaymentConfigForStore(sid)).rejects.toMatchObject({
        code: "PAYMENT_PROVIDER_UNAVAILABLE",
      });

      // Re-enabling without re-entering secrets restores decrypted config
      const reenabled = await upsertStorePayosByAdmin(
        { authUserId: adminUserId, label: "Test Boss" },
        sid,
        { enabled: true },
      );
      expect(reenabled.payosConfigured).toBe(true);
      const restoredCfg = await resolvePaymentConfigForStore(sid);
      expect(restoredCfg.PAYOS_API_KEY).toBe(secretApiKey);

      // Delete DB record cleanly
      const deleted = await deleteStorePayosByAdmin(
        { authUserId: adminUserId, label: "Test Boss" },
        sid,
      );
      expect(deleted.payosConfigured).toBe(false);
      expect(deleted.payosConfig?.hasDbRecord).toBe(false);

      // Audit logs recorded without leaking plaintext secrets
      const auditMeta = sql(
        `select coalesce(string_agg(action || ':' || metadata::text, '|'), '') from public.admin_audit_logs where target_store_id = '${sid}';`,
      );
      expect(auditMeta).toContain("store.payos_updated");
      expect(auditMeta).toContain("store.payos_deleted");
      expect(auditMeta).not.toContain(secretApiKey);
      expect(auditMeta).not.toContain(secretChecksumKey);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
