import type { OwnerMenuView, OwnerMenuItem, OwnerMenuCategory, CreateMenuItemInput, PatchMenuItemInput, CreateMenuCategoryInput, PatchMenuCategoryInput, OpenTableSessionInput, OwnerSessionOpenedView, OrderingSettingsView, PatchOrderingSettingsInput, ApiResponse } from "@contracts";
import { menuRequest, MenuApiError } from "@/features/customer/api-client";
import { prepareMenuImage } from "./menu-image";
import type { OwnerTablePinView, RotateTablePinInput } from "@contracts";
import type { TableBillView, SettleSessionInput, SessionSettlementResult, CloseEmptySessionInput, SessionLifecycleResult } from "@contracts";
import type { OwnerOrdersQuery, OwnerOrdersView, OwnerOrdersSyncInput, OwnerOrdersSyncView, RequestCommand, OrderDetail, OrderTransitionInput, CompleteOrderInput, ServeOrderItemsInput } from "@contracts";
import type { OwnerTableList, OwnerTable, OwnerQrCode, CreateTableInput, UpdateTableInput, WriteQrInput, RotateQrInput } from "@/types/contracts/table-qr";
import type { CancelOwnerOrderInput, CancelOwnerOrderResult } from '@contracts';
import type {
  PatchStoreBankTransferInput,
  StoreBankTransferSettingsView,
} from '@/lib/validations/bank-transfer-settings';
import type { OwnerStoreProfilePatch } from '@/lib/validations/store-profile';
import type { StoreRuntimeRecord } from '@/types/contracts/store-profile';
import type { AdminStorePayosConfigSummary } from '@/types/contracts/admin';
import type {
  OwnerAddTableOrderInput,
  OwnerAddTableOrderResult,
} from '@/lib/validations/owner-table-orders';
export { MenuApiError };
export const fetchOwnerMenu = (includeInactive = true): Promise<OwnerMenuView> => menuRequest(`/api/owner/menu?includeInactive=${includeInactive}`);
export const createMenuItem = (input: CreateMenuItemInput): Promise<OwnerMenuItem> => menuRequest("/api/owner/menu", "POST", input);
export const updateMenuItem = (id: string, input: PatchMenuItemInput): Promise<OwnerMenuItem> => menuRequest(`/api/owner/menu/${encodeURIComponent(id)}`, "PATCH", input);
export const fetchCategories = (): Promise<OwnerMenuCategory[]> => menuRequest("/api/owner/menu/categories");
export const createCategory = (input: CreateMenuCategoryInput): Promise<OwnerMenuCategory> => menuRequest("/api/owner/menu/categories", "POST", input);
export const updateCategory = (id: string, input: PatchMenuCategoryInput): Promise<OwnerMenuCategory> => menuRequest(`/api/owner/menu/categories/${encodeURIComponent(id)}`, "PATCH", input);
export const fetchOwnerTables = (tableId?: string, signal?: AbortSignal): Promise<OwnerTableList> => menuRequest(`/api/owner/tables${tableId ? `?tableId=${encodeURIComponent(tableId)}` : ""}`, "GET", undefined, signal);
export const createOwnerTable = (input: CreateTableInput): Promise<OwnerTable> => menuRequest("/api/owner/tables", "POST", input);
export const updateOwnerTable = (id: string, input: UpdateTableInput): Promise<OwnerTable> => menuRequest(`/api/owner/tables/${encodeURIComponent(id)}`, "PATCH", input);
export const fetchOwnerQrCodes = (signal?: AbortSignal): Promise<OwnerQrCode[]> => menuRequest("/api/owner/qr-codes", "GET", undefined, signal);
export const writeOwnerQrCode = (input: WriteQrInput): Promise<OwnerQrCode> => menuRequest("/api/owner/qr-codes", "POST", input);
export const rotateOwnerQrCode = (id: string, input: RotateQrInput): Promise<OwnerQrCode> => menuRequest(`/api/owner/qr-codes/${encodeURIComponent(id)}/rotate`, "POST", input);
export const openOwnerTableSession = (tableId: string, input: OpenTableSessionInput): Promise<OwnerSessionOpenedView> => menuRequest(`/api/owner/tables/${encodeURIComponent(tableId)}/sessions`, "POST", input);
export const revealOwnerTablePin = (sessionId: string): Promise<OwnerTablePinView> => menuRequest(`/api/owner/table-sessions/${encodeURIComponent(sessionId)}/pin/reveal`, "POST", {});
export const rotateOwnerTablePin = (sessionId: string, input: RotateTablePinInput): Promise<OwnerTablePinView> => menuRequest(`/api/owner/table-sessions/${encodeURIComponent(sessionId)}/pin/rotate`, "POST", input);
export function getOwnerOrders(query: OwnerOrdersQuery = {}, signal?: AbortSignal): Promise<OwnerOrdersView> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, String(value));
  return menuRequest(`/api/owner/orders${params.size ? `?${params}` : ""}`, "GET", undefined, signal);
}
export const syncOwnerOrders = (input: OwnerOrdersSyncInput, signal?: AbortSignal): Promise<OwnerOrdersSyncView> =>
  menuRequest('/api/owner/orders/sync', 'POST', input, signal);
export const claimNextOrder = (input: RequestCommand): Promise<OrderDetail | null> => menuRequest("/api/owner/queue/claim-next", "POST", input);
export const markOrderReady = (id: string, input: OrderTransitionInput): Promise<OrderDetail> => menuRequest(`/api/owner/orders/${encodeURIComponent(id)}/ready`, "POST", input);
export const cancelOwnerOrder = (id:string,input:CancelOwnerOrderInput):Promise<CancelOwnerOrderResult> => menuRequest(`/api/owner/orders/${encodeURIComponent(id)}/cancel`,'POST',input);
export const completeOrder = (id: string, input: CompleteOrderInput): Promise<OrderDetail> => menuRequest(`/api/owner/orders/${encodeURIComponent(id)}/complete`, "POST", input);
export const serveOrderItems = (id: string, input: ServeOrderItemsInput): Promise<OrderDetail> => menuRequest(`/api/owner/orders/${encodeURIComponent(id)}/serve-items`, "POST", input);
export const confirmOwnerCashPayment = (
  orderId: string,
  input: { requestId: string; receivedConfirmed: true }
): Promise<OrderDetail> =>
  menuRequest(
    `/api/owner/orders/${encodeURIComponent(orderId)}/confirm-cash-payment`,
    "POST",
    input
  );
export const fetchOwnerSessionBill = (id: string, signal?: AbortSignal): Promise<TableBillView> => menuRequest(`/api/owner/table-sessions/${encodeURIComponent(id)}/bill`, "GET", undefined, signal);
export const settleOwnerSession = (id: string, input: SettleSessionInput): Promise<SessionSettlementResult> => menuRequest(`/api/owner/table-sessions/${encodeURIComponent(id)}/settle`, "POST", input);
export const closeEmptyOwnerSession = (id: string, input: CloseEmptySessionInput): Promise<SessionLifecycleResult> => menuRequest(`/api/owner/table-sessions/${encodeURIComponent(id)}/close-empty`, "POST", input);
export const createOwnerTableSessionOrder = (
  sessionId: string,
  input: OwnerAddTableOrderInput,
): Promise<OwnerAddTableOrderResult> =>
  menuRequest(
    `/api/owner/table-sessions/${encodeURIComponent(sessionId)}/orders`,
    "POST",
    input,
  );
export const fetchOrderingSettings = (): Promise<OrderingSettingsView> => menuRequest("/api/owner/settings/ordering");
export const patchOrderingSettings = (input: PatchOrderingSettingsInput): Promise<OrderingSettingsView> => menuRequest("/api/owner/settings/ordering", "PATCH", input);
export const fetchStoreBankTransferSettings = (): Promise<StoreBankTransferSettingsView> =>
  menuRequest("/api/owner/settings/bank-transfer");
export const patchStoreBankTransferSettings = (
  input: PatchStoreBankTransferInput,
): Promise<StoreBankTransferSettingsView> =>
  menuRequest("/api/owner/settings/bank-transfer", "PATCH", input);

export const patchOwnerStoreProfile = (
  input: OwnerStoreProfilePatch,
): Promise<StoreRuntimeRecord> =>
  menuRequest("/api/owner/settings/store-profile", "PATCH", input);

export const fetchOwnerPayosStatus = (): Promise<AdminStorePayosConfigSummary> =>
  menuRequest("/api/owner/settings/payos-status");

// Owner Hotfix 01: Xóa bàn trống, xóa danh mục, xóa món ăn, upload ảnh món
export const deleteOwnerTable = (id: string): Promise<{ success: boolean } | void> =>
  menuRequest(`/api/owner/tables/${encodeURIComponent(id)}`, "DELETE");
export const deleteCategory = (id: string): Promise<{ success: boolean } | void> =>
  menuRequest(`/api/owner/menu/categories/${encodeURIComponent(id)}`, "DELETE");
export const deleteMenuItem = (id: string): Promise<{ success: boolean } | void> =>
  menuRequest(`/api/owner/menu/${encodeURIComponent(id)}`, "DELETE");
export const uploadMenuItemImage = async (file: File): Promise<{ url: string }> => {
  const formData = new FormData();
  formData.append("file", await prepareMenuImage(file));
  const res = await fetch("/api/owner/menu/upload", {
    method: "POST",
    body: formData,
    credentials: "include",
    cache: "no-store",
  });
  const payload: ApiResponse<{ url: string }> | null = await res.json().catch(() => null);
  if (!res.ok || !payload || payload.error !== null || !payload.data?.url) {
    throw new MenuApiError(res.status, payload?.error ?? { code: "UPLOAD_FAILED", message: "Không thể tải ảnh lên. Vui lòng thử lại sau." });
  }
  return payload.data;
};

export const uploadStoreLogoImage = async (file: File): Promise<{ url: string }> => {
  const formData = new FormData();
  formData.append("file", await prepareMenuImage(file));
  const res = await fetch("/api/owner/settings/store-profile/logo", {
    method: "POST",
    body: formData,
    credentials: "include",
    cache: "no-store",
  });
  const payload: ApiResponse<{ url: string }> | null = await res.json().catch(() => null);
  if (!res.ok || !payload || payload.error !== null || !payload.data?.url) {
    throw new MenuApiError(res.status, payload?.error ?? { code: "UPLOAD_FAILED", message: "Không thể tải logo lên. Vui lòng thử lại sau." });
  }
  return payload.data;
};

export const recoverOwnerTableSession = (
  sessionId: string,
  input: {
    challenge: string;
    requestId: string;
    expectedVersion: number;
    reason: string;
    confirm: true;
  }
): Promise<{ sessionId: string; sessionVersion: number; revokedOldDevice: boolean; transferredAt: string }> =>
  menuRequest(`/api/owner/table-sessions/${encodeURIComponent(sessionId)}/recover`, "POST", input);


