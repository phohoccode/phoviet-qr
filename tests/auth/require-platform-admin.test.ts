import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  verify: vi.fn(),
  redirect: vi.fn(),
  rethrow: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: mocks.createClient,
}));
vi.mock("@/server/auth/verify-platform-admin", async (original) => ({
  ...(await original<
    typeof import("../../src/server/auth/verify-platform-admin")
  >()),
  verifyPlatformAdmin: mocks.verify,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  unstable_rethrow: mocks.rethrow,
}));

import {
  getCurrentPlatformAdmin,
  requirePlatformAdmin,
} from "../../src/server/auth/require-platform-admin";
import { PlatformAdminAccessError } from "../../src/server/auth/verify-platform-admin";
import { requireApiPlatformAdmin } from "../../src/server/security/platform-admin";

beforeEach(() => {
  mocks.rethrow.mockReset();
  mocks.createClient.mockResolvedValue({});
  mocks.verify.mockResolvedValue(null);
  mocks.redirect.mockImplementation((path) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  });
});

describe("platform admin page & api guards", () => {
  it("redirects guests to /admin/login and non-admins to access_denied", async () => {
    await expect(requirePlatformAdmin()).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login",
    );

    mocks.verify.mockRejectedValueOnce(new PlatformAdminAccessError("forbidden"));
    await expect(requirePlatformAdmin()).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login?reason=access_denied",
    );
  });

  it("returns verified platform admin context on page guard", async () => {
    mocks.verify.mockResolvedValueOnce({
      authUserId: "admin-1",
      label: "Root",
    });
    expect(await requirePlatformAdmin()).toEqual({
      authUserId: "admin-1",
      label: "Root",
    });
  });

  it("handles refresh_required cleanly without losing cookies", async () => {
    mocks.createClient.mockImplementationOnce(async (options) => {
      options.onRefreshRequired?.();
      return {};
    });
    mocks.verify.mockResolvedValueOnce({
      authUserId: "admin-1",
      label: "Root",
    });
    await expect(getCurrentPlatformAdmin()).rejects.toMatchObject({
      code: "refresh_required",
    });
  });

  it("maps API auth states to UNAUTHORIZED, FORBIDDEN, and INTERNAL_ERROR", async () => {
    await expect(requireApiPlatformAdmin()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    mocks.verify.mockRejectedValueOnce(new PlatformAdminAccessError("forbidden"));
    await expect(requireApiPlatformAdmin()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });

    mocks.verify.mockRejectedValueOnce(new PlatformAdminAccessError("unavailable"));
    await expect(requireApiPlatformAdmin()).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });

    mocks.verify.mockResolvedValueOnce({
      authUserId: "admin-1",
      label: "Root",
    });
    expect(await requireApiPlatformAdmin()).toEqual({
      authUserId: "admin-1",
      label: "Root",
    });
  });
});
