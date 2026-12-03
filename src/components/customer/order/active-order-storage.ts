'use client';

import { ORDER_STATUS_LABELS, type OrderStatus } from '@contracts';
import {
  BADGE_SURFACE_CLASS,
  BADGE_VARIANT_STYLES,
  type BadgeVariant,
} from '@/components/ui/Badge';

export interface ActiveOrderSummary {
  id: string;
  ticketNo: number;
  status: string;
  itemCount: number;
  totalVnd: number;
  tableLabel?: string;
  sessionId?: string;
  updatedAt?: string;
}

const GLOBAL_STORAGE_KEY = 'pv_active_order';
const ACTIVE_ORDER_EVENT = 'pv:active_order_updated';

interface ActiveOrderEventDetail {
  summary: ActiveOrderSummary | null;
  qrCode: string | null;
}

function isActiveOrderEventDetail(
  value: unknown,
): value is ActiveOrderEventDetail {
  return (
    typeof value === 'object' &&
    value !== null &&
    'summary' in value &&
    'qrCode' in value
  );
}

/**
 * Tạo storage key tương ứng với từng QR code để tránh nhầm lẫn giữa các bàn / phiên
 */
export const getActiveOrderStorageKey = (qrCode?: string): string => {
  return qrCode ? `pv_order_${qrCode}` : GLOBAL_STORAGE_KEY;
};

/**
 * Lấy thông tin tóm tắt đơn hàng đang hoạt động từ sessionStorage
 */
export const getActiveOrderSummary = (
  qrCode?: string,
  expectedSessionId?: string
): ActiveOrderSummary | null => {
  if (typeof window === 'undefined') return null;
  try {
    const key = getActiveOrderStorageKey(qrCode);
    const stored = window.sessionStorage.getItem(key);
    if (stored) {
      const parsed = JSON.parse(stored) as ActiveOrderSummary;
      // Tránh rò rỉ đơn hàng từ phiên cũ hoặc bàn khác
      if (expectedSessionId && parsed.sessionId && parsed.sessionId !== expectedSessionId) {
        clearActiveOrderSummary(qrCode);
        return null;
      }
      return parsed;
    }
  } catch {
    // ignore parse or storage errors
  }
  return null;
};

/**
 * Lưu trữ trạng thái đơn hàng và phát tín hiệu broadcast cho các component khác đồng bộ tức thì
 */
export const saveActiveOrderSummary = (
  summary: ActiveOrderSummary,
  qrCode?: string
): void => {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify(summary);
    const key = getActiveOrderStorageKey(qrCode);
    window.sessionStorage.setItem(key, payload);

    // Phát custom event theo đúng ngữ cảnh QR để tránh đồng bộ nhầm giữa các bàn/quán
    window.dispatchEvent(
      new CustomEvent<ActiveOrderEventDetail>(ACTIVE_ORDER_EVENT, {
        detail: { summary, qrCode: qrCode ?? null },
      })
    );
  } catch {
    // ignore storage quota errors
  }
};

/**
 * Xóa đơn hàng khỏi lưu trữ khi kết thúc hoặc làm mới
 */
export const clearActiveOrderSummary = (qrCode?: string): void => {
  if (typeof window === 'undefined') return;
  try {
    const key = getActiveOrderStorageKey(qrCode);
    window.sessionStorage.removeItem(key);
    window.dispatchEvent(
      new CustomEvent<ActiveOrderEventDetail>(ACTIVE_ORDER_EVENT, {
        detail: { summary: null, qrCode: qrCode ?? null },
      })
    );
  } catch {
    // ignore
  }
};

/**
 * Lắng nghe sự kiện cập nhật đơn hàng theo đúng QR code (hoặc global nếu không truyền QR)
 */
export const subscribeActiveOrder = (
  callback: (summary: ActiveOrderSummary | null) => void,
  expectedQrCode?: string
): (() => void) => {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const expectedKey = expectedQrCode
    ? getActiveOrderStorageKey(expectedQrCode)
    : null;

  const handleCustomEvent = (event: Event) => {
    const customEvent = event as CustomEvent<
      ActiveOrderEventDetail | ActiveOrderSummary | null
    >;
    const detail = customEvent.detail;
    if (isActiveOrderEventDetail(detail)) {
      if (expectedQrCode && detail.qrCode !== expectedQrCode) {
        return;
      }
      callback(detail.summary ?? null);
      return;
    }
    if (expectedQrCode) {
      return;
    }
    callback(detail ?? null);
  };

  const handleStorageEvent = (event: StorageEvent) => {
    const matchesKey = expectedKey
      ? event.key === expectedKey
      : event.key === GLOBAL_STORAGE_KEY ||
        (event.key && event.key.startsWith('pv_order_'));

    if (matchesKey) {
      if (event.newValue) {
        try {
          callback(JSON.parse(event.newValue) as ActiveOrderSummary);
        } catch {
          // ignore
        }
      } else {
        callback(null);
      }
    }
  };

  window.addEventListener(ACTIVE_ORDER_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    window.removeEventListener(ACTIVE_ORDER_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorageEvent);
  };
};

/**
 * Kiểm tra trạng thái đơn đã vào trạng thái kết thúc (terminal) hay chưa
 */
export const isTerminalOrderStatus = (status: string): boolean => {
  return status === 'completed' || status === 'cancelled';
};

/**
 * Trả về cấu hình hiển thị Badge trạng thái chuẩn hóa dùng chung phong cách Neo-Brutalism nhẹ
 */
export const getOrderStatusBadgeConfig = (
  status: string
): {
  label: string;
  variant: BadgeVariant;
  badgeClass: string;
  isCompleted: boolean;
  isCancelled: boolean;
} => {
  const canonicalLabel =
    ORDER_STATUS_LABELS[status as OrderStatus] || status || 'Chờ làm';

  switch (status) {
    case 'completed':
      return {
        label: canonicalLabel, // 'Đã giao'
        variant: 'success',
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.success}`,
        isCompleted: true,
        isCancelled: false,
      };
    case 'ready':
      return {
        label: canonicalLabel, // 'Sẵn sàng'
        variant: 'info',
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.info}`,
        isCompleted: false,
        isCancelled: false,
      };
    case 'preparing':
      return {
        label: canonicalLabel, // 'Đang làm'
        variant: 'warning',
        badgeClass: `${BADGE_SURFACE_CLASS} bg-[#FEF6EE] text-[#B54708] border-[#F79009]/65 shadow-[2px_2px_0px_rgba(181,71,8,0.24)]`,
        isCompleted: false,
        isCancelled: false,
      };
    case 'cancelled':
      return {
        label: canonicalLabel, // 'Đã hủy'
        variant: 'error',
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.error}`,
        isCompleted: false,
        isCancelled: true,
      };
    case 'pending_payment':
      return {
        label: canonicalLabel, // 'Chờ thanh toán'
        variant: 'info',
        badgeClass: `${BADGE_SURFACE_CLASS} bg-[#F0F9FF] text-[#026AA2] border-[#0BA5EC]/65 shadow-[2px_2px_0px_rgba(2,106,162,0.24)]`,
        isCompleted: false,
        isCancelled: false,
      };
    case 'payment_exception':
      return {
        label: canonicalLabel, // 'Cần kiểm tra thanh toán'
        variant: 'warning',
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.warning}`,
        isCompleted: false,
        isCancelled: false,
      };
    case 'accepted':
    default:
      return {
        label: canonicalLabel, // 'Chờ làm'
        variant: 'brand',
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.brand}`,
        isCompleted: false,
        isCancelled: false,
      };
  }
};

/**
 * Trả về mô tả tiến độ phù hợp cho từng màn hình
 */
export const getOrderStatusSubtitle = (
  summary: ActiveOrderSummary,
  includeTable = true
): string => {
  const prefix = includeTable && summary.tableLabel ? `${summary.tableLabel} · ` : '';
  const count = summary.itemCount;

  switch (summary.status) {
    case 'completed':
      return `${prefix}${count} phần món · Hoàn tất phục vụ`;
    case 'ready':
      return `${prefix}${count} phần món · Món đã sẵn sàng`;
    case 'preparing':
      return `${prefix}${count} phần món · Bếp đang chế biến`;
    case 'pending_payment':
      return `${prefix}${count} phần món · Chờ thanh toán VietQR`;
    case 'payment_exception':
      return `${prefix}Cần kiểm tra thanh toán tại quầy`;
    case 'cancelled':
      return `${prefix}Đơn hàng đã được quán hủy`;
    case 'accepted':
    default:
      return `${prefix}${count} phần món · Chờ bếp làm món`;
  }
};
