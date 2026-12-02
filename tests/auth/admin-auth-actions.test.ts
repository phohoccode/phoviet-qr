import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformAdminAccessError } from "../../src/server/auth/verify-platform-admin";

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  verifyPlatformAdmin: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
    },
  })),
}));

vi.mock("@/server/auth/verify-platform-admin", async (original) => ({
  ...(await original<
    typeof import("../../src/server/auth/verify-platform-admin")
  >()),
  verifyPlatformAdmin: mocks.verifyPlatformAdmin,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

import {
  signInPlatformAdminAction,
  signOutPlatformAdminAction,
} from "../../src/features/admin/auth-actions";

function makeForm(email: string, password: string) {
  const fd = new FormData();
  fd.set("email", email);
  fd.set("password", password);
  return fd;
}

describe("platform admin auth actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`NEXT_REDIRECT:${path}`);
    });
  });

  it("rejects non-admin users and revokes the local session", async () => {
    mocks.verifyPlatformAdmin.mockRejectedValueOnce(
      new PlatformAdminAccessError("forbidden"),
    );

    const res = await signInPlatformAdminAction(
      { status: "idle" },
      makeForm("owner@example.com", "SomePassword123"),
    );

    expect(res.status).toBe("error");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("redirects verified platform admins to /admin and signs out to /admin/login", async () => {
    mocks.verifyPlatformAdmin.mockResolvedValueOnce({
      authUserId: "admin-1",
      label: "Boss",
    });

    await expect(
      signInPlatformAdminAction(
        { status: "idle" },
        makeForm("boss@example.com", "StrongPass123"),
      ),
    ).rejects.toThrow("NEXT_REDIRECT:/admin");

    await expect(signOutPlatformAdminAction()).rejects.toThrow(
      "NEXT_REDIRECT:/admin/login",
    );
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
