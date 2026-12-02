import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getStoreTypePreset,
  listStoreTypePresets,
  resolveStationForStoreLine,
  resolveStoreProfileConfig,
} from "../../../src/lib/stores/presets";
import { storeProfileConfigSchema } from "../../../src/lib/validations/store-profile";
import { STORE_TYPES } from "../../../src/types/contracts/store-profile";

const mockState = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/server/supabase/service-role", () => ({
  getServiceRoleSupabaseClient: () => ({
    rpc: mockState.rpc,
    from: mockState.from,
  }),
}));

import {
  buildSeedPayloadForStoreType,
  seedStoreFromPreset,
} from "../../../src/server/stores/seed-preset";
import { getStoreRuntimeRecord } from "../../../src/server/stores/profile";

describe("store-type presets and profile resolution", () => {
  beforeEach(() => {
    mockState.rpc.mockReset();
    mockState.from.mockReset();
  });

  it("defines valid, distinct presets and sample seed data for every store type", () => {
    const presets = listStoreTypePresets();
    expect(presets.map((p) => p.type)).toEqual([...STORE_TYPES]);

    for (const preset of presets) {
      expect(
        storeProfileConfigSchema.safeParse(preset.defaultProfile).success,
      ).toBe(true);
      expect(preset.seedPreset.tableLabels.length).toBeGreaterThanOrEqual(2);
    }

    const phoCategories = getStoreTypePreset("pho_noodle").seedPreset.categories.map(
      (c) => c.name,
    );
    const cafeCategories = getStoreTypePreset("cafe_tea").seedPreset.categories.map(
      (c) => c.name,
    );
    const riceCategories = getStoreTypePreset("rice_bistro").seedPreset.categories.map(
      (c) => c.name,
    );
    const grillCategories = getStoreTypePreset("hotpot_grill").seedPreset.categories.map(
      (c) => c.name,
    );

    expect(phoCategories).not.toEqual(cafeCategories);
    expect(cafeCategories).not.toEqual(riceCategories);
    expect(riceCategories).not.toEqual(grillCategories);
    expect(getStoreTypePreset("custom").seedPreset.categories).toEqual([]);
  });

  it("merges partial profile overrides safely and rejects unsafe logo URLs", () => {
    const resolved = resolveStoreProfileConfig("cafe_tea", {
      branding: {
        logoUrl: "javascript:alert(1)",
        receiptFooter: "Cảm ơn bạn đã ghé quán!",
      },
      kitchen: {
        stations: [
          {
            key: "espresso",
            label: "Quầy Espresso",
            categoryKeywords: ["espresso"],
            itemKeywords: ["latte"],
          },
        ],
        showSummaryBar: true,
      },
      features: {
        enableDineIn: false,
      },
    });

    expect(resolved.branding.logoUrl).toBeNull();
    expect(resolved.branding.receiptFooter).toBe("Cảm ơn bạn đã ghé quán!");
    expect(resolved.kitchen.stations).toHaveLength(1);
    expect(resolved.kitchen.defaultStationKey).toBe("espresso");
    expect(resolved.kitchen.showSummaryBar).toBe(true);
    expect(resolved.features.enableDineIn).toBe(false);
    expect(resolved.features.enableTakeaway).toBe(true);
  });

  it("falls back to pho_noodle defaults when store_type or override is invalid", () => {
    const resolved = resolveStoreProfileConfig("unknown_type", "not-an-object");
    expect(resolved.kitchen.stations.map((s) => s.key)).toEqual(["food", "drink"]);
    expect(resolved.kitchen.defaultStationKey).toBe("food");
  });

  it("resolves order line stations dynamically per store profile", () => {
    const phoProfile = resolveStoreProfileConfig("pho_noodle");
    expect(
      resolveStationForStoreLine(phoProfile, {
        categoryName: "Trà và bánh",
        name: "Trà đào",
      }),
    ).toBe("drink");
    expect(
      resolveStationForStoreLine(phoProfile, {
        categoryName: "Trà và bánh",
        name: "Bánh mì chấm",
      }),
    ).toBe("food");

    const cafeProfile = resolveStoreProfileConfig("cafe_tea");
    expect(
      resolveStationForStoreLine(cafeProfile, {
        categoryName: "Trà sữa & Trà trái cây",
        name: "Trà sữa Ô Long",
      }),
    ).toBe("bar");
    expect(
      resolveStationForStoreLine(cafeProfile, {
        categoryName: "Bánh ngọt",
        name: "Croissant bơ Pháp",
      }),
    ).toBe("pastry");

    const grillProfile = resolveStoreProfileConfig("hotpot_grill");
    expect(
      resolveStationForStoreLine(grillProfile, {
        station: "grill",
        categoryName: "Món khác",
        name: "Ba chỉ bò",
      }),
    ).toBe("grill");
  });

  it("builds selective seed payloads and invokes admin_seed_store_preset RPC", async () => {
    const menuOnly = buildSeedPayloadForStoreType("cafe_tea", {
      seedSampleTables: false,
      seedSampleMenu: true,
    });
    expect(menuOnly.tableLabels).toEqual([]);
    expect(menuOnly.createTakeawayQr).toBe(false);
    expect(menuOnly.categories.length).toBeGreaterThan(0);

    const storeId = "c0200000-0000-4000-8000-000000000099";
    mockState.rpc.mockResolvedValueOnce({
      data: {
        data: {
          tablesCreated: 4,
          qrCodesCreated: 5,
          categoriesCreated: 3,
          itemsCreated: 5,
          variantsCreated: 8,
          optionsCreated: 10,
        },
      },
      error: null,
    });

    const summary = await seedStoreFromPreset({
      storeId,
      storeType: "cafe_tea",
    });

    expect(summary.itemsCreated).toBe(5);
    expect(mockState.rpc).toHaveBeenCalledWith("admin_seed_store_preset", {
      p_store_id: storeId,
      p_payload: expect.objectContaining({
        createTakeawayQr: true,
        tableLabels: ["Bàn 01", "Bàn 02", "Bàn 03", "Bàn 04"],
      }),
    });
  });

  it("maps RPC errors cleanly when seeding preset", async () => {
    mockState.rpc.mockResolvedValueOnce({
      data: { error: "RESOURCE_NOT_FOUND" },
      error: null,
    });

    await expect(
      seedStoreFromPreset({
        storeId: "c0200000-0000-4000-8000-000000000099",
        storeType: "pho_noodle",
      }),
    ).rejects.toMatchObject({ code: "RESOURCE_NOT_FOUND" });
  });

  it("reads StoreRuntimeRecord and falls back safely if Phase 1 columns are missing", async () => {
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { code: "42703", message: "column store_type does not exist" },
      })
      .mockResolvedValueOnce({
        data: {
          id: "c0200000-0000-4000-8000-000000000001",
          name: "Phở Việt",
          timezone: "Asia/Ho_Chi_Minh",
          accepting_orders: true,
        },
        error: null,
      });

    const query = { select: vi.fn(), eq: vi.fn(), maybeSingle };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    mockState.from.mockReturnValue(query);

    const record = await getStoreRuntimeRecord(
      "c0200000-0000-4000-8000-000000000001",
    );
    expect(record).not.toBeNull();
    expect(record?.storeType).toBe("pho_noodle");
    expect(record?.status).toBe("active");
    expect(record?.profileConfig.kitchen.defaultStationKey).toBe("food");
  });

  it("ships Phase 1 SQL migration with RLS, strict RPC privileges, and store config constraints", () => {
    const sql = readFileSync(
      resolve(
        process.cwd(),
        "supabase/migrations/20261202000100_multi_store_config_foundation.sql",
      ),
      "utf8",
    );

    expect(sql).toContain("create table if not exists public.platform_admins");
    expect(sql).toContain("alter table public.platform_admins enable row level security");
    expect(sql).toContain("create table if not exists public.admin_audit_logs");
    expect(sql).toContain("add column if not exists store_type text");
    expect(sql).toContain("add column if not exists profile_config jsonb");
    expect(sql).toContain("menu_categories_station_key_check");
    expect(sql).toContain("create or replace function public.admin_seed_store_preset");
    expect(sql).toContain(
      "revoke all on function public.admin_seed_store_preset(uuid, jsonb)\n  from public, anon, authenticated;",
    );
    expect(sql).toContain(
      "grant execute on function public.admin_seed_store_preset(uuid, jsonb)\n  to service_role;",
    );
  });
});
