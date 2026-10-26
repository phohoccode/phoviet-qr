/**
 * Tiện ích ngày tháng và định dạng tiền tệ Việt Nam (Asia/Ho_Chi_Minh).
 */

const VN_TIMEZONE = "Asia/Ho_Chi_Minh";

/**
 * Trả về ngày kinh doanh hôm nay theo múi giờ Việt Nam (YYYY-MM-DD).
 */
export function getVietnamBusinessDate(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: VN_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Trả về ngày hôm qua theo múi giờ Việt Nam (YYYY-MM-DD).
 */
export function getVietnamYesterdayDate(date: Date = new Date()): string {
  // Lấy ngày hôm nay theo múi giờ VN rồi trừ 1 ngày
  const todayStr = getVietnamBusinessDate(date);
  const [y, m, d] = todayStr.split("-").map(Number);
  const prevDate = new Date(Date.UTC(y, m - 1, d - 1, 12, 0, 0));
  return getVietnamBusinessDate(prevDate);
}

/**
 * Kiểm tra xem ngày có phải ở tương lai so với ngày hiện tại của Việt Nam hay không.
 */
export function isFutureDate(dateStr: string, referenceDate: Date = new Date()): boolean {
  const todayStr = getVietnamBusinessDate(referenceDate);
  return dateStr > todayStr;
}

/**
 * Định dạng ngày hiển thị thân thiện tiếng Việt (DD/MM/YYYY).
 */
export function formatVietnamDateDisplay(dateStr: string): string {
  if (!dateStr || !dateStr.includes("-")) return dateStr;
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const [y, m, d] = parts;
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

/**
 * Định dạng giờ cập nhật tiếng Việt (HH:mm:ss).
 */
export function formatVietnamTimeDisplay(dateOrIso?: string | Date): string {
  const target = dateOrIso ? (typeof dateOrIso === "string" ? new Date(dateOrIso) : dateOrIso) : new Date();
  if (isNaN(target.getTime())) return "--:--:--";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(target);
}

/**
 * Định dạng số tiền VND theo chuẩn Việt Nam không làm tròn sai số.
 */
export function formatVnd(amount: number | string | undefined | null): string {
  if (amount === undefined || amount === null) return "0 ₫";
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (isNaN(num)) return "0 ₫";
  return `${num.toLocaleString("vi-VN")} ₫`;
}
