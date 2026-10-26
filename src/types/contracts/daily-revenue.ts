/**
 * Hợp đồng dữ liệu Báo cáo Doanh thu cuối ngày (Daily Revenue R01)
 * Phở Việt QR Ordering — Đồng bộ giữa Gemini UI và Codex Backend.
 */

export interface DailyRevenueCategoryItem {
  categoryId: string | null;
  categoryName: string;
  quantity: number;
  grossItemSales: number;
  attributedNet: number;
  sharePercentage?: number;
}

export interface DailyRevenueChannelItem {
  channel: 'dine_in' | 'takeaway' | 'DINE_IN' | 'TAKEAWAY';
  channelLabel?: string;
  channelName?: string;
  orderCount: number;
  paidOrderCount?: number;
  quantitySold: number;
  grossItemSales: number;
  netCollected: number;
  sharePercentage?: number;
}

export interface DailyRevenuePaymentMethodItem {
  method: 'cash' | 'bank_transfer' | string;
  paymentMethod?: string;
  methodLabel?: string;
  methodName?: string;
  orderCount?: number;
  paidOrderCount?: number;
  transactionCount?: number;
  netCollected: number;
}

export interface DailyRevenueTotals {
  netCollected: number;
  grossItemSales: number;
  paidOrderCount: number;
  paidSessionCount?: number;
  quantitySold: number;
  attributedCategoryNet?: number;
  unallocatedAdjustments?: number;
}

export interface DailyRevenueReconciliation {
  difference: number;
  warnings?: string[];
  refundSupport?: boolean;
  unallocatedAdjustments?: number;
  hasDiscrepancy?: boolean;
}

export interface DailyRevenueReportView {
  businessDate: string; // YYYY-MM-DD
  timezone: string; // "Asia/Ho_Chi_Minh"
  currency: 'VND' | string;
  generatedAt: string; // ISO 8601
  totals: DailyRevenueTotals;
  categories: DailyRevenueCategoryItem[];
  channels: DailyRevenueChannelItem[];
  paymentMethods?: DailyRevenuePaymentMethodItem[];
  reconciliation?: DailyRevenueReconciliation;
  filterChannel?: 'all' | 'dine_in' | 'takeaway';
}

export type DailyRevenueReport = DailyRevenueReportView;

export interface DailyRevenueQuery {
  date: string; // YYYY-MM-DD
  channel?: 'all' | 'dine_in' | 'takeaway';
}
