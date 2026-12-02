import type { DailyRevenueReportView } from "@contracts";
import { formatVietnamDateDisplay, formatVietnamTimeDisplay } from "./date-utils";

/**
 * Xử lý escape an toàn cho từng ô CSV:
 * - Bao bọc bởi ngoặc kép nếu chứa dấu phẩy, dấu nháy kép hoặc xuống dòng
 * - Ngăn chặn tấn công Formula Injection (nếu ô bắt đầu bằng =, +, -, @ thì chèn thêm dấu nháy đơn ')
 */
function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);

  // Chống Formula Injection cho Excel / Google Sheets
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }

  // Nếu chuỗi chứa dấu phẩy, nháy kép hoặc xuống dòng thì cần escape nháy kép và bọc trong ""
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return `"${str}"`;
}

/**
 * Tạo nội dung chuỗi CSV với UTF-8 BOM (\uFEFF) để Excel hiển thị đúng tiếng Việt có dấu.
 */
export function generateDailyRevenueCsv(
  report: DailyRevenueReportView,
  channelFilterLabel = "Tất cả",
  storeName?: string,
): string {
  const lines: string[] = [];
  const headerStoreLabel = storeName?.trim()
    ? storeName.trim().toUpperCase()
    : "PHỞ VIỆT QR";

  // Tiêu đề báo cáo
  lines.push([escapeCsvCell(`BÁO CÁO DOANH THU CUỐI NGÀY — ${headerStoreLabel}`)].join(","));
  lines.push([escapeCsvCell(`Ngày kinh doanh: ${formatVietnamDateDisplay(report.businessDate)} (${report.businessDate})`)].join(","));
  lines.push([escapeCsvCell(`Kênh phục vụ: ${channelFilterLabel}`)].join(","));
  lines.push([escapeCsvCell(`Múi giờ: ${report.timezone}`), escapeCsvCell(`Thời gian tạo: ${formatVietnamTimeDisplay(report.generatedAt)}`)].join(","));
  lines.push("");

  // 1. TỔNG QUAN DOANH THU
  lines.push([escapeCsvCell("=== 1. TỔNG QUAN THỰC THU ===")].join(","));
  lines.push([
    escapeCsvCell("Tổng thực thu (VND)"),
    escapeCsvCell("Doanh số món (VND)"),
    escapeCsvCell("Số đơn đã thanh toán"),
    escapeCsvCell("Số lượng món bán"),
  ].join(","));

  lines.push([
    escapeCsvCell(report.totals.netCollected),
    escapeCsvCell(report.totals.grossItemSales),
    escapeCsvCell(report.totals.paidOrderCount),
    escapeCsvCell(report.totals.quantitySold),
  ].join(","));
  lines.push("");

  // 2. PHÂN BỔ THEO DANH MỤC
  lines.push([escapeCsvCell("=== 2. DOANH THU THEO DANH MỤC MÓN ===")].join(","));
  lines.push([
    escapeCsvCell("Danh mục"),
    escapeCsvCell("Số lượng"),
    escapeCsvCell("Doanh số món (VND)"),
    escapeCsvCell("Thực thu phân bổ (VND)"),
    escapeCsvCell("Tỷ trọng (%)"),
  ].join(","));

  const totalAttributed = report.categories.reduce((acc, c) => acc + (c.attributedNet || 0), 0);

  report.categories.forEach((cat) => {
    const share = totalAttributed > 0 ? ((cat.attributedNet / totalAttributed) * 100).toFixed(1) : "0.0";
    lines.push([
      escapeCsvCell(cat.categoryName || "Chưa phân loại"),
      escapeCsvCell(cat.quantity),
      escapeCsvCell(cat.grossItemSales),
      escapeCsvCell(cat.attributedNet),
      escapeCsvCell(`${share}%`),
    ].join(","));
  });
  lines.push("");

  // 3. THEO KÊNH PHỤC VỤ (Tại bàn vs Mang đi)
  if (report.channels && report.channels.length > 0) {
    lines.push([escapeCsvCell("=== 3. THEO KÊNH PHỤC VỤ ===")].join(","));
    lines.push([
      escapeCsvCell("Kênh"),
      escapeCsvCell("Số đơn"),
      escapeCsvCell("Doanh số món (VND)"),
      escapeCsvCell("Thực thu (VND)"),
    ].join(","));

    report.channels.forEach((ch) => {
      const channelLabel =
        ch.channelName ||
        ch.channelLabel ||
        (ch.channel?.toLowerCase().includes("dine") ? "Tại bàn" : "Mang đi");
      lines.push([
        escapeCsvCell(channelLabel),
        escapeCsvCell(ch.paidOrderCount ?? ch.orderCount ?? 0),
        escapeCsvCell(ch.grossItemSales),
        escapeCsvCell(ch.netCollected),
      ].join(","));
    });
    lines.push("");
  }

  // 4. THEO PHƯƠNG THỨC THANH TOÁN (NẾU CÓ)
  if (report.paymentMethods && report.paymentMethods.length > 0) {
    lines.push([escapeCsvCell("=== 4. PHƯƠNG THỨC THANH TOÁN ===")].join(","));
    lines.push([
      escapeCsvCell("Phương thức"),
      escapeCsvCell("Số giao dịch"),
      escapeCsvCell("Thực thu (VND)"),
    ].join(","));

    report.paymentMethods.forEach((pm) => {
      const methodLabel =
        pm.methodName ||
        pm.methodLabel ||
        (pm.paymentMethod?.toLowerCase().includes("cash") || pm.method === "cash"
          ? "Tiền mặt"
          : "Chuyển khoản (payOS)");
      lines.push([
        escapeCsvCell(methodLabel),
        escapeCsvCell(pm.paidOrderCount ?? pm.transactionCount ?? pm.orderCount ?? 0),
        escapeCsvCell(pm.netCollected),
      ].join(","));
    });
    lines.push("");
  }

  // 5. ĐỐI SOÁT & KHOẢN ĐIỀU CHỈNH
  if (report.reconciliation) {
    lines.push([escapeCsvCell("=== 5. THÔNG TIN ĐỐI SOÁT & KHOẢN LỆCH ===")].join(","));
    lines.push([
      escapeCsvCell("Chênh lệch đối soát (VND)"),
      escapeCsvCell(report.reconciliation.difference),
    ].join(","));
    lines.push([
      escapeCsvCell("Khoản điều chỉnh chưa phân bổ (VND)"),
      escapeCsvCell(report.reconciliation.unallocatedAdjustments),
    ].join(","));
    if (report.reconciliation.warnings && report.reconciliation.warnings.length > 0) {
      lines.push([
        escapeCsvCell("Cảnh báo đối soát"),
        escapeCsvCell(report.reconciliation.warnings.join(" | ")),
      ].join(","));
    }
  }

  // Thêm UTF-8 BOM (\uFEFF) ở đầu chuỗi
  return `\uFEFF${lines.join("\r\n")}`;
}

/**
 * Kích hoạt tải tệp CSV về máy khách.
 */
export function downloadDailyRevenueCsv(
  report: DailyRevenueReportView,
  channelFilterLabel = "Tất cả",
  storeName?: string,
): void {
  const csvContent = generateDailyRevenueCsv(report, channelFilterLabel, storeName);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Bao-cao-doanh-thu_${report.businessDate}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
