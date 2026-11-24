import { describe, expect, it, vi } from "vitest";
import { bootstrapKds, readKdsBootstrapEnv } from "../../scripts/lib/kds-bootstrap.mjs";

const storeId = "c0200000-0000-4000-8000-000000000001";
const config = {
  NEXT_PUBLIC_SUPABASE_URL: "https://dev.example.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test_only",
  KDS_BOOTSTRAP_EMAIL: "kds@example.invalid",
  KDS_BOOTSTRAP_PASSWORD: "Test-kds-bootstrap-123!",
  KDS_BOOTSTRAP_STORE_ID: storeId,
  KDS_BOOTSTRAP_TTL_DAYS: "30",
};

function fixture({ existing = false, grant = "granted", rpcError = null as object | null } = {}) {
  const user = { id: "kds-user", email: config.KDS_BOOTSTRAP_EMAIL, email_confirmed_at: "2026-11-24", app_metadata: { qr_kds_bootstrap_store_id: storeId } };
  const listUsers = vi.fn().mockResolvedValue({ data: { users: existing ? [user] : [] }, error: null });
  const createUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
  const rpc = vi.fn().mockImplementation((_fn: string, { p_auth_user_id }: { p_auth_user_id: string | null }) =>
    Promise.resolve({ data: p_auth_user_id ? grant : "ready", error: rpcError }));
  const client = { auth: { admin: { listUsers, createUser } }, rpc };
  return { makeClient: vi.fn(() => client), listUsers, createUser, rpc };
}

describe("trusted KDS startup bootstrap", () => {
  it("uses configured credentials as opt-in when the legacy flag is absent", () => {
    expect(readKdsBootstrapEnv(config)?.KDS_BOOTSTRAP_EMAIL).toBe(config.KDS_BOOTSTRAP_EMAIL);
    expect(readKdsBootstrapEnv({})).toBeNull();
  });

  it("creates a confirmed KDS user and grants access", async () => {
    const f = fixture();
    expect(await bootstrapKds(config, f.makeClient)).toEqual({ status: "created" });
    expect(f.createUser).toHaveBeenCalledWith(expect.objectContaining({ email: config.KDS_BOOTSTRAP_EMAIL, email_confirm: true }));
    expect(f.rpc).toHaveBeenLastCalledWith("kds_bootstrap_device", expect.objectContaining({ p_auth_user_id: "kds-user" }));
  });

  it("keeps an existing grant idempotent", async () => {
    const f = fixture({ existing: true, grant: "existing" });
    expect(await bootstrapKds(config, f.makeClient)).toEqual({ status: "existing" });
    expect(f.createUser).not.toHaveBeenCalled();
  });

  it("does not hide Auth or provisioning errors", async () => {
    const f = fixture({ rpcError: { code: "PGRST202" } });
    await expect(bootstrapKds(config, f.makeClient)).rejects.toMatchObject({ code: "migration_required" });
  });
});
