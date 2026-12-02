import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { ApiFault } from "../../src/server/security/api";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listOverview: vi.fn(),
  createStore: vi.fn(),
  updateStore: vi.fn(),
  assignOwner: vi.fn(),
  provisionKds: vi.fn(),
  manageKds: vi.fn(),
  seedPreset: vi.fn(),
  upsertPayos: vi.fn(),
  deletePayos: vi.fn(),
}));

vi.mock("@/server/security/platform-admin", () => ({
  requireApiPlatformAdmin: mocks.requireAdmin,
}));

vi.mock("@/server/admin/service", () => ({
  listAdminOverview: mocks.listOverview,
  createAdminStore: mocks.createStore,
  updateAdminStore: mocks.updateStore,
  assignStoreOwnerByAdmin: mocks.assignOwner,
  provisionStoreKdsByAdmin: mocks.provisionKds,
  manageStoreKdsDeviceByAdmin: mocks.manageKds,
  seedStorePresetByAdmin: mocks.seedPreset,
  upsertStorePayosByAdmin: mocks.upsertPayos,
  deleteStorePayosByAdmin: mocks.deletePayos,
}));

import { GET as listStores, POST as createStore } from "../../src/app/api/admin/stores/route";
import { PATCH as updateStore } from "../../src/app/api/admin/stores/[id]/route";
import { POST as assignOwner } from "../../src/app/api/admin/stores/[id]/owner/route";
import { POST as provisionKds, PATCH as manageKds } from "../../src/app/api/admin/stores/[id]/kds/route";
import { POST as seedPreset } from "../../src/app/api/admin/stores/[id]/seed/route";
import { PUT as upsertPayos, DELETE as deletePayos } from "../../src/app/api/admin/stores/[id]/payos/route";

const storeId = "c0200000-0000-4000-8000-000000000001";
const origin = "http://localhost:3000";

function makeReq(path: string, method: string, body?: unknown, customOrigin = origin) {
  return new NextRequest(`${origin}${path}`, {
    method,
    headers: {
      origin: customOrigin,
      host: "localhost:3000",
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("admin API security boundaries & routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.APP_ORIGIN = origin;
    mocks.requireAdmin.mockResolvedValue({
      authUserId: "admin-1",
      label: "Platform Boss",
    });
  });

  it("denies unauthenticated and non-admin requests", async () => {
    mocks.requireAdmin.mockRejectedValueOnce(new ApiFault("UNAUTHORIZED"));
    const res1 = await listStores(makeReq("/api/admin/stores", "GET"));
    expect(res1.status).toBe(401);
    expect(mocks.listOverview).not.toHaveBeenCalled();

    mocks.requireAdmin.mockRejectedValueOnce(new ApiFault("FORBIDDEN"));
    const res2 = await createStore(
      makeReq("/api/admin/stores", "POST", {
        name: "Quán Cafe",
        storeType: "cafe_tea",
      }),
    );
    expect(res2.status).toBe(403);
    expect(mocks.createStore).not.toHaveBeenCalled();
  });

  it("rejects cross-origin mutations and query strings without calling admin service", async () => {
    const crossOrigin = await createStore(
      makeReq(
        "/api/admin/stores",
        "POST",
        { name: "X", storeType: "cafe_tea" },
        "https://evil.example",
      ),
    );
    expect(crossOrigin.status).toBe(403);
    expect(mocks.createStore).not.toHaveBeenCalled();

    const withQuery = await listStores(
      makeReq("/api/admin/stores?extra=1", "GET"),
    );
    expect(withQuery.status).toBe(400);
    expect(mocks.listOverview).not.toHaveBeenCalled();
  });

  it("rejects malformed payloads at schema boundary", async () => {
    const invalidCreate = await createStore(
      makeReq("/api/admin/stores", "POST", {
        name: "",
        storeType: "invalid_type",
      }),
    );
    expect(invalidCreate.status).toBe(400);
    expect(mocks.createStore).not.toHaveBeenCalled();

    const invalidPatch = await updateStore(
      makeReq(`/api/admin/stores/${storeId}`, "PATCH", {}),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(invalidPatch.status).toBe(400);
    expect(mocks.updateStore).not.toHaveBeenCalled();
  });

  it("serves verified admin requests with private/no-store headers", async () => {
    mocks.listOverview.mockResolvedValueOnce({
      stores: [],
      auditLogs: [],
      storeTypes: [],
    });
    const listRes = await listStores(makeReq("/api/admin/stores", "GET"));
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("Cache-Control")).toBe("private, no-store");

    mocks.createStore.mockResolvedValueOnce({
      store: { id: storeId, name: "Cafe Mới" },
      seedSummary: null,
    });
    const createRes = await createStore(
      makeReq("/api/admin/stores", "POST", {
        name: "Cafe Mới",
        storeType: "cafe_tea",
      }),
    );
    expect(createRes.status).toBe(201);
    expect(mocks.createStore).toHaveBeenCalledTimes(1);

    mocks.updateStore.mockResolvedValueOnce({ id: storeId, status: "suspended" });
    const patchRes = await updateStore(
      makeReq(`/api/admin/stores/${storeId}`, "PATCH", { status: "suspended" }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(patchRes.status).toBe(200);

    mocks.assignOwner.mockResolvedValueOnce({ id: storeId });
    const ownerRes = await assignOwner(
      makeReq(`/api/admin/stores/${storeId}/owner`, "POST", {
        email: "owner@example.com",
        password: "Password123",
      }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(ownerRes.status).toBe(200);

    mocks.provisionKds.mockResolvedValueOnce({ id: storeId });
    const kdsRes = await provisionKds(
      makeReq(`/api/admin/stores/${storeId}/kds`, "POST", {
        email: "kds@example.com",
        password: "StrongKdsPassword123",
      }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(kdsRes.status).toBe(201);

    mocks.manageKds.mockResolvedValueOnce({ id: storeId });
    const manageKdsRes = await manageKds(
      makeReq(`/api/admin/stores/${storeId}/kds`, "PATCH", {
        action: "revoke",
        authUserId: "c0200000-0000-4000-8000-000000000099",
      }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(manageKdsRes.status).toBe(200);

    mocks.seedPreset.mockResolvedValueOnce({
      store: { id: storeId },
      summary: { tablesCreated: 4 },
    });
    const seedRes = await seedPreset(
      makeReq(`/api/admin/stores/${storeId}/seed`, "POST", {
        storeType: "cafe_tea",
      }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(seedRes.status).toBe(200);

    // PayOS vault routes: security checks + happy path
    const payosCrossOrigin = await upsertPayos(
      makeReq(
        `/api/admin/stores/${storeId}/payos`,
        "PUT",
        {
          clientId: "client-1",
          apiKey: "api-1",
          checksumKey: "chk-1",
          accountNumber: "1903686868",
        },
        "https://evil.example",
      ),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(payosCrossOrigin.status).toBe(403);
    expect(mocks.upsertPayos).not.toHaveBeenCalled();

    const payosInvalidAccount = await upsertPayos(
      makeReq(`/api/admin/stores/${storeId}/payos`, "PUT", {
        clientId: "client-1",
        accountNumber: "NOT_DIGITS",
      }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(payosInvalidAccount.status).toBe(400);
    expect(mocks.upsertPayos).not.toHaveBeenCalled();

    mocks.upsertPayos.mockResolvedValueOnce({
      id: storeId,
      payosConfigured: true,
    });
    const payosPutRes = await upsertPayos(
      makeReq(`/api/admin/stores/${storeId}/payos`, "PUT", {
        clientId: "client-1",
        apiKey: "api-1",
        checksumKey: "chk-1",
        accountNumber: "1903686868",
        returnOrigin: "https://phoviet.work",
        enabled: true,
      }),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(payosPutRes.status).toBe(200);
    expect(payosPutRes.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.upsertPayos).toHaveBeenCalledTimes(1);

    mocks.deletePayos.mockResolvedValueOnce({
      id: storeId,
      payosConfigured: false,
    });
    const payosDelRes = await deletePayos(
      makeReq(`/api/admin/stores/${storeId}/payos`, "DELETE"),
      { params: Promise.resolve({ id: storeId }) },
    );
    expect(payosDelRes.status).toBe(200);
    expect(mocks.deletePayos).toHaveBeenCalledTimes(1);
  });
});
