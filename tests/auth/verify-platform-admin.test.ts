import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "../../src/lib/supabase/database";
import { verifyPlatformAdmin } from "../../src/server/auth/verify-platform-admin";
import { bootstrapPlatformAdmin } from "../../scripts/lib/platform-admin-bootstrap.mjs";

function adminFixture(
  userId: string | null,
  adminRow: unknown,
  dbError: unknown = null,
) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi
      .fn()
      .mockResolvedValue({ data: adminRow, error: dbError }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);

  const raw = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: userId ? { id: userId } : null },
        error: null,
      }),
    },
    from: vi.fn().mockReturnValue(query),
  };

  return {
    client: raw as unknown as SupabaseClient<Database>,
    raw,
    query,
  };
}

describe("platform admin verification", () => {
  it("returns null for anonymous requests without querying platform_admins", async () => {
    const f = adminFixture(null, null);
    expect(await verifyPlatformAdmin(f.client)).toBeNull();
    expect(f.raw.from).not.toHaveBeenCalled();
  });

  it("verifies active platform admin bound to auth.uid()", async () => {
    const f = adminFixture("admin-1", {
      auth_user_id: "admin-1",
      label: "Chủ hệ thống",
      active: true,
    });

    expect(await verifyPlatformAdmin(f.client)).toEqual({
      authUserId: "admin-1",
      label: "Chủ hệ thống",
    });
    expect(f.query.eq).toHaveBeenCalledWith("auth_user_id", "admin-1");
    expect(f.query.eq).toHaveBeenCalledWith("active", true);
  });

  it.each([
    null,
    { auth_user_id: "other-user", label: "x", active: true },
    { auth_user_id: "admin-1", label: "x", active: false },
  ])("denies missing, mismatched, or inactive platform admin", async (row) => {
    await expect(
      verifyPlatformAdmin(adminFixture("admin-1", row).client),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("fails closed on database or provider errors", async () => {
    await expect(
      verifyPlatformAdmin(
        adminFixture("admin-1", null, { message: "db down" }).client,
      ),
    ).rejects.toMatchObject({ code: "unavailable" });

    const f = adminFixture(null, null);
    f.raw.auth.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: { status: 0, message: "network" },
    } as never);
    await expect(verifyPlatformAdmin(f.client)).rejects.toMatchObject({
      code: "unavailable",
    });
    expect(f.raw.from).not.toHaveBeenCalled();
  });
});

describe("platform admin bootstrap", () => {
  const validServiceRole = `sb_secret_${"a".repeat(24)}`;

  it("returns disabled when PLATFORM_ADMIN_BOOTSTRAP_ENABLED is not enabled", async () => {
    expect(await bootstrapPlatformAdmin({})).toEqual({ status: "disabled" });
    expect(
      await bootstrapPlatformAdmin({
        PLATFORM_ADMIN_BOOTSTRAP_ENABLED: "false",
      }),
    ).toEqual({ status: "disabled" });
  });

  it("rejects invalid configuration without contacting Supabase", async () => {
    await expect(
      bootstrapPlatformAdmin({
        PLATFORM_ADMIN_BOOTSTRAP_ENABLED: "true",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:15421",
        SUPABASE_SERVICE_ROLE_KEY: validServiceRole,
        PLATFORM_ADMIN_BOOTSTRAP_EMAIL: "not-an-email",
        PLATFORM_ADMIN_BOOTSTRAP_PASSWORD: "short",
      }),
    ).rejects.toMatchObject({ code: "config_invalid" });
  });

  it("rejects account that already belongs to owner_members", async () => {
    const makeClient = vi.fn().mockReturnValue({
      auth: {
        admin: {
          listUsers: vi.fn().mockResolvedValue({
            data: {
              users: [
                {
                  id: "user-1",
                  email: "admin@example.com",
                  email_confirmed_at: "2026-12-02T00:00:00Z",
                },
              ],
            },
            error: null,
          }),
        },
      },
      from: (table: string) => {
        if (table === "platform_admins") {
          return {
            select: () => ({
              limit: () => Promise.resolve({ data: [], error: null }),
            }),
          };
        }
        if (table === "owner_members") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: { auth_user_id: "user-1" },
                    error: null,
                  }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    });

    await expect(
      bootstrapPlatformAdmin(
        {
          PLATFORM_ADMIN_BOOTSTRAP_ENABLED: "true",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:15421",
          SUPABASE_SERVICE_ROLE_KEY: validServiceRole,
          PLATFORM_ADMIN_BOOTSTRAP_EMAIL: "admin@example.com",
          PLATFORM_ADMIN_BOOTSTRAP_PASSWORD: "StrongAdminPassword123",
        },
        makeClient as never,
      ),
    ).rejects.toMatchObject({ code: "role_conflict" });
  });

  it("creates and links a new platform admin cleanly", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const makeClient = vi.fn().mockReturnValue({
      auth: {
        admin: {
          listUsers: vi.fn().mockResolvedValue({
            data: { users: [] },
            error: null,
          }),
          createUser: vi.fn().mockResolvedValue({
            data: {
              user: {
                id: "new-admin-id",
                email_confirmed_at: "2026-12-02T00:00:00Z",
              },
            },
            error: null,
          }),
        },
      },
      from: (table: string) => {
        if (table === "platform_admins") {
          return {
            select: () => ({
              limit: () => Promise.resolve({ data: [], error: null }),
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: null, error: null }),
              }),
            }),
            insert,
          };
        }
        if (table === "owner_members") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: null, error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    });

    const result = await bootstrapPlatformAdmin(
      {
        PLATFORM_ADMIN_BOOTSTRAP_ENABLED: "true",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:15421",
        SUPABASE_SERVICE_ROLE_KEY: validServiceRole,
        PLATFORM_ADMIN_BOOTSTRAP_EMAIL: "boss@example.com",
        PLATFORM_ADMIN_BOOTSTRAP_PASSWORD: "StrongAdminPassword123",
        PLATFORM_ADMIN_BOOTSTRAP_LABEL: "Chủ Code",
      },
      makeClient as never,
    );

    expect(result).toEqual({ status: "created" });
    expect(insert).toHaveBeenCalledWith({
      auth_user_id: "new-admin-id",
      label: "Chủ Code",
      active: true,
    });
  });
});
