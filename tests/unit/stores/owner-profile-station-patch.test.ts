import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStoreTypePreset } from "@/lib/stores/presets";

const mocks = vi.hoisted(() => ({
  maybeSingle: vi.fn(),
  updateEqSelect: vi.fn(),
  updateEq: vi.fn(),
  update: vi.fn(),
  selectEq: vi.fn(),
  select: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/server/supabase/service-role", () => ({
  getServiceRoleSupabaseClient: () => ({
    from: mocks.from,
  }),
}));

import { updateOwnerStoreBranding } from "@/server/stores/profile";
import { ApiFault } from "@/server/security/api";

const storeId = "22222222-2222-4000-8000-222222222222";

describe("updateOwnerStoreBranding — safe station label & enableStationSplit updates", () => {
  const defaultProfile = getStoreTypePreset("cafe_tea").defaultProfile;

  beforeEach(() => {
    vi.clearAllMocks();
    const baseRow = {
      id: storeId,
      name: "Tiệm Trà May",
      slug: "tiem-tra-may",
      store_type: "cafe_tea",
      status: "active",
      timezone: "Asia/Ho_Chi_Minh",
      accepting_orders: true,
      profile_config: defaultProfile,
    };

    mocks.from.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mocks.maybeSingle,
        }),
      }),
      update: (payload: Record<string, unknown>) => {
        mocks.update(payload);
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: mocks.updateEqSelect,
            }),
          }),
        };
      },
    }));

    mocks.maybeSingle.mockResolvedValue({ data: baseRow, error: null });
    mocks.updateEqSelect.mockImplementation(async () => ({
      data: {
        ...baseRow,
        profile_config:
          (mocks.update.mock.calls[0]?.[0] as { profile_config?: unknown })
            ?.profile_config ?? baseRow.profile_config,
      },
      error: null,
    }));
  });

  it("updates station labels cleanly while preserving station keys and keyword rules", async () => {
    const updated = await updateOwnerStoreBranding(storeId, {
      kitchen: {
        stations: [{ key: "bar", label: "Quầy Bar Tầng 1" }],
      },
      features: {
        enableStationSplit: false,
      },
    });

    const barStation = updated.profileConfig.kitchen.stations.find(
      (s) => s.key === "bar",
    );
    const pastryStation = updated.profileConfig.kitchen.stations.find(
      (s) => s.key === "pastry",
    );

    expect(barStation?.label).toBe("Quầy Bar Tầng 1");
    expect(barStation?.shortLabel).toBe("Quầy Bar Tầng 1");
    expect(barStation?.categoryKeywords.length).toBeGreaterThan(0);
    expect(pastryStation?.label).toBe("Quầy bánh");
    expect(updated.profileConfig.features.enableStationSplit).toBe(false);
    expect(updated.profileConfig.features.enableDineIn).toBe(true);
  });

  it("rejects unknown station keys from owner profile patch", async () => {
    await expect(
      updateOwnerStoreBranding(storeId, {
        kitchen: {
          stations: [{ key: "rogue_station", label: "Hacker Station" }],
        },
      }),
    ).rejects.toThrow(ApiFault);

    expect(mocks.update).not.toHaveBeenCalled();
  });
});
