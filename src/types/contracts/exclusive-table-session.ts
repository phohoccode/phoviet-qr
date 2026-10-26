/**
 * EXCLUSIVE TABLE SESSION I01 CONTRACT ALIGNMENT (Gemini Presentation & Client Adapters)
 * Aligned with docs/handoffs/EXCLUSIVE_TABLE_SESSION_I01_CODEX_CONTRACT.md
 *
 * Rules:
 * - Each table session admits only ONE representative device to place orders.
 * - Scanning QR or verifying PIN does NOT claim the table.
 * - Only the first server-confirmed DINE-IN order claims the session (holder).
 * - Takeaway orders remain multi-client shared QR (no single-device lock).
 */

import type { Id, IsoTimestamp } from '../../../docs/contracts/types';

/** Trạng thái phân quyền gọi món trực quan của khách tại bàn (Presentation State) */
export type TableSessionOrderingAccess =
  | 'eligible_unclaimed'        // Phiên mở, chưa thiết bị nào chiếm. Khách được xem menu, chọn món, nhập PIN.
  | 'claimed_by_me'             // Thiết bị hiện tại đã đặt đơn đầu thành công và đang giữ quyền gọi thêm.
  | 'table_in_use'              // Bàn đã có thiết bị đại diện khác đặt đơn. Thiết bị này bị chặn gửi đơn.
  | 'checkout_pending'          // Chủ quán đang chốt thanh toán. Khóa toàn bộ đơn mới kể cả holder.
  | 'session_closed'            // Phiên bàn đã kết thúc, chờ mở phiên mới.
  | 'grant_expired'             // Quyền xác minh phiên đã hết hạn.
  | 'verification_required'     // Cần xác minh PIN hoặc phương thức admission trước khi gọi món.
  | 'admission_disabled';       // Quán tạm ngưng nhận đơn đặt món hoặc không cho phép admission.

/** Chế độ xác thực vào bàn khi quét QR (Tết QR Quick I02) */
export type TableEntryMode = 'PIN_REQUIRED' | 'QR_QUICK' | 'QR_QUICK_WITH_LOCATION';

/** Các mã lỗi nghiệp vụ chuẩn từ máy chủ (Server Error Codes) */
export type ExclusiveSessionErrorCode =
  | 'TABLE_IN_USE'
  | 'SESSION_CHECKOUT_IN_PROGRESS'
  | 'SESSION_CHECKOUT_PENDING'
  | 'SESSION_CLOSED'
  | 'GUEST_GRANT_EXPIRED'
  | 'SESSION_EXPIRED'
  | 'SESSION_REQUIRED'
  | 'STORE_NOT_ACCEPTING_ORDERS'
  | 'INVALID_SESSION_CODE'
  | 'RATE_LIMITED'
  | 'ORDER_NOT_FOUND'
  | 'RECEIPT_ACCESS_DENIED'
  | 'RECEIPT_EXPIRED'
  | 'QR_INVALID_OR_ROTATED'
  | 'ADMISSION_DISABLED'
  | 'LOCATION_REQUIRED'
  | 'LOCATION_OUTSIDE_ALLOWED_AREA'
  | 'LOCATION_ACCURACY_INSUFFICIENT';

/** Thông báo chuẩn hóa hiển thị cho người dùng tương ứng với từng mã lỗi (Section 5 Contract) */
export const EXCLUSIVE_SESSION_ERROR_MESSAGES: Record<ExclusiveSessionErrorCode, string> = {
  TABLE_IN_USE: 'Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn đang ngồi tại bàn.',
  SESSION_CHECKOUT_IN_PROGRESS: 'Bàn đang thanh toán, vui lòng chờ.',
  SESSION_CHECKOUT_PENDING: 'Bàn đang thanh toán. Hiện không thể gọi thêm món.',
  SESSION_CLOSED: 'Phiên bàn đã kết thúc, hãy quét lại mã khi quán mở phiên mới.',
  GUEST_GRANT_EXPIRED: 'Phiên xác minh đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ khôi phục quyền gọi món.',
  SESSION_EXPIRED: 'Phiên bàn đã kết thúc, vui lòng hỏi quán.',
  SESSION_REQUIRED: 'Cần xác thực mã phiên bàn trước khi đặt món.',
  STORE_NOT_ACCEPTING_ORDERS: 'Quán đang tạm ngừng nhận đơn tại bàn',
  INVALID_SESSION_CODE: 'Mã PIN bàn không chính xác.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
  ORDER_NOT_FOUND: 'Không tìm thấy thông tin đơn hàng.',
  RECEIPT_ACCESS_DENIED: 'Bạn không có quyền xem hóa đơn này.',
  RECEIPT_EXPIRED: 'Hóa đơn đã hết thời hạn xem.',
  QR_INVALID_OR_ROTATED: 'Mã QR không còn hiệu lực',
  ADMISSION_DISABLED: 'Quán đang tạm ngừng nhận đơn tại bàn',
  LOCATION_REQUIRED: 'Yêu cầu vị trí để đặt món nhanh.',
  LOCATION_OUTSIDE_ALLOWED_AREA: 'Vị trí của bạn nằm ngoài phạm vi quán.',
  LOCATION_ACCURACY_INSUFFICIENT: 'Độ chính xác định vị không đủ. Vui lòng bật định vị chính xác cao hoặc dùng mã PIN.',
};

/** Gợi ý chính sách sản phẩm hiển thị khi khách quét QR / xác minh PIN bàn chưa chiếm */
export const UNCLAIMED_TABLE_POLICY_HINT = 'Bàn sẽ được giữ cho bạn sau khi đơn đầu tiên được xác nhận.';

/** Payload xin mã ghép đôi phục hồi thiết bị (khách hàng / thiết bị nhận) */
export interface PublicRecoveryChallengeRequest {
  qrCode: string;
}

/** Kết quả sinh challenge phục hồi cho thiết bị nhận (hiển thị cho nhân viên) */
export interface PublicRecoveryChallengeResponse {
  challenge: string;
  expiresAt: IsoTimestamp;
}

/** Payload yêu cầu chuyển quyền thiết bị (Owner Recovery Request - dành cho Owner UI) */
export interface OwnerDeviceRecoverRequest {
  challenge: string;
  requestId: string;
  expectedVersion: number;
  reason: string;
  confirm: true;
}

/** Kết quả chuyển quyền thiết bị thành công từ server */
export interface OwnerDeviceRecoverResponse {
  sessionId: Id;
  sessionVersion: number;
  revokedOldDevice: boolean;
  transferredAt: IsoTimestamp;
}

/** Payload rút gọn dùng cho UI component adapter */
export interface OwnerDeviceTransferInput {
  sessionId: Id;
  expectedVersion: number;
  challenge?: string;
  reason?: string;
}

/**
 * Kiểm tra xem mã lỗi có phải là lỗi xung đột do bàn đã có người khác chiếm hay không
 */
export function isTableInUseError(code?: string | null): boolean {
  return code === 'TABLE_IN_USE';
}

/**
 * Kiểm tra xem mã lỗi có phải là lỗi phiên đang thanh toán hoặc đã đóng
 */
export function isSessionLockedError(code?: string | null): boolean {
  return (
    code === 'SESSION_CHECKOUT_IN_PROGRESS' ||
    code === 'SESSION_CHECKOUT_PENDING' ||
    code === 'SESSION_CLOSED'
  );
}
