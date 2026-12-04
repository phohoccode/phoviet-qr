import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TableBillSheet } from "@/components/customer/bill/TableBillSheet";
import { CartSheet } from "@/components/customer/cart/CartSheet";
import { ItemDetailSheet } from "@/components/customer/ItemDetailSheet";
import type {
  CartReadiness,
  CustomerCartActions,
  CustomerCartItem,
  CustomerCartState,
} from "@/components/customer/cart/types";
import type { MenuItem } from "@contracts";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe("TableBillSheet empty state & QR_QUICK unopened session UX", () => {
  const sampleItem: CustomerCartItem = {
    lineId: "line-pho-thuong",
    menuItemId: "item-pho",
    name: "Phở",
    variantId: "var-thuong",
    variantName: "Thường",
    basePriceVnd: 30000,
    quantity: 1,
    selectedOptions: [],
    note: null,
    imageUrl: null,
    available: true,
    priceChanged: false,
    proposedUnitPriceVnd: 30000,
  };

  const cartState: CustomerCartState = {
    items: [sampleItem],
    totalQuantity: 1,
    subtotalVnd: 30000,
    isStorageAvailable: true,
  };

  const cartActions: CustomerCartActions = {
    addLine: () => ({ ok: true, value: undefined }),
    updateQuantity: () => ({ ok: true, value: undefined }),
    setQuantity: () => ({ ok: true, value: undefined }),
    removeLine: () => ({ ok: true, value: undefined }),
    editLine: () => ({ ok: true, value: undefined }),
    clearCart: () => ({ ok: true, value: undefined }),
  };

  const readiness: CartReadiness = {
    status: "blocked_verification",
    issues: [],
    canProceedToReview: true,
    canSubmitOrder: false,
    tableNeedsVerification: false,
    hasUnavailableItems: false,
    hasPriceChanges: false,
    hasInvalidOptions: false,
    noteReviewRequired: false,
    contextChanged: false,
    isEmpty: false,
    blockingReasons: [],
  };

  describe("1. TableBillSheet khi vừa vào bàn chưa gọi món", () => {
    it('hiển thị "Chưa có hóa đơn cho bàn này" thay vì "Không thể xem lại hóa đơn" khi bàn eligible_unclaimed', () => {
      const html = renderToStaticMarkup(
        React.createElement(TableBillSheet, {
          isOpen: true,
          onClose: () => {},
          bill: null,
          errorCode: "SESSION_REQUIRED",
          errorMessage: "Vui lòng nhập mã PIN bàn để tiếp tục.",
          tableLabel: "Bàn 01",
          orderingAccess: "eligible_unclaimed",
          onOrderMore: () => {},
        }),
      );

      expect(html).toContain("Chưa có hóa đơn cho bàn này");
      expect(html).toContain("Chưa gọi món");
      expect(html).toContain("Chọn món ngay");
      expect(html).not.toContain("Không thể xem lại hóa đơn");
      expect(html).not.toContain("Không thể tải thông tin hóa đơn");
    });

    it('hiển thị "Chưa mở bàn" và "Chưa có hóa đơn cho bàn này" khi phiên bàn chưa mở', () => {
      const html = renderToStaticMarkup(
        React.createElement(TableBillSheet, {
          isOpen: true,
          onClose: () => {},
          bill: null,
          errorCode: "SESSION_REQUIRED",
          tableLabel: "Bàn 01",
          orderingAccess: "session_closed",
        }),
      );

      expect(html).toContain("Chưa có hóa đơn cho bàn này");
      expect(html).toContain("Chưa mở bàn");
      expect(html).not.toContain("Đang phục vụ");
      expect(html).not.toContain("Không thể xem lại hóa đơn");
    });

    it('vẫn hiển thị "Không thể xem lại hóa đơn" khi bị từ chối quyền thật (TABLE_IN_USE / RECEIPT_EXPIRED)', () => {
      const html = renderToStaticMarkup(
        React.createElement(TableBillSheet, {
          isOpen: true,
          onClose: () => {},
          bill: null,
          errorCode: "TABLE_IN_USE",
          tableLabel: "Bàn 01",
          orderingAccess: "table_in_use",
        }),
      );

      expect(html).toContain("Không thể xem lại hóa đơn");
      expect(html).toContain("Không khả dụng");
      expect(html).not.toContain("Đang phục vụ");
    });
  });

  describe("2. CartSheet & ItemDetailSheet khi bàn chưa mở ở chế độ tắt PIN (QR_QUICK)", () => {
    it("CartSheet không hiển thị nhắc mã PIN mà thông báo bàn chưa mở lượt và có nút kiểm tra lại", () => {
      const html = renderToStaticMarkup(
        React.createElement(CartSheet, {
          isOpen: true,
          onClose: () => {},
          cartState,
          cartActions,
          readiness,
          isTakeaway: false,
          tableLabel: "Bàn 01",
          isTableVerified: false,
          orderingAccess: "session_closed",
          effectiveTableEntryMode: "QR_QUICK",
          requiresPinEntry: false,
          onRefreshTableStatus: () => {},
        }),
      );

      expect(html).toContain("Bàn chưa mở lượt phục vụ");
      expect(html).toContain("Kiểm tra lại trạng thái bàn");
      expect(html).not.toContain("Cần nhập mã PIN bàn để gọi món");
      expect(html).not.toContain("Nhập mã PIN bàn để đặt món");
    });

    it("CartSheet hiển thị xác thực vị trí khi ở chế độ QR_QUICK_WITH_LOCATION", () => {
      const html = renderToStaticMarkup(
        React.createElement(CartSheet, {
          isOpen: true,
          onClose: () => {},
          cartState,
          cartActions,
          readiness,
          isTakeaway: false,
          tableLabel: "Bàn 01",
          isTableVerified: false,
          orderingAccess: "verification_required",
          effectiveTableEntryMode: "QR_QUICK_WITH_LOCATION",
          requiresPinEntry: false,
          onGoToVerifyTable: () => {},
        }),
      );

      expect(html).toContain("Cần xác nhận vị trí tại quán để gọi món");
      expect(html).toContain("Xác nhận vị trí bàn để đặt món");
      expect(html).not.toContain("Nhập mã PIN bàn để đặt món");
    });

    it("CartSheet giữ nguyên nhắc nhập mã PIN khi chế độ là PIN_REQUIRED", () => {
      const html = renderToStaticMarkup(
        React.createElement(CartSheet, {
          isOpen: true,
          onClose: () => {},
          cartState,
          cartActions,
          readiness,
          isTakeaway: false,
          tableLabel: "Bàn 01",
          isTableVerified: false,
          orderingAccess: "verification_required",
          effectiveTableEntryMode: "PIN_REQUIRED",
          requiresPinEntry: true,
          onGoToVerifyTable: () => {},
        }),
      );

      expect(html).toContain("Cần nhập mã PIN bàn để gọi món.");
      expect(html).toContain("Nhập mã PIN bàn để đặt món");
    });

    it("CartSheet không nhắc mã PIN khi chế độ là PIN_REQUIRED nhưng phiên bàn chưa mở (session_closed)", () => {
      const html = renderToStaticMarkup(
        React.createElement(CartSheet, {
          isOpen: true,
          onClose: () => {},
          cartState,
          cartActions,
          readiness,
          isTakeaway: false,
          tableLabel: "Bàn 01",
          isTableVerified: false,
          orderingAccess: "session_closed",
          effectiveTableEntryMode: "PIN_REQUIRED",
          requiresPinEntry: false,
          onRefreshTableStatus: () => {},
        }),
      );

      expect(html).toContain("Bàn chưa mở lượt phục vụ");
      expect(html).toContain("Kiểm tra lại trạng thái bàn");
      expect(html).not.toContain("Cần nhập mã PIN bàn để gọi món");
      expect(html).not.toContain("Nhập mã PIN bàn để đặt món");
    });

    it("ItemDetailSheet không nhắc nhập mã PIN khi bàn chưa mở ở chế độ QR_QUICK", () => {
      const menuItem: MenuItem = {
        id: "item-pho",
        categoryId: "cat-1",
        name: "Phở",
        description: null,
        priceVnd: 30000,
        priceMode: "single",
        variants: [],
        imageUrl: null,
        available: true,
        options: [],
        updatedAt: "2026-12-04T00:00:00Z",
      };

      const html = renderToStaticMarkup(
        React.createElement(ItemDetailSheet, {
          item: menuItem,
          isOpen: true,
          onClose: () => {},
          canAddToCart: true,
          isTableVerified: false,
          isTakeaway: false,
          orderingAccess: "session_closed",
          effectiveTableEntryMode: "QR_QUICK",
          requiresPinEntry: false,
        }),
      );

      expect(html).toContain("Bàn chưa mở lượt phục vụ");
      expect(html).not.toContain("Bạn cần nhập mã PIN bàn trước khi gửi đơn");
    });
  });
});
