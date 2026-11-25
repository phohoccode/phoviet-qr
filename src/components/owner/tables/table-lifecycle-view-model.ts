import type { OwnerTable } from "@/types/contracts/table-qr";
import {
  BADGE_SURFACE_CLASS,
  BADGE_VARIANT_STYLES,
  type BadgeVariant,
} from "@/components/ui/Badge";
import { MenuApiError } from "@/features/customer/api-client";

/**
 * Trạng thái vòng đời phiên bàn chuẩn xác định từ dữ liệu authoritative của server.
 * Backend là nguồn sự thật duy nhất (single source of truth).
 */
export type TableAuthoritativeStatus =
  | "inactive" // Bàn ngưng sử dụng
  | "empty" // Bàn trống (không có session)
  | "closed" // Phiên đã đóng / chờ mở phiên mới
  | "paid_occupied" // Đã thanh toán · Chờ giải phóng bàn
  | "checkout_pending" // Đang thanh toán / Chờ thanh toán
  | "expired_empty" // Phiên đã hết hạn (chưa phát sinh đơn)
  | "expired_unpaid" // Phiên đã hết hạn (còn đơn chưa thanh toán)
  | "active_empty" // Đang mở · Chưa có món (zero orders)
  | "active_occupied"; // Đang phục vụ (có món)

/**
 * Suy diễn trạng thái vòng đời phiên bàn từ backend fields.
 * Không suy đoán từ timer client, chỉ dựa vào table.active, table.session và sessionLifecycle authoritative từ server.
 */
export function getTableAuthoritativeStatus(
  table: OwnerTable,
): TableAuthoritativeStatus {
  if (!table.active) return "inactive";
  if (!table.session) return "empty";

  const { status, paymentStatus, orderCount, pinState } = table.session;
  const lifecycle = table.sessionLifecycle;

  if (status === "closed") return "closed";

  if (status === "checkout_pending") {
    if (paymentStatus === "paid" || lifecycle?.canClosePaid) return "paid_occupied";
    return "checkout_pending";
  }

  // status === 'open'
  const isExpired = lifecycle ? lifecycle.isExpired : pinState === "expired";
  const hasOrders = (lifecycle ? lifecycle.orderCount : (orderCount ?? 0)) > 0;

  if (isExpired) {
    return hasOrders ? "expired_unpaid" : "expired_empty";
  }

  return hasOrders ? "active_occupied" : "active_empty";
}

export type TableBadgeIcon =
  | "Power"
  | "UtensilsCrossed"
  | "Clock"
  | "CheckCircle2"
  | "AlertTriangle"
  | "AlertCircle";

export interface TableStatusBadgeConfig {
  status: TableAuthoritativeStatus;
  label: string;
  badgeVariant: BadgeVariant;
  badgeClass: string;
  textClass: string;
  borderClass: string;
  iconName: TableBadgeIcon;
  cardBgClass: string;
  cardBorderClass: string;
  canOpenSession: boolean;
  canEndEmptySession: boolean;
  requiresSettlement: boolean;
  canReleaseTable: boolean;
  explanation: string;
}

/**
 * Trả về cấu hình hiển thị UI badge, màu sắc, icon và phân quyền hành động
 * tuân theo thiết kế Emerald theme (#35977D) và Neo-Brutalism / Hard-Shadow nhẹ.
 */
export function getTableStatusBadgeConfig(
  status: TableAuthoritativeStatus,
  orderCount?: number,
): TableStatusBadgeConfig {
  switch (status) {
    case "inactive":
      return {
        status,
        label: "Ngưng dùng",
        badgeVariant: "neutral",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.neutral}`,
        textClass: "text-slate-400",
        borderClass: "border-slate-200",
        iconName: "Power",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80 opacity-60",
        canOpenSession: false,
        canEndEmptySession: false,
        requiresSettlement: false,
        canReleaseTable: false,
        explanation: "Bàn đang ngưng hoạt động.",
      };

    case "empty":
      return {
        status,
        label: "Bàn trống",
        badgeVariant: "neutral",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.neutral}`,
        textClass: "text-slate-500",
        borderClass: "border-slate-200",
        iconName: "UtensilsCrossed",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80 hover:border-slate-300",
        canOpenSession: true,
        canEndEmptySession: false,
        requiresSettlement: false,
        canReleaseTable: false,
        explanation: "Bàn sẵn sàng để mở phiên đón khách mới.",
      };

    case "closed":
      return {
        status,
        label: "Đã đóng · Sẵn sàng mở phiên",
        badgeVariant: "neutral",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.neutral}`,
        textClass: "text-slate-600",
        borderClass: "border-slate-200",
        iconName: "CheckCircle2",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80 hover:border-slate-300",
        canOpenSession: true,
        canEndEmptySession: false,
        requiresSettlement: false,
        canReleaseTable: false,
        explanation: "Phiên trước đã đóng hoàn tất. Có thể mở phiên mới.",
      };

    case "paid_occupied":
      return {
        status,
        label: "Đã thanh toán · Chờ giải phóng",
        badgeVariant: "brand",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.brand}`,
        textClass: "text-[#35977D]",
        borderClass: "border-[#C6E7DC]",
        iconName: "Clock",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80",
        canOpenSession: false,
        canEndEmptySession: false,
        requiresSettlement: false,
        canReleaseTable: true,
        explanation:
          "Đã thu tiền đủ. Bàn vẫn giữ cho khách. Bấm 'Giải phóng bàn' khi khách rời đi.",
      };

    case "checkout_pending":
      return {
        status,
        label: "Đang thanh toán / Chờ thanh toán",
        badgeVariant: "warning",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.warning}`,
        textClass: "text-amber-700",
        borderClass: "border-amber-200",
        iconName: "Clock",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80",
        canOpenSession: false,
        canEndEmptySession: false,
        requiresSettlement: true,
        canReleaseTable: false,
        explanation:
          "Khách đã bị khóa gọi thêm món. Cần xác nhận thu tiền trong Hóa đơn & Chốt tiền.",
      };

    case "expired_empty":
      return {
        status,
        label: "Phiên đã hết hạn · 0 món",
        badgeVariant: "warning",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.warning}`,
        textClass: "text-amber-700",
        borderClass: "border-amber-200",
        iconName: "AlertTriangle",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80",
        canOpenSession: false,
        canEndEmptySession: true,
        requiresSettlement: false,
        canReleaseTable: false,
        explanation:
          "Thời hạn phiên bàn đã hết và chưa có món nào. Bấm 'Kết thúc phiên hết hạn' để dọn phiên và mở phiên mới.",
      };

    case "expired_unpaid":
      return {
        status,
        label: "Phiên đã hết hạn · Chưa thanh toán",
        badgeVariant: "error",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.error}`,
        textClass: "text-rose-600",
        borderClass: "border-rose-200",
        iconName: "AlertCircle",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80",
        canOpenSession: false,
        canEndEmptySession: false,
        requiresSettlement: true,
        canReleaseTable: false,
        explanation:
          "Phiên bàn đã hết hạn nhưng vẫn còn món chưa thanh toán. Không thể force close. Cần xử lý thanh toán trước.",
      };

    case "active_empty":
      return {
        status,
        label: "Đang phục vụ · Có khách (0 món)",
        badgeVariant: "brand",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.brand}`,
        textClass: "text-[#35977D]",
        borderClass: "border-slate-200/80",
        iconName: "UtensilsCrossed",
        cardBgClass: "bg-white",
        cardBorderClass: "border-slate-200/80",
        canOpenSession: false,
        canEndEmptySession: true,
        requiresSettlement: false,
        canReleaseTable: false,
        explanation:
          "Phiên bàn đang mở nhưng khách chưa gửi món nào. Có thể kết thúc phiên trống an toàn.",
      };

    case "active_occupied":
    default:
      return {
        status,
        label:
          orderCount && orderCount > 0
            ? `Đang phục vụ (${orderCount} món)`
            : "Đang phục vụ",
        badgeVariant: "brand",
        badgeClass: `${BADGE_SURFACE_CLASS} ${BADGE_VARIANT_STYLES.brand}`,
        textClass: "text-[#35977D]",
        borderClass: "border-[#35977D]",
        iconName: "UtensilsCrossed",
        cardBgClass: "bg-[#E8F4F0]/50",
        cardBorderClass: "border-[#35977D] shadow-none",
        canOpenSession: false,
        canEndEmptySession: false,
        requiresSettlement: true,
        canReleaseTable: false,
        explanation: "Bàn đang có khách phục vụ món ăn.",
      };
  }
}

/**
 * Trả về lý do rõ ràng vì sao không thể mở phiên mới cho bàn,
 * giúp chủ quán hiểu ngay hành động cần làm thay vì bấm nút bị lỗi 409 mù mờ.
 */
export function getCannotOpenSessionReason(table: OwnerTable): string | null {
  if (!table.active) {
    return "Bàn đang ngưng sử dụng. Hãy bật dùng lại bàn trước khi mở phiên.";
  }
  if (!table.session) return null; // Sẵn sàng mở phiên

  const status = getTableAuthoritativeStatus(table);
  switch (status) {
    case "closed":
      return null; // Đã đóng, có thể mở mới
    case "paid_occupied":
      return "Bàn đã thanh toán nhưng chưa giải phóng. Hãy bấm 'Hoàn tất & Giải phóng bàn' trước khi mở phiên mới.";
    case "checkout_pending":
      return "Bàn đang trong quá trình thanh toán. Cần hoàn tất thu tiền và giải phóng bàn trước khi mở phiên mới.";
    case "expired_unpaid":
      return "Phiên bàn đã hết hạn nhưng vẫn còn đơn chưa thanh toán. Vui lòng vào 'Hóa đơn & Chốt tiền' để quyết toán trước khi mở phiên mới.";
    case "expired_empty":
      return "Phiên bàn cũ đã hết hạn. Hãy bấm 'Kết thúc phiên hết hạn' để dọn phiên và mở phiên mới.";
    case "active_empty":
      return "Bàn đang có phiên hoạt động (chưa có món). Có thể kết thúc phiên trống nếu khách đổi ý không ngồi.";
    case "active_occupied":
      return "Bàn đang phục vụ khách. Cần thanh toán và giải phóng bàn khi khách ra về.";
    default:
      return "Bàn đang có phiên hoạt động trên hệ thống.";
  }
}

export interface StaleSessionCheckResult {
  isStale: boolean;
  message?: string;
  reason?:
    | "session_closed"
    | "session_version_mismatch"
    | "session_id_mismatch"
    | "table_missing";
}

/**
 * Kiểm tra xem session đang thao tác trên modal/sheet có bị stale
 * do thiết bị khác (hoặc tab khác) đã cập nhật hoặc đóng phiên hay không.
 */
export function checkSessionStaleness(
  activeSessionId: string | null | undefined,
  activeSessionVersion: number | undefined,
  latestTable: OwnerTable | undefined | null,
): StaleSessionCheckResult {
  if (!activeSessionId) return { isStale: false };
  if (!latestTable) {
    return {
      isStale: true,
      message: "Bàn không còn tồn tại hoặc đã bị xóa khỏi quán.",
      reason: "table_missing",
    };
  }
  if (!latestTable.session) {
    return {
      isStale: true,
      message: "Trạng thái bàn đã thay đổi: Phiên bàn đã được đóng từ thiết bị khác.",
      reason: "session_closed",
    };
  }
  if (latestTable.session.id !== activeSessionId) {
    return {
      isStale: true,
      message: "Trạng thái bàn đã thay đổi: Bàn đã được mở phiên mới từ thiết bị khác.",
      reason: "session_id_mismatch",
    };
  }
  if (
    activeSessionVersion !== undefined &&
    latestTable.session.version !== activeSessionVersion
  ) {
    return {
      isStale: true,
      message: "Trạng thái bàn đã thay đổi ở thiết bị khác. Đang làm mới dữ liệu...",
      reason: "session_version_mismatch",
    };
  }
  return { isStale: false };
}

/**
  * Dịch mã lỗi domain của backend sang thông điệp tiếng Việt tường minh cho chủ quán.
  */
export function getLifecycleErrorMessage(err: unknown): string {
  if (err instanceof MenuApiError) {
    const code = err.error.code;
    switch (code) {
      case "SESSION_HAS_ORDERS":
        return "Bàn đã phát sinh đơn hàng. Không thể kết thúc phiên trống. Vui lòng kiểm tra hóa đơn và chốt tiền.";
      case "PAYMENT_PENDING":
        return "Giao dịch thanh toán của bàn đang được xử lý. Vui lòng đối soát thanh toán trước khi kết thúc phiên.";
      case "PAYMENT_REVIEW_REQUIRED":
        return "Đơn hàng đang chờ duyệt thanh toán. Không thể giải phóng bàn cho đến khi hoàn tất xem xét.";
      case "SESSION_CHECKOUT_PENDING":
        return "Bàn đang trong quá trình chốt hóa đơn. Vui lòng hoàn tất hoặc hủy chốt hóa đơn.";
      case "INVALID_STATE_TRANSITION":
        return "Trạng thái phiên không hợp lệ để thực hiện thao tác này. Vui lòng làm mới danh sách bàn.";
      case "SESSION_ALREADY_CLOSED":
        return "Phiên bàn đã được đóng từ thiết bị khác. Danh sách bàn đang được cập nhật.";
      case "SESSION_STATE_CHANGED":
        return "Trạng thái bàn đã thay đổi ở thiết bị khác. Vui lòng làm mới và thử lại.";
      default:
        return err.error.message || "Không thể thực hiện thao tác. Vui lòng thử lại.";
    }
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Không thể kết thúc phiên bàn. Vui lòng thử lại.";
}

/**
 * Kiểm tra xem lỗi có phải do phiên bị đóng hoặc đổi trạng thái từ thiết bị khác hay không.
 */
export function isStaleLifecycleError(err: unknown): boolean {
  if (err instanceof MenuApiError) {
    const code = err.error.code;
    return code === "SESSION_ALREADY_CLOSED" || code === "SESSION_STATE_CHANGED";
  }
  return false;
}

