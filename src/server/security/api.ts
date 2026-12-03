import { traceEvent } from "@/server/security/trace";
import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { ApiErrorCode, ApiErrorDetails, ApiResponse } from "@contracts";

const messages: Partial<Record<ApiErrorCode, string>> = {
  TABLE_IN_USE: "Bàn đang có người sử dụng. Vui lòng liên hệ nhân viên để được hỗ trợ.",
  GUEST_GRANT_EXPIRED: "Lượt xác nhận đã hết hạn. Vui lòng liên hệ nhân viên để được hỗ trợ.",
  CATEGORY_NOT_EMPTY: "Danh mục vẫn còn món. Hãy chuyển món trước khi xóa danh mục.",
  ITEM_UNAVAILABLE: "Một số món trong giỏ không còn bán. Vui lòng chọn lại.",
  FILE_TOO_LARGE: "Ảnh vượt quá dung lượng cho phép.",
  UNSUPPORTED_MEDIA_TYPE: "Định dạng ảnh không được hỗ trợ.",
  UPLOAD_FAILED: "Không thể tải ảnh lên. Vui lòng thử lại.",
  BILL_CHANGED: "Hóa đơn vừa thay đổi. Vui lòng tải lại và kiểm tra trước khi thu tiền.",
  SESSION_ORDERS_OUTSTANDING: "Còn đơn chưa phục vụ xong. Hoàn tất giao món trước khi thu tiền.",
  INVALID_PICKUP_CODE: "Mã nhận món không hợp lệ hoặc đã hết hạn.",
  PICKUP_NOT_ALLOWED: "Đơn chưa đủ điều kiện giao món.",
  PICKUP_CREDENTIAL_UNAVAILABLE: "Chưa thể xác nhận mã nhận món. Vui lòng thử lại sau.",
  ORDER_ALREADY_COMPLETED: "Đơn đã được giao.",
  ORDER_ALREADY_CANCELLED: "Đơn đã được hủy. Vui lòng tải lại danh sách.",
  ORDER_VERSION_CONFLICT: "Đơn hàng vừa thay đổi. Vui lòng tải lại trước khi hủy.",
  PAYMENT_PROVIDER_UNAVAILABLE: "Thanh toán trực tuyến chưa sẵn sàng. Vui lòng liên hệ quán.",
  PAYMENT_REVIEW_REQUIRED: "Giao dịch đang cần kiểm tra lại. Vui lòng không chuyển tiền thêm.",
  INVALID_QR: "Mã QR không hợp lệ hoặc đã bị khóa.",
  SESSION_REQUIRED: "Vui lòng nhập mã PIN bàn.",
  SESSION_EXPIRED: "Lượt phục vụ tại bàn đã kết thúc hoặc hết thời hạn truy cập.",
  SESSION_CHECKOUT_PENDING: "Bàn đang thanh toán, chưa thể đặt thêm món.",
  SESSION_STATE_CHANGED: "Trạng thái bàn vừa thay đổi. Vui lòng tải lại.",
  SESSION_ALREADY_CLOSED: "Bàn đã được đóng từ thiết bị khác.",
  SESSION_HAS_ORDERS: "Bàn đã có đơn hàng nên không thể đóng bàn trống.",
  PAYMENT_PENDING: "Bàn đang có thanh toán chờ xử lý. Vui lòng kiểm tra trước khi đóng.",
  RECEIPT_NOT_READY: "Hóa đơn chưa sẵn sàng. Vui lòng thử lại sau.",
  RECEIPT_ACCESS_DENIED: "Bạn không có quyền xem hóa đơn này.",
  RECEIPT_EXPIRED: "Hóa đơn đã hết thời hạn xem.",
  INVALID_SESSION_CODE: "Mã PIN không chính xác.",
  INVALID_STATE_TRANSITION: "Bàn chưa sẵn sàng hoặc đã được mở.",
  RESOURCE_NOT_FOUND: "Không tìm thấy thông tin.",
  UNAUTHORIZED: "Vui lòng đăng nhập lại để tiếp tục.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  VALIDATION_ERROR: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.",
  DUPLICATE_REQUEST_CONFLICT: "Đơn vừa có thay đổi. Vui lòng kiểm tra lại.",
  RATE_LIMITED: "Bạn thao tác quá nhanh. Vui lòng thử lại sau.",
  LOCATION_REQUIRED: "Vui lòng chia sẻ vị trí để xác nhận bàn.",
  LOCATION_OUTSIDE_ALLOWED_AREA: "Bạn đang ở ngoài khu vực phục vụ của quán.",
  LOCATION_ACCURACY_INSUFFICIENT: "Vị trí chưa đủ chính xác. Vui lòng thử lại.",
  INTERNAL_ERROR: "Hệ thống tạm thời gián đoạn. Vui lòng thử lại sau.",
};
const statuses: Partial<Record<ApiErrorCode, number>> = {
  TABLE_IN_USE: 409, GUEST_GRANT_EXPIRED: 410, CATEGORY_NOT_EMPTY: 409, ITEM_UNAVAILABLE: 409,
  FILE_TOO_LARGE: 413, UNSUPPORTED_MEDIA_TYPE: 415, UPLOAD_FAILED: 503,
  BILL_CHANGED: 409, SESSION_ORDERS_OUTSTANDING: 409,
  INVALID_PICKUP_CODE: 422, PICKUP_NOT_ALLOWED: 409,
  PICKUP_CREDENTIAL_UNAVAILABLE: 503, ORDER_ALREADY_COMPLETED: 409,
  ORDER_ALREADY_CANCELLED: 409, ORDER_VERSION_CONFLICT: 409,
  PAYMENT_PROVIDER_UNAVAILABLE: 503, PAYMENT_REVIEW_REQUIRED: 409,
  INVALID_QR: 404, RESOURCE_NOT_FOUND: 404, SESSION_REQUIRED: 403, SESSION_EXPIRED: 410,
  SESSION_CHECKOUT_PENDING: 409, SESSION_STATE_CHANGED: 409, SESSION_ALREADY_CLOSED: 409, SESSION_HAS_ORDERS: 409,
  PAYMENT_PENDING: 409, INVALID_SESSION_CODE: 422, INVALID_STATE_TRANSITION: 409,
  RECEIPT_NOT_READY: 409, RECEIPT_ACCESS_DENIED: 403, RECEIPT_EXPIRED: 410,
  UNAUTHORIZED: 401, FORBIDDEN: 403, VALIDATION_ERROR: 400, DUPLICATE_REQUEST_CONFLICT: 409,
  RATE_LIMITED: 429, LOCATION_REQUIRED: 422, LOCATION_OUTSIDE_ALLOWED_AREA: 422, LOCATION_ACCURACY_INSUFFICIENT: 422, INTERNAL_ERROR: 500,
};
export class ApiFault extends Error {
  constructor(public readonly code: ApiErrorCode, public readonly details?: ApiErrorDetails) {
    super(messages[code] ?? messages.INTERNAL_ERROR);
  }
}
export function apiFailure(error: unknown): NextResponse<ApiResponse<never>> {
  const fault = error instanceof ApiFault ? error : new ApiFault("INTERNAL_ERROR");
  if (fault.code === "INTERNAL_ERROR") traceEvent("api.internal_failure");
  const response = NextResponse.json({ data: null, error: {
    code: fault.code, message: fault.message, ...(fault.details ? { details: fault.details } : {}),
  } }, { status: statuses[fault.code] ?? 500 });
  privateHeaders(response);
  if (fault.code === "RATE_LIMITED") response.headers.set("Retry-After", String(fault.details?.retryAfterSeconds ?? 60));
  return response;
}
export function apiSuccess<T>(data: T, status = 200): NextResponse<ApiResponse<T>> {
  const response = NextResponse.json({ data, error: null }, { status });
  privateHeaders(response);
  return response;
}
function privateHeaders(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Content-Type-Options", "nosniff");
}
export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiFault("VALIDATION_ERROR");
  return result.data;
}
export function noQuery(request: Request) {
  if (new URL(request.url).search) throw new ApiFault("VALIDATION_ERROR");
}
export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  // Never construct the trusted origin from a caller-controlled forwarded header.
  const expected = process.env.APP_ORIGIN || new URL(request.url).origin;
  if (!origin || origin !== expected || request.headers.get("sec-fetch-site") === "cross-site") throw new ApiFault("FORBIDDEN");
}
export async function readJson<T>(request: Request, schema: z.ZodType<T>, maxBytes: 4096 | 65536 | 1048576 = 4096): Promise<T> {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) throw new ApiFault("VALIDATION_ERROR");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiFault("VALIDATION_ERROR");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) { await reader.cancel(); throw new ApiFault("VALIDATION_ERROR"); }
      chunks.push(value);
    }
    return validate(schema, JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    throw new ApiFault("VALIDATION_ERROR");
  } finally { reader.releaseLock(); }
}
