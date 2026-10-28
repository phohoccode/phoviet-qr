/**
 * Format mã PIN 6 số cho giao diện người dùng (XXX XXX).
 * Ví dụ: '482619' -> '482 619', '012345' -> '012 345'.
 * Nếu là chuỗi không phải 6 số (legacy), giữ nguyên.
 */
export function formatTablePin(pin: string): string {
  const digitsOnly = pin.replace(/\D/g, '');
  if (digitsOnly.length === 6) {
    return `${digitsOnly.slice(0, 3)} ${digitsOnly.slice(3, 6)}`;
  }
  return pin;
}

/**
 * Trích xuất 6 chữ số liền nhau để sao chép vào clipboard hoặc gửi API,
 * bảo toàn số 0 ở đầu.
 */
export function extractContiguousPin(pin: string): string {
  const digitsOnly = pin.replace(/\D/g, '');
  if (digitsOnly.length === 6) {
    return digitsOnly;
  }
  return pin.trim();
}

