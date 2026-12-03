import "server-only";
import { NextResponse } from "next/server";
import type { ApiErrorCode, ApiErrorDetails, ApiResponse } from "@contracts";
import { apiFailure, ApiFault } from "@/server/security/api";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";

const errors = {
  TABLE_IN_USE: [409, "Bàn đang có người sử dụng. Vui lòng liên hệ nhân viên để được hỗ trợ."],
  GUEST_GRANT_EXPIRED: [410, "Lượt xác nhận đã hết hạn. Vui lòng liên hệ nhân viên để được hỗ trợ."],
  INVALID_QR: [404, "Mã QR không hợp lệ hoặc đã bị khóa."],
  UNAUTHORIZED: [401, "Vui lòng quét lại mã QR và xác nhận để tiếp tục."],
  FORBIDDEN: [403, "Bạn không có quyền thực hiện thao tác này."],
  SESSION_REQUIRED: [403, "Vui lòng nhập mã PIN bàn."],
  SESSION_EXPIRED: [410, "Lượt phục vụ tại bàn đã kết thúc hoặc hết thời hạn truy cập."],
  SESSION_CHECKOUT_PENDING: [409, "Bàn đang thanh toán, chưa thể đặt thêm món."],
  OUT_OF_STOCK: [409, "Một số món trong giỏ không còn bán."],
  ITEM_UNAVAILABLE: [409, "Một số món trong giỏ không còn bán. Vui lòng chọn lại."],
  PRICE_CHANGED: [409, "Thực đơn đã thay đổi. Vui lòng xem lại giỏ hàng."],
  STORE_NOT_ACCEPTING_ORDERS: [409, "Quán đang tạm dừng nhận đơn."],
  DUPLICATE_REQUEST_CONFLICT: [409, "Đơn vừa có thay đổi. Vui lòng kiểm tra lại."],
  INVALID_STATE_TRANSITION: [409, "Không thể thực hiện thao tác này với trạng thái đơn hiện tại. Vui lòng tải lại đơn."],
  ORDER_NOT_FOUND: [404, "Không tìm thấy đơn hàng."],
  VALIDATION_ERROR: [422, "Thông tin món hoặc tổng tiền chưa hợp lệ. Vui lòng kiểm tra lại giỏ hàng."],
  VARIANT_REQUIRED: [422, "Vui lòng chọn size món."],
  VARIANT_NOT_FOUND: [404, "Không tìm thấy size món."],
  VARIANT_UNAVAILABLE: [409, "Size món này hiện đã tạm hết."],
  INVALID_VARIANT_PRICE: [422, "Giá size không hợp lệ."],
  MENU_PRICE_CHANGED: [409, "Giá món hoặc size đã thay đổi."],
  RATE_LIMITED: [429, "Bạn thao tác quá nhanh. Vui lòng thử lại sau."],
  INTERNAL_ERROR: [500, "Hệ thống tạm thời gián đoạn. Vui lòng thử lại sau."],
} as const satisfies Partial<Record<ApiErrorCode, readonly [number, string]>>;
type OrderErrorCode = keyof typeof errors;
export class OrderFault extends Error {
  constructor(public readonly code: OrderErrorCode, public readonly details?: ApiErrorDetails) { super(errors[code][1]); }
}
export async function executeOrder<T>(action: "create" | "get", input: Record<string, unknown>): Promise<T> {
  try {
    const client = getServiceRoleSupabaseClient(15000);
    const { data, error } = await client.rpc("p3_order_execute", { action, input });
    if (error || !data || typeof data !== "object") throw new OrderFault("INTERNAL_ERROR");
    if (data.error) {
      const code: OrderErrorCode = Object.hasOwn(errors, data.error) ? data.error : "INTERNAL_ERROR";
      const details: ApiErrorDetails | undefined = code === "RATE_LIMITED"
        ? { retryAfterSeconds: Math.max(1, Math.min(60, Number(data.retryAfterSeconds) || 60)) }
        : code === "ITEM_UNAVAILABLE" ? { menuItemIds: Array.isArray(data.menuItemIds) ? data.menuItemIds.filter((id: unknown) => typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id)).slice(0, 100) : [] }
        : code === "INVALID_STATE_TRANSITION" ? { field: "orderType" } : undefined;
      throw new OrderFault(code, details);
    }
    if (!data.data || typeof data.data !== "object") throw new OrderFault("INTERNAL_ERROR");
    return data.data as T;
  } catch (error) {
    if (error instanceof OrderFault) throw error;
    throw new OrderFault("INTERNAL_ERROR");
  }
}
export function orderFailure(error: unknown): NextResponse<ApiResponse<never>> {
  if (!(error instanceof OrderFault)) return apiFailure(error instanceof ApiFault ? error : new ApiFault("INTERNAL_ERROR"));
  if (error.code === "INTERNAL_ERROR") return apiFailure(new ApiFault("INTERNAL_ERROR"));
  const response = NextResponse.json({ data: null, error: { code: error.code, message: error.message,
    ...(error.details ? { details: error.details } : {}) } }, { status: errors[error.code][0] });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Content-Type-Options", "nosniff");
  if (error.code === "RATE_LIMITED") response.headers.set("Retry-After", String(error.details?.retryAfterSeconds ?? 60));
  return response;
}
