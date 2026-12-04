import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { OrderDetail } from "@contracts";
import { buildVietQrPayload, parseVietQrPayload } from "@/lib/qr/vietqr";
import { PaymentQrPanel } from "@/components/customer/payment/PaymentQrPanel";
import { PaymentStatusPanel } from "@/components/customer/payment/PaymentStatusPanel";
import { PaymentCountdown } from "@/components/customer/payment/PaymentCountdown";
import { PaymentQrZoomModal } from "@/components/customer/payment/PaymentQrZoomModal";
import { TakeawayPaymentView } from "@/components/customer/payment/TakeawayPaymentView";
import { TableBillSheet } from "@/components/customer/bill/TableBillSheet";
import { CustomerSessionOrderHistory } from "@/components/customer/order/CustomerSessionOrderHistory";
import { OrderTrackingSkeleton } from "@/components/customer/order/OrderTrackingView";

describe("VietQR Checkout UX Upgrade", () => {
  it("parses valid EMVCo VietQR payload into bank, account number, amount, and description", () => {
    const payload = buildVietQrPayload({
      bankBin: "970422",
      accountNumber: "0123456789",
      amountVnd: 85000,
      description: "QR ORDER 12345",
    });

    const parsed = parseVietQrPayload(payload);
    expect(parsed).not.toBeNull();
    expect(parsed?.bankBin).toBe("970422");
    expect(parsed?.bank?.shortName).toBe("MB Bank");
    expect(parsed?.accountNumber).toBe("0123456789");
    expect(parsed?.amountVnd).toBe(85000);
    expect(parsed?.description).toBe("QR ORDER 12345");
  });

  it("returns null safely for non-EMVCo URLs or malformed QR strings", () => {
    expect(parseVietQrPayload(null)).toBeNull();
    expect(parseVietQrPayload("https://pay.payos.vn/web/abc")).toBeNull();
    expect(parseVietQrPayload("0002019999INVALID")).toBeNull();
  });

  it("renders amount hero, crisp QR with Quiet Zone, quick actions, and parsed transfer rows", () => {
    const payload = buildVietQrPayload({
      bankBin: "970436",
      accountNumber: "9988776655",
      amountVnd: 125000,
      description: "PHOVIET 042",
    });

    const html = renderToStaticMarkup(
      React.createElement(PaymentQrPanel, {
        amountVnd: 125000,
        qrPayload: payload,
        checkoutUrl: "https://pay.payos.vn/web/0123456789abcdef0123456789abcdef",
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }),
    );

    expect(html).toContain("125.000 đ");
    expect(html).toContain("tabular-nums");
    expect(html).toContain("Vietcombank");
    expect(html).toContain("/banks/970436.png");
    expect(html).toContain("9988776655");
    expect(html).toContain("PHOVIET 042");
    expect(html).toContain("Lưu QR");
    expect(html).toContain("Phóng to");
    expect(html).toContain("Mở trang thanh toán / app ngân hàng");
    expect(html).toContain('aria-label="Phóng to mã QR toàn màn hình"');
    expect(html).toContain('aria-label="Lưu mã QR về thiết bị"');
    expect(html).toContain('aria-label="Sao chép số tài khoản"');
    expect(html).toContain('aria-label="Sao chép nội dung chuyển khoản"');
  });

  it("renders skeleton loading state while QR instructions are still generating", () => {
    const html = renderToStaticMarkup(
      React.createElement(PaymentQrPanel, {
        amountVnd: 55000,
        qrPayload: null,
        checkoutUrl: null,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }),
    );

    expect(html).toContain("55.000 đ");
    expect(html).toContain("Đang tạo mã VietQR...");
    expect(html).toContain('role="status"');
  });

  it("renders isolated PaymentCountdown with tabular-nums and hides badge when expired", () => {
    const activeHtml = renderToStaticMarkup(
      React.createElement(PaymentCountdown, {
        expiresAt: new Date(Date.now() + 300 * 1000).toISOString(),
      }),
    );
    expect(activeHtml).toContain("tabular-nums");
    expect(activeHtml).toContain("Hiệu lực");

    const expiredHtml = renderToStaticMarkup(
      React.createElement(PaymentCountdown, {
        expiresAt: new Date(Date.now() - 5000).toISOString(),
        isExpired: true,
      }),
    );
    expect(expiredHtml).toBe("");
  });

  it("renders only one refresh button in footer (no duplicate top button) and no expired badge when order is expired", () => {
    const expiredOrder: OrderDetail = {
      id: "ord-expired-1",
      version: 1,
      storeId: "c0230000-0000-4000-8000-000000000001",
      type: "takeaway",
      status: "cancelled",
      statusLabel: "Đã hủy",
      fulfillmentStatus: "cancelled",
      paymentStatus: "expired",
      ticketNo: null,
      serviceDate: null,
      acceptedAt: null,
      tableSessionId: null,
      table: null,
      itemCount: 1,
      totalVnd: 35000,
      lines: [
        {
          id: "line-1",
          menuItemId: "c0220000-0000-4000-8000-000000000011",
          name: "Phở bò tái",
          baseUnitPriceVnd: 35000,
          unitPriceVnd: 35000,
          quantity: 1,
          lineTotalVnd: 35000,
          options: [],
          note: null,
        },
      ],
      payment: {
        kind: "takeaway",
        intentId: "intent-expired-1",
        status: "expired",
        statusLabel: "Thanh toán hết hạn",
        intentStatus: "expired",
        amountVnd: 35000,
        currency: "VND",
        updatedAt: "2026-10-24T00:00:00Z",
        expiresAt: "2026-10-24T00:15:00Z",
        reconciliationRequired: false,
      },
      createdAt: "2026-10-24T00:00:00Z",
      updatedAt: "2026-10-24T00:15:00Z",
    };

    const html = renderToStaticMarkup(
      React.createElement(TakeawayPaymentView, {
        order: expiredOrder,
        qrCode: "TAKEAWAY_QR",
      }),
    );

    const refreshMatches = html.match(/Làm mới mã thanh toán/g) ?? [];
    // Xuất hiện 1 lần trong aria-label và 1 lần trong text của nút footer duy nhất (không còn nút trùng bên trên)
    expect(refreshMatches).toHaveLength(2);
    expect(html).not.toContain(">Đã hết hạn<");
  });

  it("renders fullscreen QR Zoom modal with accessible dialog attributes", () => {
    const html = renderToStaticMarkup(
      React.createElement(PaymentQrZoomModal, {
        isOpen: true,
        onClose: () => undefined,
        qrImageSrc: "data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E",
        formattedAmount: "67.000 đ",
        bankName: "MB Bank",
        accountNumber: "0123456789",
        reference: "QR ORDER",
        onDownload: () => undefined,
      }),
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("67.000 đ");
    expect(html).toContain("MB Bank");
    expect(html).toContain("0123456789");
    expect(html).toContain("QR ORDER");
    expect(html).toContain("Lưu mã QR");
  });

  it("renders all key PaymentStatusPanel states cleanly including verifying and network_error", () => {
    const verifyingHtml = renderToStaticMarkup(
      React.createElement(PaymentStatusPanel, { status: "verifying" }),
    );
    expect(verifyingHtml).toContain("Đang xác nhận giao dịch...");
    expect(verifyingHtml).toContain("không chuyển khoản lại");

    const networkHtml = renderToStaticMarkup(
      React.createElement(PaymentStatusPanel, {
        status: "network_error",
        onCheckStatus: () => undefined,
      }),
    );
    expect(networkHtml).toContain("Mất kết nối mạng");
    expect(networkHtml).toContain("Đây không phải lỗi thanh toán");
    expect(networkHtml).toContain("Thử kiểm tra lại");
  });

  it("TakeawayPaymentView surfaces network_error when connectionState is offline while keeping layout invariants", () => {
    const order: OrderDetail = {
      id: "ord-offline-1",
      version: 1,
      storeId: "c0230000-0000-4000-8000-000000000001",
      type: "takeaway",
      status: "pending_payment",
      paymentStatus: "pending",
      ticketNo: null,
      table: null,
      itemCount: 1,
      totalVnd: 49000,
      lines: [
        {
          id: "line-1",
          menuItemId: "c0220000-0000-4000-8000-000000000011",
          name: "Phở bò tái",
          baseUnitPriceVnd: 49000,
          unitPriceVnd: 49000,
          quantity: 1,
          lineTotalVnd: 49000,
          options: [],
          note: null,
        },
      ],
      payment: {
        kind: "takeaway",
        intentId: "intent-offline-1",
        status: "pending",
        statusLabel: "Đang xác nhận thanh toán",
        intentStatus: "pending",
        amountVnd: 49000,
        currency: "VND",
        updatedAt: "2026-10-24T00:00:00Z",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
        checkoutUrl: "https://pay.payos.vn/web/0123456789abcdef0123456789abcdef",
        qrPayload: buildVietQrPayload({
          bankBin: "970422",
          accountNumber: "0123456789",
          amountVnd: 49000,
          description: "QR ORDER",
        }),
        reconciliationRequired: false,
      },
      createdAt: "2026-10-24T00:00:00Z",
      updatedAt: "2026-10-24T00:00:00Z",
    };

    const html = renderToStaticMarkup(
      React.createElement(TakeawayPaymentView, {
        order,
        qrCode: "TAKEAWAY_QR",
        connectionState: {
          mode: "offline",
          lastSyncedAt: null,
          hasLoadedSnapshot: true,
          isStale: true,
          retryAvailable: true,
        },
      }),
    );

    expect(html).toContain("Mất kết nối mạng");
    expect(html).toContain("49.000 đ");
    expect(html).toContain("MB Bank");
    expect(html).toContain("Tôi đã chuyển khoản");
  });

  it("renders synchronized Flat UI skeletons with reduced-motion support across customer drawers", () => {
    const qrLoadingHtml = renderToStaticMarkup(
      React.createElement(PaymentQrPanel, {
        amountVnd: 55000,
        qrPayload: null,
        checkoutUrl: null,
      }),
    );
    expect(qrLoadingHtml).toContain('aria-busy="true"');
    expect(qrLoadingHtml).toContain("motion-reduce:animate-none");
    expect(qrLoadingHtml).not.toContain("border-[#E9ECEA] p-5");

    const billLoadingHtml = renderToStaticMarkup(
      React.createElement(TableBillSheet, {
        isOpen: true,
        onClose: () => undefined,
        bill: null,
        isLoading: true,
        tableLabel: "Bàn 05",
      }),
    );
    expect(billLoadingHtml).toContain('role="status"');
    expect(billLoadingHtml).toContain('aria-busy="true"');
    expect(billLoadingHtml).toContain("Đang tải hóa đơn...");
    expect(billLoadingHtml).toContain("motion-reduce:animate-none");
    expect(billLoadingHtml).toContain("divide-y divide-[#E9ECEA]");

    const historyLoadingHtml = renderToStaticMarkup(
      React.createElement(CustomerSessionOrderHistory, {
        isOpen: true,
        onClose: () => undefined,
        history: null,
        isLoading: true,
        tableLabel: "Bàn 05",
      }),
    );
    expect(historyLoadingHtml).toContain('role="status"');
    expect(historyLoadingHtml).toContain('aria-busy="true"');
    expect(historyLoadingHtml).toContain("Đang tải các lượt gọi món…");
    expect(historyLoadingHtml).toContain("motion-reduce:animate-none");
    expect(historyLoadingHtml).toContain("divide-y divide-[#E9ECEA]");

    const trackingSkeletonHtml = renderToStaticMarkup(
      React.createElement(OrderTrackingSkeleton, { qrCode: "QR_01" }),
    );
    expect(trackingSkeletonHtml).toContain('role="status"');
    expect(trackingSkeletonHtml).toContain('aria-busy="true"');
    expect(trackingSkeletonHtml).toContain("motion-reduce:animate-none");
    expect(trackingSkeletonHtml).toContain("divide-y divide-[#E9ECEA]");
    expect(trackingSkeletonHtml).not.toContain("shadow-xs");
  });
});
