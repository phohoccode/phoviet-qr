const vndNumberFormatter = new Intl.NumberFormat("vi-VN");
const vndCurrencyFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

/**
 * Định dạng số nguyên VND sang chuỗi hiển thị giao diện chuẩn (ví dụ: "45.000 đ")
 * bằng 1 instance Intl.NumberFormat dùng chung toàn ứng dụng.
 */
export function formatVndPrice(amountVnd: number): string {
  return `${vndNumberFormatter.format(amountVnd)} đ`;
}

/**
 * Định dạng số nguyên theo phân tách hàng nghìn chuẩn Việt Nam (ví dụ: "45.000").
 */
export function formatVndNumber(amountVnd: number): string {
  return vndNumberFormatter.format(amountVnd);
}

/**
 * Định dạng tiền tệ chuẩn Intl currency (ví dụ: "45.000 ₫").
 */
export function formatVndCurrency(amountVnd: number): string {
  return vndCurrencyFormatter.format(amountVnd);
}
