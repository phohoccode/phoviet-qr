import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiFault } from "../../src/server/security/api";
import { getStoreTypePreset } from "../../src/lib/stores/presets";

const mocks = vi.hoisted(() => ({
  requireOwner: vi.fn(),
  getProfile: vi.fn(),
  updateBranding: vi.fn(),
  supabaseFrom: vi.fn(),
}));

vi.mock("@/server/security/owner", () => ({
  requireApiOwner: mocks.requireOwner,
}));

vi.mock("@/server/stores/profile", () => ({
  getStoreRuntimeRecord: mocks.getProfile,
  updateOwnerStoreBranding: mocks.updateBranding,
}));

vi.mock("@/server/supabase/service-role", () => ({
  getServiceRoleSupabaseClient: () => ({
    from: mocks.supabaseFrom,
  }),
}));

import {
  GET as getStoreProfile,
  PATCH as patchStoreProfile,
} from "../../src/app/api/owner/settings/store-profile/route";
import { GET as getPwaManifest } from "../../src/app/api/pwa/q/[code]/route";

const origin = "http://localhost:3000";
const ownerContext = {
  authUserId: "11111111-1111-4000-8000-111111111111",
  storeId: "22222222-2222-4000-8000-222222222222",
};

function makeReq(path: string, method: string, body?: unknown, reqOrigin = origin) {
  return new NextRequest(`${origin}${path}`, {
    method,
    headers: {
      origin: reqOrigin,
      host: "localhost:3000",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Phase 4: Owner store profile settings API & dynamic PWA manifest", () => {
  beforeEach(() => {
    mocks.requireOwner.mockReset();
    mocks.getProfile.mockReset();
    mocks.updateBranding.mockReset();
    mocks.supabaseFrom.mockReset();
  });

  it("denies unauthenticated, cross-origin, and query-param requests", async () => {
    mocks.requireOwner.mockRejectedValue(new ApiFault("UNAUTHORIZED"));
    const unauth = await getStoreProfile(makeReq("/api/owner/settings/store-profile", "GET"));
    expect(unauth.status).toBe(401);

    mocks.requireOwner.mockResolvedValue(ownerContext);
    const crossOrigin = await patchStoreProfile(
      makeReq(
        "/api/owner/settings/store-profile",
        "PATCH",
        { name: "Cafe Mới" },
        "https://evil.example",
      ),
    );
    expect(crossOrigin.status).toBe(403);
    expect(mocks.updateBranding).not.toHaveBeenCalled();

    const withQuery = await getStoreProfile(
      makeReq("/api/owner/settings/store-profile?storeId=override", "GET"),
    );
    expect(withQuery.status).toBe(400);
    expect(mocks.getProfile).not.toHaveBeenCalled();
  });

  it("rejects empty payloads, insecure logo URLs, and privilege escalation fields", async () => {
    mocks.requireOwner.mockResolvedValue(ownerContext);

    const emptyRes = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {}),
    );
    expect(emptyRes.status).toBe(400);

    const httpLogoRes = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {
        branding: { logoUrl: "http://insecure.example/logo.png" },
      }),
    );
    expect(httpLogoRes.status).toBe(400);

    const escalationRes = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {
        name: "Cafe Mới",
        storeType: "hotpot_grill",
      }),
    );
    expect(escalationRes.status).toBe(400);

    const lockedFeatureRes = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {
        features: { enableDineIn: false },
      }),
    );
    expect(lockedFeatureRes.status).toBe(400);

    const lockedKitchenKeyRes = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {
        kitchen: { defaultStationKey: "bar" },
      }),
    );
    expect(lockedKitchenKeyRes.status).toBe(400);
    expect(mocks.updateBranding).not.toHaveBeenCalled();
  });

  it("allows safe owner updates to station display labels and enableStationSplit", async () => {
    const sampleRecord = {
      id: ownerContext.storeId,
      name: "Tiệm Trà Sữa May",
      slug: "tra-sua-may",
      storeType: "cafe_tea" as const,
      status: "active" as const,
      timezone: "Asia/Ho_Chi_Minh",
      acceptingOrders: true,
      profileConfig: getStoreTypePreset("cafe_tea").defaultProfile,
    };
    mocks.requireOwner.mockResolvedValue(ownerContext);
    mocks.updateBranding.mockResolvedValue(sampleRecord);

    const res = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {
        kitchen: {
          stations: [{ key: "bar", label: "Quầy Pha Chế Tầng 1" }],
        },
        features: {
          enableStationSplit: false,
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(mocks.updateBranding).toHaveBeenCalledWith(ownerContext.storeId, {
      kitchen: {
        stations: [{ key: "bar", label: "Quầy Pha Chế Tầng 1" }],
      },
      features: {
        enableStationSplit: false,
      },
    });
  });

  it("serves and updates owner store profile cleanly with private/no-store cache headers", async () => {
    const sampleRecord = {
      id: ownerContext.storeId,
      name: "Tiệm Trà Sữa May",
      slug: "tra-sua-may",
      storeType: "cafe_tea" as const,
      status: "active" as const,
      timezone: "Asia/Ho_Chi_Minh",
      acceptingOrders: true,
      profileConfig: getStoreTypePreset("cafe_tea").defaultProfile,
    };

    mocks.requireOwner.mockResolvedValue(ownerContext);
    mocks.getProfile.mockResolvedValue(sampleRecord);
    mocks.updateBranding.mockResolvedValue({
      ...sampleRecord,
      name: "Tiệm Trà May 2026",
    });

    const getRes = await getStoreProfile(makeReq("/api/owner/settings/store-profile", "GET"));
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("cache-control")).toContain("no-store");

    const patchRes = await patchStoreProfile(
      makeReq("/api/owner/settings/store-profile", "PATCH", {
        name: "Tiệm Trà May 2026",
        branding: {
          receiptFooter: "Wifi: MayCafe · Pass: 99999999",
          logoUrl: "/brand/may.png",
        },
      }),
    );
    expect(patchRes.status).toBe(200);
    expect(mocks.updateBranding).toHaveBeenCalledWith(ownerContext.storeId, {
      name: "Tiệm Trà May 2026",
      branding: {
        receiptFooter: "Wifi: MayCafe · Pass: 99999999",
        logoUrl: "/brand/may.png",
      },
    });
  });

  it("resolves dynamic PWA manifest store name or neutral fallback without Phở Việt leak", async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { stores: { name: "Tiệm Trà Sữa May", status: "active" } },
        error: null,
      }),
    };
    mocks.supabaseFrom.mockReturnValue(chain);

    const storeManifest = await getPwaManifest(
      new NextRequest(`${origin}/api/pwa/q/may-qr-01`),
      { params: Promise.resolve({ code: "may-qr-01" }) },
    );
    expect(storeManifest.status).toBe(200);
    expect(storeManifest.headers.get("cache-control")).toContain("max-age=60");
    const json = (await storeManifest.json()) as { name: string; short_name: string };
    expect(json.name).toBe("Tiệm Trà Sữa May - Đặt món");
    expect(json.short_name).toBe("Tiệm Trà Sữa");

    chain.maybeSingle.mockResolvedValueOnce({
      data: { stores: { name: "Quán Bị Khóa", status: "suspended" } },
      error: null,
    });
    const suspendedManifest = await getPwaManifest(
      new NextRequest(`${origin}/api/pwa/q/suspended-qr`),
      { params: Promise.resolve({ code: "suspended-qr" }) },
    );
    const suspendedJson = (await suspendedManifest.json()) as { name: string; short_name: string };
    expect(suspendedJson.name).toBe("Đặt món bằng mã QR");

    chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const fallbackManifest = await getPwaManifest(
      new NextRequest(`${origin}/api/pwa/q/unknown-qr`),
      { params: Promise.resolve({ code: "unknown-qr" }) },
    );
    const fallbackJson = (await fallbackManifest.json()) as { name: string; short_name: string };
    expect(fallbackJson.name).toBe("Đặt món bằng mã QR");
    expect(fallbackJson.short_name).toBe("Đặt món QR");

    const badCode = await getPwaManifest(
      new NextRequest(`${origin}/api/pwa/q/bad!code`),
      { params: Promise.resolve({ code: "bad!code" }) },
    );
    expect(badCode.status).toBe(400);
    expect(badCode.headers.get("cache-control")).toContain("no-store");
  });
});
