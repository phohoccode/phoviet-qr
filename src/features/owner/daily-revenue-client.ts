import type { DailyRevenueReportView, DailyRevenueQuery } from "@contracts";
import type { DailyRevenueReport } from "@contracts";
import { menuRequest, MenuApiError } from "@/features/customer/api-client";

export { MenuApiError };

function normalizeChannel(channel: string): "dine_in" | "takeaway" {
  if (channel === "DINE_IN") return "dine_in";
  if (channel === "TAKEAWAY") return "takeaway";
  throw new Error("Báo cáo trả về kênh không hợp lệ.");
}

/**
 * Lấy Báo cáo Doanh thu cuối ngày của chủ quán theo ngày kinh doanh (Asia/Ho_Chi_Minh).
 * Gọi endpoint chuẩn GET /api/owner/reports/daily-revenue?date=YYYY-MM-DD
 */
export async function fetchDailyRevenueReport(
  query: DailyRevenueQuery,
  signal?: AbortSignal,
): Promise<DailyRevenueReportView> {
  const params = new URLSearchParams();
  params.set("date", query.date);
  if (query.channel && query.channel !== "all") {
    params.set("channel", query.channel);
  }

  const report = await menuRequest<DailyRevenueReport>(
    `/api/owner/reports/daily-revenue?${params.toString()}`,
    "GET",
    undefined,
    signal,
  );
  return {
    ...report,
    totals: report.totals,
    categories: (report.categories || []).map((category) => ({
      ...category,
      categoryName: category.categoryName || "Chưa phân loại",
    })),
    channels: (report.channels || []).map((channel) => ({
      channel: normalizeChannel(channel.channel),
      channelLabel:
        channel.channel?.toUpperCase() === "DINE_IN" ? "Tại bàn" : "Mang đi",
      channelName:
        channel.channel?.toUpperCase() === "DINE_IN" ? "Tại bàn" : "Mang đi",
      orderCount: channel.paidOrderCount ?? 0,
      paidOrderCount: channel.paidOrderCount ?? 0,
      grossItemSales: channel.grossItemSales ?? 0,
      quantitySold: channel.quantitySold ?? 0,
      netCollected: channel.netCollected ?? 0,
    })),
    paymentMethods: (report.paymentMethods || []).map((method) => {
      const rawMethod = (method.method || "").toUpperCase();
      const isCash = rawMethod.includes("CASH");
      return {
        method: rawMethod.toLowerCase(),
        methodLabel: isCash ? "Tiền mặt" : "Chuyển khoản (payOS)",
        methodName: isCash ? "Tiền mặt" : "Chuyển khoản (payOS)",
        orderCount: method.paidOrderCount ?? 0,
        paidOrderCount: method.paidOrderCount ?? 0,
        netCollected: method.netCollected ?? 0,
      };
    }),
    reconciliation: {
      ...report.reconciliation,
      unallocatedAdjustments:
        report.reconciliation?.unallocatedAdjustments ??
        report.totals?.unallocatedAdjustments ??
        0,
      hasDiscrepancy: (report.reconciliation?.difference ?? 0) !== 0,
      warnings: report.reconciliation?.warnings ?? [],
      refundSupport: report.reconciliation?.refundSupport ?? false,
      difference: report.reconciliation?.difference ?? 0,
    },
  } satisfies DailyRevenueReportView;
}
