import type { TableBillView } from '../../customer/bill/types';

/** Chooses the newest authoritative GET/action snapshot for presentation. */
export function selectOwnerBill(
  actionBill: TableBillView | null, billProp: TableBillView | null | undefined,
  sessionId: string | undefined,
): TableBillView | null {
    // Nếu actionBill thuộc phiên bàn khác thì bỏ qua
    const validActionBill = actionBill && sessionId && actionBill.session.id === sessionId ? actionBill : null;
    if (!validActionBill) return billProp ?? null;
    if (!billProp) return validActionBill;
    // 1. Phiên bản phiên bàn từ GET cao hơn -> billProp mới hơn
    if (billProp.session.version > validActionBill.session.version) return billProp;
    if (validActionBill.session.version > billProp.session.version) return validActionBill;
    // 2. Cùng session.version nhưng billProp có số món chưa phục vụ ít hơn hoặc billVersion đã đổi
    // (ví dụ: bếp vừa giao xong món trong tab Đơn hàng và chủ quán bấm Làm mới hóa đơn)
    if (
      billProp.billVersion !== validActionBill.billVersion ||
      billProp.outstandingOrders < validActionBill.outstandingOrders ||
      (billProp.canSettle && !validActionBill.canSettle)
    ) {
      return billProp;
    }
    return validActionBill;
}
