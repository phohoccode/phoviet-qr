import type {
  AssignStoreOwnerInput,
  CreateStoreAdminInput,
  ManageStoreKdsInput,
  ProvisionStoreKdsInput,
  SeedPresetAdminInput,
  UpdateStoreAdminInput,
  UpsertStorePayosInput,
} from "@/lib/validations/admin";
import type { SeedStorePresetResult } from "@/server/stores/seed-preset";
import type {
  AdminOverviewPayload,
  AdminStoreSummary,
} from "@/types/contracts/admin";

export class AdminApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "AdminApiError";
  }
}

async function requestJson<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await response.json().catch(() => null)) as {
    data?: T;
    error?: { code?: string; message?: string };
  } | null;

  if (!response.ok || !payload || payload.error) {
    throw new AdminApiError(
      payload?.error?.code ?? "INTERNAL_ERROR",
      payload?.error?.message ?? "Không thể hoàn tất yêu cầu. Vui lòng thử lại.",
      response.status,
    );
  }

  return payload.data as T;
}

export function fetchAdminOverview(): Promise<AdminOverviewPayload> {
  return requestJson<AdminOverviewPayload>("/api/admin/stores", {
    method: "GET",
  });
}

export function createAdminStoreApi(
  input: CreateStoreAdminInput,
): Promise<{ store: AdminStoreSummary; seedSummary: SeedStorePresetResult | null }> {
  return requestJson("/api/admin/stores", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAdminStoreApi(
  storeId: string,
  input: UpdateStoreAdminInput,
): Promise<AdminStoreSummary> {
  return requestJson(`/api/admin/stores/${encodeURIComponent(storeId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function assignStoreOwnerApi(
  storeId: string,
  input: AssignStoreOwnerInput,
): Promise<AdminStoreSummary> {
  return requestJson(
    `/api/admin/stores/${encodeURIComponent(storeId)}/owner`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export function provisionStoreKdsApi(
  storeId: string,
  input: ProvisionStoreKdsInput,
): Promise<AdminStoreSummary> {
  return requestJson(`/api/admin/stores/${encodeURIComponent(storeId)}/kds`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function manageStoreKdsApi(
  storeId: string,
  input: ManageStoreKdsInput,
): Promise<AdminStoreSummary> {
  return requestJson(`/api/admin/stores/${encodeURIComponent(storeId)}/kds`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function seedStorePresetApi(
  storeId: string,
  input: SeedPresetAdminInput,
): Promise<{ store: AdminStoreSummary; summary: SeedStorePresetResult }> {
  return requestJson(`/api/admin/stores/${encodeURIComponent(storeId)}/seed`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function upsertStorePayosApi(
  storeId: string,
  input: UpsertStorePayosInput,
): Promise<AdminStoreSummary> {
  return requestJson(`/api/admin/stores/${encodeURIComponent(storeId)}/payos`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function deleteStorePayosApi(
  storeId: string,
): Promise<AdminStoreSummary> {
  return requestJson(`/api/admin/stores/${encodeURIComponent(storeId)}/payos`, {
    method: "DELETE",
  });
}
