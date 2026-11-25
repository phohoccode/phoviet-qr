import type { TableBillView, TablePaymentMethod } from '../../customer/bill/types';

export type ReceiptPaperSize = 'k80' | 'k58';

export interface ReceiptPrintSettings {
  autoPrintAfterSettle: boolean;
  paperSize: ReceiptPaperSize;
}

export interface AggregatedReceiptLine {
  key: string;
  name: string;
  variantName: string | null;
  optionsSummary: string | null;
  unitPriceVnd: number;
  quantity: number;
  lineTotalVnd: number;
}

export interface PrintableReceiptData {
  kind: 'provisional' | 'final';
  tableLabel: string;
  sessionCode: string;
  printedAtIso: string;
  lines: AggregatedReceiptLine[];
  totalItemCount: number;
  totalVnd: number;
  paymentMethod: TablePaymentMethod | null;
}

/**
 * Gộp các món giống nhau từ nhiều lượt gọi (bỏ qua đơn đã hủy) để in gọn trên bill nhiệt K80/K58.
 */
export function aggregateBillLines(
  orders: TableBillView['orders'],
): AggregatedReceiptLine[] {
  const map = new Map<string, AggregatedReceiptLine>();

  for (const order of orders) {
    if (order.status === 'cancelled') continue;

    for (const line of order.lines) {
      const optionNames = (line.options ?? [])
        .map((opt) => opt.name.trim())
        .filter(Boolean)
        .sort();
      const optionsSummary = optionNames.length > 0 ? optionNames.join(', ') : null;
      const variantName = line.variantName?.trim() || null;
      const key = [
        line.menuItemId || line.name,
        line.name.trim(),
        variantName ?? '',
        optionsSummary ?? '',
        String(line.unitPriceVnd),
      ].join('|');

      const existing = map.get(key);
      if (existing) {
        existing.quantity += line.quantity;
        existing.lineTotalVnd += line.lineTotalVnd;
      } else {
        map.set(key, {
          key,
          name: line.name.trim(),
          variantName,
          optionsSummary,
          unitPriceVnd: line.unitPriceVnd,
          quantity: line.quantity,
          lineTotalVnd: line.lineTotalVnd,
        });
      }
    }
  }

  return Array.from(map.values());
}

export function buildPrintableReceiptData(params: {
  bill: TableBillView;
  kind: 'provisional' | 'final';
  paymentMethod?: TablePaymentMethod | null;
  printedAtIso?: string;
}): PrintableReceiptData {
  const { bill, kind, paymentMethod, printedAtIso } = params;
  const lines = aggregateBillLines(bill.orders);
  const totalItemCount = lines.reduce((sum, item) => sum + item.quantity, 0);
  const resolvedMethod =
    kind === 'final' ? (paymentMethod ?? bill.paymentMethod ?? null) : null;

  return {
    kind,
    tableLabel: bill.table.label,
    sessionCode: bill.session.id.slice(0, 8),
    printedAtIso: printedAtIso ?? bill.settledAt ?? new Date().toISOString(),
    lines,
    totalItemCount,
    totalVnd: bill.totalVnd,
    paymentMethod: resolvedMethod,
  };
}
