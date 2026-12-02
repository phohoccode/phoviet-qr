import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { OwnerTable, OwnerQrCode } from "@/types/contracts/table-qr";
import type { TableBillView } from "@/components/customer/bill/types";
import {
  getTableAuthoritativeStatus,
  getTableStatusBadgeConfig,
  getCannotOpenSessionReason,
  checkSessionStaleness,
  getLifecycleErrorMessage,
  isStaleLifecycleError,
} from "@/components/owner/tables/table-lifecycle-view-model";
import { MenuApiError } from "@/features/customer/api-client";
import { CloseEmptySessionDialog } from "@/components/owner/tables/CloseEmptySessionDialog";
import { TableManagementView } from "@/components/owner/tables/TableManagementView";
import { TableBillSettlementSheet } from "@/components/owner/tables/TableBillSettlementSheet";

describe("TABLE SESSION LIFECYCLE VIEW MODEL & UI TESTS", () => {
  const baseTable: OwnerTable = {
    id: "table-1",
    label: "Bàn 01",
    active: true,
    updatedAt: "2026-10-27T10:00:00Z",
    qr: null,
    session: null,
  };

  const mockQrCode: OwnerQrCode = {
    id: "qr-1",
    type: "table",
    publicCode: "PV-TBL-01",
    path: "/q/PV-TBL-01",
    publicUrl: "http://localhost:3000/q/PV-TBL-01",
    active: true,
    updatedAt: "2026-10-27T10:00:00Z",
    retiredAt: null,
    table: { id: "table-1", label: "Bàn 01" },
  };

  describe("1. Pure View-Model Status & Permissions", () => {
    it("Bàn ngưng sử dụng -> status 'inactive'", () => {
      const table: OwnerTable = { ...baseTable, active: false };
      expect(getTableAuthoritativeStatus(table)).toBe("inactive");
      const badge = getTableStatusBadgeConfig("inactive");
      expect(badge.label).toBe("Ngưng dùng");
      expect(badge.canOpenSession).toBe(false);
      expect(getCannotOpenSessionReason(table)).toContain("ngưng sử dụng");
    });

    it("Bàn trống hoàn toàn (session = null) -> status 'empty'", () => {
      const table: OwnerTable = { ...baseTable, active: true, session: null };
      expect(getTableAuthoritativeStatus(table)).toBe("empty");
      const badge = getTableStatusBadgeConfig("empty");
      expect(badge.label).toBe("Bàn trống");
      expect(badge.canOpenSession).toBe(true);
      expect(getCannotOpenSessionReason(table)).toBeNull();
    });

    it("Bàn có session closed -> status 'closed'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-closed",
          status: "closed",
          openedAt: "2026-10-27T08:00:00Z",
          closedAt: "2026-10-27T09:00:00Z",
          orderCount: 2,
          totalVnd: 100000,
          paymentStatus: "paid",
          version: 3,
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("closed");
      const badge = getTableStatusBadgeConfig("closed");
      expect(badge.canOpenSession).toBe(true);
      expect(getCannotOpenSessionReason(table)).toBeNull();
    });

    it("Bàn checkout_pending và đã thanh toán -> status 'paid_occupied'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-paid",
          status: "checkout_pending",
          openedAt: "2026-10-27T08:00:00Z",
          closedAt: null,
          orderCount: 3,
          totalVnd: 150000,
          paymentStatus: "paid",
          version: 4,
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("paid_occupied");
      const badge = getTableStatusBadgeConfig("paid_occupied");
      expect(badge.label).toBe("Đã thanh toán · Chờ giải phóng");
      expect(badge.canOpenSession).toBe(false);
      expect(badge.canReleaseTable).toBe(true);
      expect(getCannotOpenSessionReason(table)).toContain("Hoàn tất & Giải phóng bàn");
    });

    it("Bàn checkout_pending nhưng chưa thanh toán -> status 'checkout_pending'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-pending",
          status: "checkout_pending",
          openedAt: "2026-10-27T08:00:00Z",
          closedAt: null,
          orderCount: 1,
          totalVnd: 60000,
          paymentStatus: "unpaid",
          version: 2,
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("checkout_pending");
      const badge = getTableStatusBadgeConfig("checkout_pending");
      expect(badge.requiresSettlement).toBe(true);
      expect(badge.canOpenSession).toBe(false);
    });

    it("Bàn open, pinState = 'expired', 0 đơn -> status 'expired_empty'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-expired-0",
          status: "open",
          openedAt: "2026-10-26T08:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
          pinState: "expired",
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("expired_empty");
      const badge = getTableStatusBadgeConfig("expired_empty");
      expect(badge.label).toBe("Phiên đã hết hạn · 0 món");
      expect(badge.canEndEmptySession).toBe(true);
      expect(badge.requiresSettlement).toBe(false);
      expect(badge.canOpenSession).toBe(false);
      expect(getCannotOpenSessionReason(table)).toContain("Kết thúc phiên hết hạn");
    });

    it("Bàn open, pinState = 'expired', có đơn chưa thanh toán -> status 'expired_unpaid'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-expired-unpaid",
          status: "open",
          openedAt: "2026-10-26T08:00:00Z",
          closedAt: null,
          orderCount: 2,
          totalVnd: 120000,
          paymentStatus: "unpaid",
          version: 2,
          pinState: "expired",
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("expired_unpaid");
      const badge = getTableStatusBadgeConfig("expired_unpaid");
      expect(badge.label).toBe("Phiên đã hết hạn · Chưa thanh toán");
      expect(badge.canEndEmptySession).toBe(false); // Không được force close khi có đơn!
      expect(badge.requiresSettlement).toBe(true);
      expect(getCannotOpenSessionReason(table)).toContain("Hóa đơn & Chốt tiền");
    });

    it("Bàn open, pinState active/legacy, 0 đơn -> status 'active_empty'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-open-0",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
          pinState: "active",
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("active_empty");
      const badge = getTableStatusBadgeConfig("active_empty");
      expect(badge.label).toBe("Đang phục vụ · Có khách (0 món)");
      expect(badge.canEndEmptySession).toBe(true);
    });

    it("Bàn open, có món đang phục vụ -> status 'active_occupied'", () => {
      const table: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-active",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 3,
          totalVnd: 180000,
          paymentStatus: "unpaid",
          version: 2,
          pinState: "active",
        },
      };
      expect(getTableAuthoritativeStatus(table)).toBe("active_occupied");
      const badge = getTableStatusBadgeConfig("active_occupied", 3);
      expect(badge.label).toBe("Đang phục vụ (3 món)");
      expect(badge.canEndEmptySession).toBe(false);
    });
  });

  describe("2. Stale Session Detection (Cross-Device)", () => {
    it("Phát hiện phiên bị đóng từ thiết bị khác khi latestTable.session = null", () => {
      const activeSessionId = "sess-123";
      const result = checkSessionStaleness(activeSessionId, 1, {
        ...baseTable,
        session: null,
      });
      expect(result.isStale).toBe(true);
      expect(result.reason).toBe("session_closed");
      expect(result.message).toContain("đóng từ thiết bị khác");
    });

    it("Phát hiện phiên bị mở mới từ thiết bị khác (ID khác)", () => {
      const activeSessionId = "sess-old";
      const result = checkSessionStaleness(activeSessionId, 1, {
        ...baseTable,
        session: {
          id: "sess-new",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
        },
      });
      expect(result.isStale).toBe(true);
      expect(result.reason).toBe("session_id_mismatch");
    });

    it("Phát hiện phiên thay đổi version từ thiết bị khác", () => {
      const activeSessionId = "sess-123";
      const result = checkSessionStaleness(activeSessionId, 1, {
        ...baseTable,
        session: {
          id: "sess-123",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 1,
          totalVnd: 60000,
          paymentStatus: "unpaid",
          version: 2,
        },
      });
      expect(result.isStale).toBe(true);
      expect(result.reason).toBe("session_version_mismatch");
    });

    it("Không báo stale khi cùng session ID và version", () => {
      const activeSessionId = "sess-123";
      const result = checkSessionStaleness(activeSessionId, 1, {
        ...baseTable,
        session: {
          id: "sess-123",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
        },
      });
      expect(result.isStale).toBe(false);
    });
  });

  describe("3. CloseEmptySessionDialog Component", () => {
    it("Render hộp thoại kết thúc phiên hết hạn chính xác tiêu đề và cảnh báo thu hồi mã PIN", () => {
      const tableWithExpiredSession: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-exp-123456",
          status: "open",
          openedAt: "2026-10-26T08:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
          pinState: "expired",
        },
      };

      const html = renderToStaticMarkup(
        React.createElement(CloseEmptySessionDialog, {
          isOpen: true,
          table: tableWithExpiredSession,
          onClose: vi.fn(),
          onConfirm: vi.fn(),
        })
      );

      expect(html).toContain("Kết thúc phiên hết hạn · Bàn 01");
      expect(html).toContain("Mã phiên: <span class=\"font-mono font-medium text-slate-900\">sess-exp...</span>");
      expect(html).toContain("Mã PIN và quyền truy cập QR Quick của khách tại phiên này sẽ");
      expect(html).toContain("hết hiệu lực ngay lập tức");
      expect(html).toContain("Bàn trống");
      expect(html).toContain("Xác nhận kết thúc phiên");
    });

    it("Render thông báo lỗi khi thao tác đóng phiên thất bại", () => {
      const tableWithEmptySession: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-act-123456",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
          pinState: "active",
        },
      };

      const html = renderToStaticMarkup(
        React.createElement(CloseEmptySessionDialog, {
          isOpen: true,
          table: tableWithEmptySession,
          errorMessage: "Trạng thái phiên bàn đã thay đổi ở thiết bị khác.",
          onClose: vi.fn(),
          onConfirm: vi.fn(),
        })
      );

      expect(html).toContain("Kết thúc phiên trống · Bàn 01");
      expect(html).toContain("Trạng thái phiên bàn đã thay đổi ở thiết bị khác.");
      expect(html).toContain("role=\"alert\"");
    });
  });

  describe("4. TableManagementView Grid & Authoritative Rendering", () => {
    it("Hiển thị badge Phiên đã hết hạn · 0 món và không ép thanh toán giả", () => {
      const expiredEmptyTable: OwnerTable = {
        id: "tbl-expired",
        label: "Bàn 09",
        active: true,
        updatedAt: "2026-10-27T08:00:00Z",
        qr: mockQrCode,
        session: {
          id: "sess-exp-09",
          status: "open",
          openedAt: "2026-10-26T08:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
          pinState: "expired",
        },
      };

      const html = renderToStaticMarkup(
        React.createElement(TableManagementView, {
          tables: [expiredEmptyTable],
          qrCodes: [mockQrCode],
        })
      );

      expect(html).toContain("Bàn 09");
      expect(html).toContain("Phiên đã hết hạn · 0 món");
      expect(html).toContain("Chi tiết");
    });

    it("Hiển thị badge Phiên đã hết hạn · Chưa thanh toán cho bàn hết hạn nhưng có món", () => {
      const expiredUnpaidTable: OwnerTable = {
        id: "tbl-exp-unpaid",
        label: "Bàn 10",
        active: true,
        updatedAt: "2026-10-27T08:00:00Z",
        qr: mockQrCode,
        session: {
          id: "sess-exp-10",
          status: "open",
          openedAt: "2026-10-26T08:00:00Z",
          closedAt: null,
          orderCount: 2,
          totalVnd: 120000,
          paymentStatus: "unpaid",
          version: 2,
          pinState: "expired",
        },
      };

      const html = renderToStaticMarkup(
        React.createElement(TableManagementView, {
          tables: [expiredUnpaidTable],
          qrCodes: [mockQrCode],
        })
      );

      expect(html).toContain("Bàn 10");
      expect(html).toContain("Phiên đã hết hạn · Chưa thanh toán");
      expect(html).toContain("120.000 đ");
    });
  });

  describe("5. TableBillSettlementSheet Lifecycle & PIN Disclaimers", () => {
    const baseBill: TableBillView = {
      table: { id: "table-1", label: "Bàn 01" },
      session: {
        id: "sess-1",
        status: "open",
        paymentStatus: "unpaid",
        openedAt: "2026-10-27T10:00:00Z",
        closedAt: null,
        orderCount: 0,
        totalVnd: 0,
        version: 1,
        pinState: "expired",
      },
      orders: [],
      totalVnd: 0,
      outstandingOrders: 0,
      billVersion: "b1",
      canAcceptMoreOrders: false,
      canSettle: false,
      settledAt: null,
      paymentMethod: null,
    };

    it("Hiển thị CTA Kết thúc phiên hết hạn (0 món) cho bàn trống hết hạn thay vì nút bị disable", () => {
      const expiredTable: OwnerTable = {
        ...baseTable,
        session: baseBill.session,
      };

      const html = renderToStaticMarkup(
        React.createElement(TableBillSettlementSheet, {
          table: expiredTable,
          bill: baseBill,
          isOpen: true,
          onClose: vi.fn(),
        })
      );

      // Header hiển thị đúng tên bàn & thông tin phiên rỗng
      expect(html).toContain("Bàn 01");
      expect(html).toContain("Bàn chưa có đơn hàng");
      // Footer có nút kết thúc phiên an toàn, không bắt chốt hóa đơn giả
      expect(html).toContain("Kết thúc phiên hết hạn (0 món)");
      expect(html).toContain("Bàn chưa phát sinh đơn. Kết thúc phiên để thu hồi PIN và mở phiên mới mà không cần thanh toán giả.");
    });

    it("Có ghi chú rõ ràng Đổi PIN không gia hạn phiên bàn", () => {
      const activeTable: OwnerTable = {
        ...baseTable,
        session: {
          ...baseBill.session,
          pinState: "active",
        },
      };

      const html = renderToStaticMarkup(
        React.createElement(TableBillSettlementSheet, {
          table: activeTable,
          bill: { ...baseBill, session: { ...baseBill.session, pinState: "active" } },
          isOpen: true,
          initialTab: "pin",
          onClose: vi.fn(),
        })
      );

      // Nút Tạo PIN mới có disclaimer đi kèm
      expect(html).toContain("Tạo PIN mới");
      expect(html).toContain("* Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không gia hạn thời hạn của phiên bàn.");
    });
  });

  describe("5. sessionLifecycle Authoritative Projection & Error Handling", () => {
    it("Ưu tiên sessionLifecycle.isExpired và sessionLifecycle.orderCount nếu có", () => {
      const tableWithLifecycle: OwnerTable = {
        ...baseTable,
        session: {
          id: "sess-1",
          status: "open",
          openedAt: "2026-10-27T10:00:00Z",
          closedAt: null,
          orderCount: 0,
          totalVnd: 0,
          paymentStatus: "unpaid",
          version: 1,
          pinState: "active", // client thinks active
        },
        sessionLifecycle: {
          sessionStatus: "open",
          expiresAt: "2026-10-27T09:00:00Z",
          isExpired: true, // server says expired!
          orderCount: 0,
          outstandingOrderCount: 0,
          paymentStatus: "unpaid",
          hasPaymentIntent: false,
          hasSuccessfulSettlement: false,
          canCloseEmpty: true,
          canClosePaid: false,
          canOpenNew: false,
          blockedReason: "expired",
          version: 1,
        },
      };

      // Server is single source of truth: should be expired_empty
      expect(getTableAuthoritativeStatus(tableWithLifecycle)).toBe("expired_empty");
    });

    it("Dịch chính xác toàn bộ mã lỗi domain sang tiếng Việt cho chủ quán", () => {
      const errors = [
        { code: "SESSION_HAS_ORDERS", expected: "Bàn đã phát sinh đơn hàng" },
        { code: "PAYMENT_PENDING", expected: "Giao dịch thanh toán của bàn đang được xử lý" },
        { code: "PAYMENT_REVIEW_REQUIRED", expected: "Đơn hàng đang chờ duyệt thanh toán" },
        { code: "SESSION_CHECKOUT_PENDING", expected: "Bàn đang trong quá trình chốt hóa đơn" },
        { code: "INVALID_STATE_TRANSITION", expected: "Trạng thái phiên không hợp lệ" },
        { code: "SESSION_ALREADY_CLOSED", expected: "Phiên bàn đã được đóng từ thiết bị khác" },
        { code: "SESSION_STATE_CHANGED", expected: "Trạng thái bàn đã thay đổi ở thiết bị khác" },
      ];

      for (const { code, expected } of errors) {
        const err = new MenuApiError(409, { code, message: "Server message" });
        expect(getLifecycleErrorMessage(err)).toContain(expected);
      }
    });

    it("isStaleLifecycleError nhận diện đúng lỗi cần refetch và đóng modal", () => {
      expect(isStaleLifecycleError(new MenuApiError(409, { code: "SESSION_ALREADY_CLOSED", message: "" }))).toBe(true);
      expect(isStaleLifecycleError(new MenuApiError(409, { code: "SESSION_STATE_CHANGED", message: "" }))).toBe(true);
      expect(isStaleLifecycleError(new MenuApiError(409, { code: "SESSION_HAS_ORDERS", message: "" }))).toBe(false);
      expect(isStaleLifecycleError(new Error("Network error"))).toBe(false);
    });
  });
});
