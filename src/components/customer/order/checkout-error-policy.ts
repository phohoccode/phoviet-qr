import { OrderApiError } from '@/features/orders/api-client';

export interface CheckoutErrorState {
  code?: string;
  message: string;
  canRetrySameKey?: boolean;
  isSessionError?: boolean;
  isMenuError?: boolean;
  isTableInUse?: boolean;
  isGrantExpired?: boolean;
  retryAfterSeconds?: number;
}

type CheckoutFailure = {
  intent: 'keep' | 'leave-storage' | 'clear-storage' | 'refresh-menu';
  error: CheckoutErrorState;
};

export function getCheckoutFailure(error: unknown, isOffline: boolean): CheckoutFailure {
  if (!(error instanceof OrderApiError)) {
    return { intent: 'keep', error: {
      message: isOffline
        ? 'Mất kết nối mạng. Vui lòng kiểm tra mạng rồi bấm "Kiểm tra lại trạng thái đơn".'
        : 'Kết nối bị gián đoạn khi gửi đơn. Bấm "Kiểm tra lại trạng thái đơn" để kiểm tra lại mà không lo gửi trùng.',
      canRetrySameKey: true,
    } };
  }

  const code = error.error.code;
  const statusHttp = error.status;
  if (code === 'PAYMENT_PROVIDER_UNAVAILABLE' || statusHttp === 503) {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Thanh toán trực tuyến tạm thời chưa sẵn sàng. Bạn vui lòng đặt món trực tiếp tại quầy.',
      canRetrySameKey: false,
    } };
  }
  if (statusHttp >= 500 || code === 'INTERNAL_ERROR') {
    return { intent: 'keep', error: {
      code,
      message:
        'Kết nối bị gián đoạn khi gửi đơn. Bấm "Kiểm tra lại trạng thái đơn" để kiểm tra lại mà không lo gửi trùng.',
      canRetrySameKey: true,
    } };
  }

  if (code === 'TABLE_IN_USE') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Bàn này đã có người đặt món. Vui lòng liên hệ nhân viên để được hỗ trợ.',
      isTableInUse: true,
      canRetrySameKey: false,
    } };
  }
  if (
    code === 'SESSION_CHECKOUT_IN_PROGRESS' ||
    code === 'SESSION_CHECKOUT_PENDING'
  ) {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Bàn đang thanh toán, vui lòng chờ.',
      isSessionError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'SESSION_CLOSED') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Lượt phục vụ tại bàn đã kết thúc. Vui lòng quét lại mã QR trên bàn.',
      isSessionError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'GUEST_GRANT_EXPIRED') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Lượt xác nhận đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ.',
      isGrantExpired: true,
      canRetrySameKey: false,
    } };
  }
  if (
    code === 'SESSION_EXPIRED' ||
    code === 'SESSION_REQUIRED' ||
    statusHttp === 410 ||
    statusHttp === 403
  ) {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Vui lòng nhập lại mã PIN bàn để tiếp tục.',
      isSessionError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'STORE_NOT_ACCEPTING_ORDERS') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Quán đang tạm dừng nhận đơn mới. Vui lòng liên hệ nhân viên.',
      canRetrySameKey: false,
    } };
  }
  if (code === 'INVALID_STATE_TRANSITION') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Không thể xử lý đơn lúc này. Vui lòng kiểm tra lại giỏ hàng hoặc báo nhân viên.',
      canRetrySameKey: false,
    } };
  }
  if (
    code === 'PRICE_CHANGED' ||
    code === 'OUT_OF_STOCK' ||
    code === 'RESOURCE_NOT_FOUND' ||
    code === 'VALIDATION_ERROR'
  ) {
    return { intent: 'refresh-menu', error: {
      code,
      message:
        code === 'PRICE_CHANGED'
          ? 'Giá món ăn vừa được cập nhật. Vui lòng kiểm tra lại giỏ hàng.'
          : code === 'OUT_OF_STOCK'
            ? 'Một số món hoặc tùy chọn đã hết. Vui lòng kiểm tra lại giỏ hàng.'
            : 'Thực đơn vừa thay đổi. Vui lòng kiểm tra lại giỏ hàng.',
      isMenuError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'DUPLICATE_REQUEST_CONFLICT') {
    return { intent: 'clear-storage', error: {
      code,
      message:
        'Đơn hàng vừa có thay đổi. Vui lòng kiểm tra lại giỏ hàng.',
      canRetrySameKey: false,
    } };
  }
  if (code === 'RATE_LIMITED') {
    const waitSec = error.retryAfterSeconds ?? 5;
    return { intent: 'leave-storage', error: {
      code,
      message: `Thao tác quá nhanh. Vui lòng chờ ${waitSec} giây rồi thử lại.`,
      canRetrySameKey: true,
      retryAfterSeconds: waitSec,
    } };
  }
  return { intent: 'clear-storage', error: {
      code,
      message: error.error.message || 'Không thể tạo đơn đặt món.',
      canRetrySameKey: true,
    } };
}
