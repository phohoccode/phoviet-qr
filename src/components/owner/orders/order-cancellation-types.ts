import type { Id, IsoTimestamp, OrderDetail, OrderSummary } from '../../../../docs/contracts/types';
import { menuRequest, MenuApiError } from '@/features/customer/api-client';

/**
 * Các mã lý do hủy đơn hàng Tại bàn theo hợp đồng ORDER_CANCELLATION_C01.
 */
export type OrderCancellationReason =
  | 'CUSTOMER_REQUEST'
  | 'ORDER_MISTAKE'
  | 'OUT_OF_STOCK'
  | 'UNABLE_TO_SERVE'
  | 'OTHER';

/**
 * Nhãn tiếng Việt tương ứng cho từng lý do hủy.
 */
export const CANCELLATION_REASON_LABELS: Record<OrderCancellationReason, string> = {
  CUSTOMER_REQUEST: 'Khách yêu cầu hủy',
  ORDER_MISTAKE: 'Nhân viên / Khách đặt nhầm',
  OUT_OF_STOCK: 'Hết nguyên liệu món',
  UNABLE_TO_SERVE: 'Không thể phục vụ',
  OTHER: 'Lý do khác',
};

/**
 * Các mã chặn quyền hủy từ server.
 */
export type OwnerOrderCancellationBlockedReason =
  | 'TAKEAWAY_NOT_SUPPORTED'
  | 'ORDER_ALREADY_CANCELLED'
  | 'ORDER_NOT_CANCELLABLE'
  | 'SESSION_NOT_ACTIVE'
  | 'SESSION_CHECKOUT_PENDING'
  | 'PAYMENT_REVIEW_REQUIRED';

/**
 * Cảnh báo khi đơn đã vào bếp hoặc đã sẵn sàng.
 */
export type OwnerOrderCancellationWarning =
  | 'PREPARATION_STARTED'
  | 'READY_TO_SERVE';

/**
 * Bản ghi kiểm toán thông tin hủy đơn từ server.
 */
export interface OwnerOrderCancellationRecord {
  eventId: Id;
  requestId: Id;
  reasonCode: OrderCancellationReason;
  note: string | null;
  cancelledBy: Id;
  cancelledAt: IsoTimestamp;
  previousStatus: 'accepted' | 'preparing' | 'ready';
}

/**
 * Cấu trúc thông tin kiểm tra quyền hủy và cảnh báo từ API.
 */
export interface OwnerOrderCancellationView {
  canCancel: boolean;
  blockedReason: OwnerOrderCancellationBlockedReason | null;
  warning: OwnerOrderCancellationWarning | null;
  record: OwnerOrderCancellationRecord | null;
}

/**
 * Payload gửi lên máy chủ khi Chủ quán xác nhận hủy đơn.
 */
export interface CancelOwnerOrderInput {
  requestId: string;
  expectedVersion: number;
  reasonCode: OrderCancellationReason;
  note?: string | null;
  acknowledgePreparation: boolean;
}

/**
 * Kết quả trả về sau khi hủy đơn thành công.
 */
export interface CancelOwnerOrderResult {
  order: OrderDetail & { cancellation?: OwnerOrderCancellationView };
  cancellation: OwnerOrderCancellationRecord;
  revalidate: {
    tableSessionId: Id;
    billVersion: string;
  };
}

/**
 * Xác định tính hợp lệ của việc hủy đơn hàng Tại bàn (Client Eligibility Resolver).
 * Ưu tiên dữ liệu từ server qua `order.cancellation` (C01 contract);
 * đồng thời cung cấp fallback an toàn cho môi trường chuyển giao và mocks.
 */
export function resolveOrderCancellationEligibility(order: ((OrderSummary | OrderDetail) & { cancellation?: OwnerOrderCancellationView | null }) | null | undefined): {
  canCancel: boolean;
  warning: OwnerOrderCancellationWarning | null;
  blockedReason: OwnerOrderCancellationBlockedReason | null;
} {
  if (!order) {
    return { canCancel: false, warning: null, blockedReason: 'ORDER_NOT_CANCELLABLE' };
  }

  // 1. Nếu backend đã trả về `cancellation` từ C01 contract:
  if (order.cancellation) {
    return {
      canCancel: Boolean(order.cancellation.canCancel),
      warning: order.cancellation.warning ?? null,
      blockedReason: order.cancellation.blockedReason ?? null,
    };
  }

  // 2. Fallback an toàn dựa trên domain rules của C01 khi backend chưa populate field:
  if (order.type !== 'dine_in') {
    return { canCancel: false, warning: null, blockedReason: 'TAKEAWAY_NOT_SUPPORTED' };
  }

  if (order.status === 'cancelled') {
    return { canCancel: false, warning: null, blockedReason: 'ORDER_ALREADY_CANCELLED' };
  }

  if (order.status === 'completed') {
    return { canCancel: false, warning: null, blockedReason: 'ORDER_NOT_CANCELLABLE' };
  }

  // Đơn đã thanh toán không được hủy trực tiếp qua C01 (cần xử lý hoàn tiền theo C02)
  if (order.paymentStatus === 'paid') {
    return { canCancel: false, warning: null, blockedReason: 'PAYMENT_REVIEW_REQUIRED' };
  }

  // Đơn tại bàn đang chế biến: cho phép hủy kèm cảnh báo
  if (order.status === 'preparing') {
    return { canCancel: true, warning: 'PREPARATION_STARTED', blockedReason: null };
  }

  // Đơn tại bàn đã sẵn sàng: cho phép hủy kèm cảnh báo đặc biệt
  if (order.status === 'ready') {
    return { canCancel: true, warning: 'READY_TO_SERVE', blockedReason: null };
  }

  // Đơn tại bàn vừa nhận (accepted): cho phép hủy thông thường
  if (order.status === 'accepted') {
    return { canCancel: true, warning: null, blockedReason: null };
  }

  return { canCancel: false, warning: null, blockedReason: 'ORDER_NOT_CANCELLABLE' };
}

/**
 * Gửi yêu cầu hủy đơn hàng lên endpoint POST /api/owner/orders/:id/cancel
 */
export async function cancelOwnerOrder(
  orderId: string,
  input: CancelOwnerOrderInput,
  signal?: AbortSignal
): Promise<CancelOwnerOrderResult> {
  return menuRequest<CancelOwnerOrderResult>(
    `/api/owner/orders/${encodeURIComponent(orderId)}/cancel`,
    'POST',
    input,
    signal
  );
}

/**
 * Chuyển đổi mã lỗi server trả về thành thông điệp thân thiện với người dùng.
 */
export function formatCancellationErrorMessage(error: unknown): string {
  const errorObj =
    error instanceof MenuApiError
      ? error.error
      : error && typeof error === 'object' && 'error' in error && error.error && typeof error.error === 'object'
        ? (error.error as { code?: string; message?: string })
        : null;

  if (errorObj) {
    const code = errorObj.code;
    const msg = errorObj.message;

    switch (code as string) {
      case 'ORDER_VERSION_CONFLICT':
        return 'Đơn hàng đã được cập nhật bởi thao tác khác. Vui lòng đóng hộp thoại và tải lại.';
      case 'ORDER_ALREADY_CANCELLED':
        return 'Đơn hàng này đã bị hủy trước đó.';
      case 'INVALID_STATE_TRANSITION':
        return 'Trạng thái đơn hàng hiện tại không thể hủy.';
      case 'SESSION_CHECKOUT_PENDING':
        return 'Bàn đang thực hiện thanh toán hóa đơn. Không thể hủy đơn lúc này.';
      case 'SESSION_EXPIRED':
      case 'SESSION_NOT_ACTIVE':
        return 'Phiên bàn đã kết thúc hoặc không còn hoạt động.';
      case 'PAYMENT_REVIEW_REQUIRED':
        return 'Đơn hàng có phát sinh thanh toán cần đối soát. Vui lòng kiểm tra tài chính trước khi hủy.';
      case 'RATE_LIMITED':
        return 'Thao tác quá nhanh. Vui lòng đợi trong giây lát rồi thử lại.';
      case 'VALIDATION_ERROR':
        return msg || 'Thông tin lý do hủy không hợp lệ.';
      case 'UNAUTHORIZED':
      case 'FORBIDDEN':
        return 'Bạn không có quyền thực hiện hủy đơn hàng này.';
      default:
        return msg || 'Không thể hủy đơn hàng. Vui lòng thử lại.';
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Mất kết nối mạng hoặc lỗi không xác định. Vui lòng thử lại.';
}
