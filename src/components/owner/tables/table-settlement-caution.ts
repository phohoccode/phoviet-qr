import type { TableBillView } from '../../customer/bill/types';
import { formatVndPrice } from '@/lib/format/currency';

export const HIGH_VALUE_BILL_THRESHOLD_VND = 500_000;

export type SettlementIntent = 'confirm_and_release' | 'confirm_only';

export type SettlementCautionCode =
  | 'outstanding_orders'
  | 'cancelled_orders'
  | 'bill_changed_after_checkout'
  | 'high_bill_amount';

export interface SettlementCautionReason {
  code: SettlementCautionCode;
  title: string;
  detail: string;
}

export interface BillSnapshotSignature {
  sessionId: string;
  sessionStatus: string;
  paymentStatus: string;
  sessionVersion: number;
  billVersion: string;
  totalVnd: number;
  outstandingOrders: number;
  orderCount: number;
  cancelledCount: number;
  ordersSignature: string;
}

/**
 * Evaluates whether settling the current table bill requires an explicit warning modal
 * instead of direct one-tap confirmation.
 */
export function getSettlementCautionReasons(
  bill: TableBillView | null,
  options?: { checkoutBillVersion?: string | null },
): SettlementCautionReason[] {
  if (!bill) return [];

  const reasons: SettlementCautionReason[] = [];

  const uncompletedCount = bill.orders.filter(
    (order) => order.status !== 'completed' && order.status !== 'cancelled',
  ).length;
  const outstandingCount = Math.max(bill.outstandingOrders ?? 0, uncompletedCount);

  if (outstandingCount > 0) {
    reasons.push({
      code: 'outstanding_orders',
      title: `Còn ${outstandingCount} lượt gọi chưa giao xong`,
      detail:
        'Khi xác nhận thu tiền, các món chưa hoàn tất sẽ tự chuyển sang "Đã lên món" và ẩn khỏi màn hình Bếp.',
    });
  }

  if (
    options?.checkoutBillVersion &&
    bill.billVersion !== options.checkoutBillVersion
  ) {
    reasons.push({
      code: 'bill_changed_after_checkout',
      title: 'Hóa đơn có thay đổi sau khi chốt',
      detail:
        'Danh sách món hoặc tổng tiền đã thay đổi từ lúc chốt hóa đơn. Vui lòng đối soát lại trước khi xác nhận.',
    });
  }

  const cancelledCount = bill.orders.filter(
    (order) => order.status === 'cancelled',
  ).length;
  if (cancelledCount > 0) {
    reasons.push({
      code: 'cancelled_orders',
      title: `Có ${cancelledCount} lượt gọi đã hủy trong phiên`,
      detail:
        'Vui lòng kiểm tra kỹ danh sách món và tổng tiền phải thu để tránh nhầm lẫn với khách.',
    });
  }

  if (bill.totalVnd >= HIGH_VALUE_BILL_THRESHOLD_VND) {
    reasons.push({
      code: 'high_bill_amount',
      title: `Hóa đơn giá trị cao (${formatVndPrice(bill.totalVnd)})`,
      detail:
        'Vui lòng kiểm tra kỹ số tiền thực nhận trước khi hoàn tất thu tiền.',
    });
  }

  return reasons;
}

/** Captures a comparable summary of a bill snapshot for detecting external kitchen/customer updates. */
export function getBillSnapshotSignature(
  bill: TableBillView | null,
): BillSnapshotSignature | null {
  if (!bill) return null;

  const cancelledCount = bill.orders.filter(
    (order) => order.status === 'cancelled',
  ).length;

  return {
    sessionId: bill.session.id,
    sessionStatus: bill.session.status,
    paymentStatus: bill.session.paymentStatus,
    sessionVersion: bill.session.version,
    billVersion: String(bill.billVersion ?? ''),
    totalVnd: bill.totalVnd,
    outstandingOrders: bill.outstandingOrders,
    orderCount: bill.orders.length,
    cancelledCount,
    ordersSignature: bill.orders
      .map((order) => `${order.id}:${order.status}:${order.totalVnd}`)
      .join('|'),
  };
}

/** Describes an external update between two snapshots of the same session in concise Vietnamese. */
export function describeExternalBillUpdate(
  prev: BillSnapshotSignature | null,
  nextBill: TableBillView | null,
): string | null {
  if (!prev || !nextBill || prev.sessionId !== nextBill.session.id) {
    return null;
  }

  const next = getBillSnapshotSignature(nextBill);
  if (!next) return null;

  const hasOrderChange =
    next.orderCount !== prev.orderCount ||
    next.cancelledCount !== prev.cancelledCount ||
    next.totalVnd !== prev.totalVnd ||
    next.ordersSignature !== prev.ordersSignature ||
    next.outstandingOrders !== prev.outstandingOrders ||
    next.billVersion !== prev.billVersion;

  const hasSessionChange =
    next.sessionStatus !== prev.sessionStatus ||
    next.paymentStatus !== prev.paymentStatus ||
    next.sessionVersion !== prev.sessionVersion;

  if (!hasOrderChange && !hasSessionChange) {
    return null;
  }

  if (next.orderCount > prev.orderCount) {
    return 'Khách vừa gọi thêm món — hóa đơn đã được cập nhật.';
  }

  if (next.cancelledCount > prev.cancelledCount || next.totalVnd !== prev.totalVnd) {
    return 'Đơn món vừa được điều chỉnh — vui lòng kiểm tra lại tổng tiền.';
  }

  if (
    next.outstandingOrders < prev.outstandingOrders ||
    next.ordersSignature !== prev.ordersSignature
  ) {
    return 'Bếp vừa cập nhật trạng thái món — dữ liệu đã được làm mới.';
  }

  if (
    next.sessionStatus !== prev.sessionStatus ||
    next.paymentStatus !== prev.paymentStatus
  ) {
    return 'Trạng thái bàn vừa được cập nhật.';
  }

  return 'Dữ liệu bàn vừa được làm mới.';
}
