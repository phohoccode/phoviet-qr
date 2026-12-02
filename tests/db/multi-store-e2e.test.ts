/** Phase 4 Multi-Store End-to-End Integration on Real Local PostgreSQL + Auth + RLS. */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { createAdminStore } from "../../src/server/admin/service";
import { updateOwnerStoreBranding } from "../../src/server/stores/profile";
import { GET as getPwaManifest } from "../../src/app/api/pwa/q/[code]/route";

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
const adminPassword = `Adm4!${randomUUID()}`;
const adminEmail = `adm4-${randomUUID()}@example.invalid`;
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
    throw created.error ?? new Error("Failed to create platform admin user");
  }
  adminUserId = created.data.user.id;
  createdUserIds.push(adminUserId);

  sql(`
    insert into public.platform_admins(auth_user_id, label, active)
    values ('${adminUserId}', 'Phase4 Boss', true);
  `);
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

describe("Phase 4: Multi-store isolation, owner branding settings, KDS & PWA E2E", () => {
  it("runs two independent stores (cafe_tea and hotpot_grill) side by side with isolated KDS, branding, and PWA manifests", async () => {
    const cafeEmail = `cafe-${randomUUID()}@example.invalid`;
    const cafeKdsEmail = `cafe-kds-${randomUUID()}@example.invalid`;
    const hotpotEmail = `hotpot-${randomUUID()}@example.invalid`;
    const hotpotKdsEmail = `hotpot-kds-${randomUUID()}@example.invalid`;
    const kdsPassword = `Kds4!${randomUUID()}`;

    const storeCafe = await createAdminStore(
      { authUserId: adminUserId, label: "Phase4 Boss" },
      {
        name: "Tiệm Trà Sữa May",
        slug: `may-${randomUUID().slice(0, 8)}`,
        storeType: "cafe_tea",
        seedSampleTables: true,
        seedSampleMenu: true,
        owner: { email: cafeEmail, password: "OwnerPassword123!" },
        kds: { email: cafeKdsEmail, password: kdsPassword, ttlDays: 30 },
      },
    );
    createdStoreIds.push(storeCafe.store.id);
    if (storeCafe.store.owner?.authUserId) createdUserIds.push(storeCafe.store.owner.authUserId);
    for (const d of storeCafe.store.kdsDevices) createdUserIds.push(d.authUserId);

    const storeHotpot = await createAdminStore(
      { authUserId: adminUserId, label: "Phase4 Boss" },
      {
        name: "Lẩu Nướng Phố",
        slug: `hotpot-${randomUUID().slice(0, 8)}`,
        storeType: "hotpot_grill",
        seedSampleTables: true,
        seedSampleMenu: true,
        owner: { email: hotpotEmail, password: "OwnerPassword123!" },
        kds: { email: hotpotKdsEmail, password: kdsPassword, ttlDays: 30 },
      },
    );
    createdStoreIds.push(storeHotpot.store.id);
    if (storeHotpot.store.owner?.authUserId) createdUserIds.push(storeHotpot.store.owner.authUserId);
    for (const d of storeHotpot.store.kdsDevices) createdUserIds.push(d.authUserId);

    // 1. Verify separate station configs persisted in Postgres
    const cafeStations = sql(
      `select string_agg(distinct station, ',' order by station) from public.menu_categories where store_id = '${storeCafe.store.id}';`,
    );
    const hotpotStations = sql(
      `select string_agg(distinct station, ',' order by station) from public.menu_categories where store_id = '${storeHotpot.store.id}';`,
    );
    expect(cafeStations).toBe("bar,pastry");
    expect(hotpotStations).toBe("bar,grill,kitchen");

    // 2. Owner of Store Cafe updates branding without touching storeType or stations
    const updatedCafe = await updateOwnerStoreBranding(storeCafe.store.id, {
      name: "Tiệm Trà Sữa May Flagship",
      branding: {
        tagline: "Trà ô long ủ lạnh mỗi ngày",
        receiptFooter: "Wifi: MayFlagship · Pass: 66668888",
        logoUrl: "/brand/may-flagship.png",
      },
    });
    expect(updatedCafe.name).toBe("Tiệm Trà Sữa May Flagship");
    expect(updatedCafe.storeType).toBe("cafe_tea");
    expect(updatedCafe.profileConfig.kitchen.stations.map((s) => s.key)).toEqual([
      "bar",
      "pastry",
    ]);
    expect(updatedCafe.profileConfig.branding.receiptFooter).toBe(
      "Wifi: MayFlagship · Pass: 66668888",
    );

    // Confirm Store Hotpot remained untouched
    const hotpotNameCheck = sql(
      `select name from public.stores where id = '${storeHotpot.store.id}';`,
    );
    expect(hotpotNameCheck).toBe("Lẩu Nướng Phố");

    // 3. Verify each store's authenticated KDS sees only its own updated store metadata
    const cafeKdsClient = createClient(status.API_URL, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await cafeKdsClient.auth.signInWithPassword({
      email: cafeKdsEmail,
      password: kdsPassword,
    });
    const cafeSnap = await cafeKdsClient.rpc("kds_b01_execute", {
      action: "snapshot",
    });
    expect(cafeSnap.error).toBeNull();
    expect(
      (
        cafeSnap.data as {
          data?: { store?: { id: string; name: string; storeType: string } };
        }
      ).data?.store,
    ).toMatchObject({
      id: storeCafe.store.id,
      name: "Tiệm Trà Sữa May Flagship",
      storeType: "cafe_tea",
    });

    const hotpotKdsClient = createClient(status.API_URL, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await hotpotKdsClient.auth.signInWithPassword({
      email: hotpotKdsEmail,
      password: kdsPassword,
    });
    const hotpotSnap = await hotpotKdsClient.rpc("kds_b01_execute", {
      action: "snapshot",
    });
    expect(hotpotSnap.error).toBeNull();
    expect(
      (
        hotpotSnap.data as {
          data?: { store?: { id: string; name: string; storeType: string } };
        }
      ).data?.store,
    ).toMatchObject({
      id: storeHotpot.store.id,
      name: "Lẩu Nướng Phố",
      storeType: "hotpot_grill",
    });

    // 4. Verify dynamic PWA manifest resolves distinct store names from live QR codes
    const cafeQr = sql(
      `select public_code from public.qr_codes where store_id = '${storeCafe.store.id}' and active = true limit 1;`,
    );
    const hotpotQr = sql(
      `select public_code from public.qr_codes where store_id = '${storeHotpot.store.id}' and active = true limit 1;`,
    );
    expect(cafeQr.length).toBeGreaterThan(0);
    expect(hotpotQr.length).toBeGreaterThan(0);

    const cafeManifestRes = await getPwaManifest(
      new NextRequest(`http://localhost:3000/api/pwa/q/${cafeQr}`),
      { params: Promise.resolve({ code: cafeQr }) },
    );
    const cafeManifest = (await cafeManifestRes.json()) as { name: string };
    expect(cafeManifest.name).toBe("Tiệm Trà Sữa May Flagship - Đặt món");

    const hotpotManifestRes = await getPwaManifest(
      new NextRequest(`http://localhost:3000/api/pwa/q/${hotpotQr}`),
      { params: Promise.resolve({ code: hotpotQr }) },
    );
    const hotpotManifest = (await hotpotManifestRes.json()) as { name: string };
    expect(hotpotManifest.name).toBe("Lẩu Nướng Phố - Đặt món");
  });
});
