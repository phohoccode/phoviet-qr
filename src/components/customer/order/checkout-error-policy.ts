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
        ? 'Không có kết nối Internet. Vui lòng kiểm tra lại kết nối mạng rồi bấm "Kiểm tra lại / Thử lại".'
        : 'Máy chủ gặp sự cố trong khi tiếp nhận đơn. Chưa rõ quán đã nhận đơn hay chưa. Bạn có thể bấm "Kiểm tra lại / Thử lại" để xác nhận lại đơn bằng đúng mã yêu cầu ban đầu.',
      canRetrySameKey: true,
    } };
  }

  const code = error.error.code;
  const statusHttp = error.status;
  if (statusHttp >= 500 || code === 'INTERNAL_ERROR') {
    return { intent: 'keep', error: {
      code,
      message:
        'Máy chủ gặp sự cố trong khi tiếp nhận đơn. Chưa rõ quán đã nhận đơn hay chưa. Bạn có thể bấm "Kiểm tra lại / Thử lại" để xác nhận lại đơn bằng đúng mã yêu cầu ban đầu.',
      canRetrySameKey: true,
    } };
  }

  if (code === 'TABLE_IN_USE') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Bàn này đã có khách đặt món. Vui lòng liên hệ quán để được hỗ trợ.',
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
      message: 'Phiên bàn đã kết thúc, hãy quét lại mã khi quán mở phiên mới.',
      isSessionError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'GUEST_GRANT_EXPIRED') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Phiên xác minh đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ khôi phục quyền gọi món.',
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
      message: 'Phiên bàn đã hết hạn hoặc chưa được xác thực. Vui lòng xác thực lại mã bàn.',
      isSessionError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'STORE_NOT_ACCEPTING_ORDERS') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Quán đang tạm ngưng nhận đơn đặt món mới. Quý khách vui lòng liên hệ nhân viên.',
      canRetrySameKey: false,
    } };
  }
  if (code === 'PAYMENT_PROVIDER_UNAVAILABLE' || statusHttp === 503) {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Cổng thanh toán mang đi của quán đang bảo trì hoặc chưa sẵn sàng. Quý khách vui lòng gọi món trực tiếp tại quầy thu ngân.',
      canRetrySameKey: false,
    } };
  }
  if (code === 'INVALID_STATE_TRANSITION') {
    return { intent: 'clear-storage', error: {
      code,
      message: 'Trạng thái đơn không hợp lệ để xử lý tiếp. Quý khách vui lòng kiểm tra lại giỏ hàng hoặc liên hệ thu ngân.',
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
          ? 'Giá món ăn đã được cập nhật trên thực đơn của quán. Vui lòng kiểm tra lại giỏ hàng.'
          : code === 'OUT_OF_STOCK'
            ? 'Một số món hoặc tùy chọn đã hết hàng. Vui lòng kiểm tra lại giỏ hàng.'
            : 'Dữ liệu đơn hàng không hợp lệ hoặc thực đơn đã cập nhật. Vui lòng kiểm tra lại giỏ hàng.',
      isMenuError: true,
      canRetrySameKey: false,
    } };
  }
  if (code === 'DUPLICATE_REQUEST_CONFLICT') {
    return { intent: 'clear-storage', error: {
      code,
      message:
        'Yêu cầu bị xung đột dữ liệu với lần gửi trước đó. Vui lòng kiểm tra lại đơn món.',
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
