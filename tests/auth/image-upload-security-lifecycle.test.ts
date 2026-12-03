import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiFault } from "../../src/server/security/api";
import { getStoreTypePreset } from "../../src/lib/stores/presets";

const mocks = vi.hoisted(() => ({
  requireOwner: vi.fn(),
  storageUpload: vi.fn(),
  storageRemove: vi.fn(),
  storageList: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/server/security/owner", () => ({
  requireApiOwner: mocks.requireOwner,
}));

vi.mock("@/server/menu/hotfix", () => ({
  ownerScope: (owner: { storeId: string; authUserId: string }) => ({
    storeId: owner.storeId,
    ownerId: owner.authUserId,
  }),
  menuStorageClient: () => ({
    rpc: mocks.rpc,
    from: mocks.from,
    storage: {
      from: () => ({
        upload: mocks.storageUpload,
        remove: mocks.storageRemove,
        list: mocks.storageList,
      }),
    },
  }),
  hotfixRpc: vi.fn(),
}));

vi.mock("@/server/supabase/service-role", () => ({
  getServiceRoleSupabaseClient: () => ({
    from: mocks.from,
    rpc: mocks.rpc,
  }),
}));

import { POST as uploadLogoRoute } from "../../src/app/api/owner/settings/store-profile/logo/route";
import { updateOwnerStoreBranding } from "../../src/server/stores/profile";

const origin = "http://localhost:3000";
const ownerContext = {
  authUserId: "11111111-1111-4000-8000-111111111111",
  storeId: "22222222-2222-4000-8000-222222222222",
};
const otherStoreId = "33333333-3333-4000-8000-333333333333";

function makeLogoRequest(file: File) {
  const form = new FormData();
  form.append("file", file);
  return new NextRequest(`${origin}/api/owner/settings/store-profile/logo`, {
    method: "POST",
    headers: { origin, host: "localhost:3000" },
    body: form,
  });
}

describe("Image upload rate-limiting, tenant boundaries, and storage lifecycle", () => {
  beforeEach(() => {
    mocks.requireOwner.mockReset();
    mocks.storageUpload.mockReset();
    mocks.storageRemove.mockReset();
    mocks.storageList.mockReset();
    mocks.rpc.mockReset();
    mocks.from.mockReset();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  });

  it("enforces rate limiting (429) on store logo uploads before Storage IO", async () => {
    mocks.requireOwner.mockResolvedValue(ownerContext);
    mocks.rpc.mockResolvedValueOnce({ data: 25, error: null });

    const res = await uploadLogoRoute(
      makeLogoRequest(new File([new Uint8Array(128)], "logo.webp", { type: "image/webp" })),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("25");
    expect(mocks.storageUpload).not.toHaveBeenCalled();
  });

  it("blocks cross-store branding logo URL injection (403 FORBIDDEN)", async () => {
    const baseProfile = getStoreTypePreset("cafe_tea").defaultProfile;
    const selectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: ownerContext.storeId,
          name: "Quán Test",
          timezone: "Asia/Ho_Chi_Minh",
          accepting_orders: true,
          store_type: "cafe_tea",
          status: "active",
          slug: "quan-test",
          profile_config: baseProfile,
        },
        error: null,
      }),
    };
    mocks.from.mockReturnValue(selectChain);

    await expect(
      updateOwnerStoreBranding(ownerContext.storeId, {
        branding: {
          logoUrl: `https://example.supabase.co/storage/v1/object/public/menu-images/stores/${otherStoreId}/branding/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`,
        },
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("removes old branding logo ONLY after DB update succeeds, and removes newly uploaded orphan if DB fails", async () => {
    const oldLogoPath = `stores/${ownerContext.storeId}/branding/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webp`;
    const newLogoPath = `stores/${ownerContext.storeId}/branding/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp`;
    const oldLogoUrl = `https://example.supabase.co/storage/v1/object/public/menu-images/${oldLogoPath}`;
    const newLogoUrl = `https://example.supabase.co/storage/v1/object/public/menu-images/${newLogoPath}`;

    const baseProfile = getStoreTypePreset("cafe_tea").defaultProfile;
    const profileWithOldLogo = {
      ...baseProfile,
      branding: { ...baseProfile.branding, logoUrl: oldLogoUrl },
    };
    const profileWithNewLogo = {
      ...baseProfile,
      branding: { ...baseProfile.branding, logoUrl: newLogoUrl },
    };

    // Case 1: DB update FAILS -> oldLogoUrl is untouched, newLogoPath is rolled back from Storage
    let storeReadCall = 0;
    mocks.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return {
          select: vi.fn().mockReturnThis(),
          update: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockImplementation(async () => {
            storeReadCall += 1;
            if (storeReadCall === 1) {
              return {
                data: {
                  id: ownerContext.storeId,
                  name: "Quán Test",
                  timezone: "Asia/Ho_Chi_Minh",
                  accepting_orders: true,
                  store_type: "cafe_tea",
                  status: "active",
                  slug: "quan-test",
                  profile_config: profileWithOldLogo,
                },
                error: null,
              };
            }
            if (storeReadCall === 2) {
              // Simulated DB update failure
              return { data: null, error: { code: "XX000", message: "db error" } };
            }
            // Reference check during orphan cleanup shows oldLogoUrl is still active, not newLogoUrl
            return {
              data: { profile_config: profileWithOldLogo },
              error: null,
            };
          }),
        };
      }
      // menu_items reference count = 0
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ count: 0, error: null }),
        }),
      };
    });
    mocks.storageRemove.mockResolvedValue({ error: null });

    await expect(
      updateOwnerStoreBranding(ownerContext.storeId, {
        branding: { logoUrl: newLogoUrl },
      }),
    ).rejects.toBeInstanceOf(ApiFault);

    expect(mocks.storageRemove).toHaveBeenCalledTimes(1);
    expect(mocks.storageRemove).toHaveBeenCalledWith([newLogoPath]);

    // Case 2: DB update SUCCEEDS -> oldLogoPath is now unreferenced and deleted cleanly
    mocks.storageRemove.mockClear();
    storeReadCall = 0;
    mocks.from.mockImplementation((table: string) => {
      if (table === "stores") {
        return {
          select: vi.fn().mockReturnThis(),
          update: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockImplementation(async () => {
            storeReadCall += 1;
            if (storeReadCall === 1) {
              return {
                data: {
                  id: ownerContext.storeId,
                  name: "Quán Test",
                  timezone: "Asia/Ho_Chi_Minh",
                  accepting_orders: true,
                  store_type: "cafe_tea",
                  status: "active",
                  slug: "quan-test",
                  profile_config: profileWithOldLogo,
                },
                error: null,
              };
            }
            return {
              data: {
                id: ownerContext.storeId,
                name: "Quán Test",
                timezone: "Asia/Ho_Chi_Minh",
                accepting_orders: true,
                store_type: "cafe_tea",
                status: "active",
                slug: "quan-test",
                profile_config: profileWithNewLogo,
              },
              error: null,
            };
          }),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ count: 0, error: null }),
        }),
      };
    });

    const updated = await updateOwnerStoreBranding(ownerContext.storeId, {
      branding: { logoUrl: newLogoUrl },
    });
    expect(updated.profileConfig.branding.logoUrl).toBe(newLogoUrl);
    expect(mocks.storageRemove).toHaveBeenCalledTimes(1);
    expect(mocks.storageRemove).toHaveBeenCalledWith([oldLogoPath]);
  });
});
