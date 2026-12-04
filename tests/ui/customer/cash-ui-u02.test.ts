import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrderDetail, TakeawayPaymentViewState } from '@/types/contracts';
import { TakeawayPaymentView } from '@/components/customer/payment/TakeawayPaymentView';
import { PaymentStatusPanel } from '@/components/customer/payment/PaymentStatusPanel';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import { TakeawayCashConfirmDialog } from '@/components/owner/orders/TakeawayCashConfirmDialog';
import { OwnerOrdersView } from '@/components/owner/orders/OwnerOrdersView';

describe('CASH UI U02: Acceptance & Regression Suite', () => {
  const mockPendingOrder: OrderDetail = {
    id: '93d51e00-0000-4000-8000-000000000001',
    version: 1,
    storeId: 'c0230000-0000-4000-8000-000000000001',
    type: 'takeaway',
    status: 'pending_payment',
    paymentStatus: 'pending',
    ticketNo: null,
    table: null,
    itemCount: 1,
    totalVnd: 29000,
    paymentMethod: 'payos',
    cashPaymentRequested: false,
    canRequestCash: true,
    canConfirmCash: true,
    lines: [
      {
        id: 'line-1',
        menuItemId: 'c0220000-0000-4000-8000-000000000011',
        name: 'Cà phê sữa',
        priceVnd: 29000,
        quantity: 1,
        lineTotalVnd: 29000,
        options: [],
        note: null,
      },
    ],
    createdAt: '2026-10-30T09:45:00Z',
    updatedAt: '2026-10-30T09:45:00Z',
  };

  const mockCashRequestedOrder: OrderDetail = {
    ...mockPendingOrder,
    cashPaymentRequested: true,
  };

  const mockCashPaidOrder: OrderDetail = {
    ...mockPendingOrder,
    status: 'accepted',
    paymentStatus: 'paid',
    ticketNo: 15,
    paymentMethod: 'cash',
    cashPaymentRequested: true,
    payment: {
      kind: 'takeaway',
      intentId: 'intent-1',
      status: 'paid',
      intentStatus: 'succeeded',
      amountVnd: 29000,
      currency: 'VND',
      expiresAt: '2026-10-30T10:00:00Z',
      reconciliationRequired: false,
      checkoutUrl: null,
      qrPayload: null,
    } as unknown as TakeawayPaymentViewState,
  };

  describe('1. Dashboard Owner: Loại bỏ hoàn toàn UI "Đặt hộ Mang đi · Tiền mặt"', () => {
    it('không hiển thị nút "Đặt hộ Mang đi · Tiền mặt" trên màn hình Đơn hàng', () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerOrdersView, {
          initialOrders: [mockPendingOrder],
        })
      );
      expect(html).not.toContain('Đặt hộ Mang đi · Tiền mặt');
      expect(html).not.toContain('Đặt hộ');
      expect(html).toContain('Đơn hàng');
      expect(html).toContain('Hàng đợi');
      expect(html).toContain('Thanh toán');
    });
  });

  describe('2. Bottom Drawer Takeaway: Lựa chọn thanh toán tiền mặt tại quầy', () => {
    it('hiển thị tùy chọn "Thanh toán tiền mặt tại quầy" đồng bộ cùng VietQR', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayPaymentView, {
          order: mockPendingOrder,
          qrCode: 'TAKEAWAY_QR',
        })
      );
      expect(html).toContain('Thanh toán VietQR');
      expect(html).toContain('Thanh toán tiền mặt tại quầy');
      expect(html).toContain('Chọn tiền mặt');
      expect(html).toContain('Tôi đã chuyển khoản');
    });

    it('ẩn tùy chọn "Thanh toán tiền mặt tại quầy" khi quán tắt enableCashTakeaway', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayPaymentView, {
          order: mockPendingOrder,
          qrCode: 'TAKEAWAY_QR',
          enableCashTakeaway: false,
        })
      );
      expect(html).toContain('Thanh toán VietQR');
      expect(html).not.toContain('Thanh toán tiền mặt tại quầy');
      expect(html).not.toContain('Chọn tiền mặt');
    });

    it('khi đơn đã yêu cầu tiền mặt, hiển thị rõ ràng thông điệp chờ chủ quán xác nhận và khóa không cho quay lại VietQR', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayPaymentView, {
          order: mockCashRequestedOrder,
          qrCode: 'TAKEAWAY_QR',
        })
      );
      expect(html).toContain('Thanh toán tiền mặt');
      expect(html).toContain('Vui lòng gửi tiền mặt cho nhân viên thu ngân');
      expect(html).toContain('Đang chờ thu ngân xác nhận tiền mặt');
      expect(html).toContain('Tôi đã trả tiền mặt');
      expect(html).toContain('29.000 đ');
      expect(html).not.toContain('Quay lại thanh toán bằng VietQR');
      expect(html).toContain('Đơn hàng này đã chuyển sang thanh toán tiền mặt tại quầy.');
      expect(html).not.toContain('Đang tạo mã VietQR...');
    });

    it('khi PayOS hủy giao dịch (cancelledByPayos=true), hiển thị thông báo hủy và không kẹt loading QR', () => {
      const cancelledByPayosOrder: OrderDetail = {
        ...mockPendingOrder,
        status: 'cancelled',
        paymentStatus: 'expired',
        payment: {
          kind: 'takeaway',
          intentId: 'intent-cancel-1',
          status: 'expired',
          statusLabel: 'Thanh toán hết hạn',
          intentStatus: 'expired',
          amountVnd: 29000,
          currency: 'VND',
          updatedAt: '2026-10-30T09:50:00Z',
          expiresAt: '2026-10-30T10:00:00Z',
          reconciliationRequired: false,
        },
      };
      const html = renderToStaticMarkup(
        React.createElement(TakeawayPaymentView, {
          order: cancelledByPayosOrder,
          qrCode: 'TAKEAWAY_QR',
          cancelledByPayos: true,
        })
      );
      expect(html).toContain('Giao dịch PayOS đã bị hủy');
      expect(html).toContain('Làm mới mã thanh toán');
      expect(html).not.toContain('Đang tạo mã VietQR...');
    });

    it('tuyệt đối KHÔNG có nút cho phép khách tự xác nhận "Đã nhận tiền mặt" (PAID guard)', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayPaymentView, {
          order: mockCashRequestedOrder,
          qrCode: 'TAKEAWAY_QR',
        })
      );
      // Nút khách chỉ là kiểm tra trạng thái
      expect(html).not.toContain('Đã nhận tiền mặt');
      expect(html).not.toContain('Xác nhận đã nhận tiền mặt');
    });

    it('PaymentStatusPanel hiển thị đúng nội dung trung gian khi isCashWaiting=true', () => {
      const html = renderToStaticMarkup(
        React.createElement(PaymentStatusPanel, {
          status: 'pending_payment',
          isCashWaiting: true,
        })
      );
      expect(html).toContain('Đang chờ thanh toán');
      expect(html).toContain('Chờ chủ quán xác nhận đã nhận tiền mặt');
      expect(html).toContain('Vui lòng thanh toán trực tiếp cho chủ quán. Đơn sẽ được xác nhận sau khi chủ quán nhận đủ tiền mặt.');
      expect(html).toContain('Tiền mặt');
      expect(html).not.toContain('Hệ thống đang đợi xác nhận từ ngân hàng');
    });

    it('khi đơn chuyển sang paid sau xác nhận của chủ quán, chuyển sang trạng thái thành công với ticket FIFO', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayPaymentView, {
          order: mockCashPaidOrder,
          qrCode: 'TAKEAWAY_QR',
        })
      );
      expect(html).toContain('Đã nhận thanh toán thành công!');
      expect(html).toContain('#015');
      expect(html).toContain('Xem tiến độ làm món');
    });
  });

  describe('3. Panel chi tiết đơn Chủ quán: Xác nhận đã nhận tiền mặt', () => {
    it('hiển thị nút "Xác nhận đã nhận tiền mặt" cho đơn Mang đi đang chờ thanh toán', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockCashRequestedOrder,
          onOpenCashConfirm: vi.fn(),
        })
      );
      expect(html).toContain('Xác nhận đã nhận tiền mặt');
      expect(html).toContain('Khách yêu cầu thanh toán tiền mặt');
      expect(html).toContain('Yêu cầu trả tiền mặt');
      expect(html).toContain('29.000 đ');
    });

    it('hiển thị phương thức Tiền mặt khi đơn đã được chủ quán xác nhận thanh toán', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockCashPaidOrder,
        })
      );
      expect(html).toContain('Đã thanh toán Tiền mặt');
      expect(html).not.toContain('Xác nhận đã nhận tiền mặt');
    });

    it('không hiển thị nút xác nhận tiền mặt cho đơn tại bàn hoặc đơn đã hoàn thành', () => {
      const dineInOrder: OrderDetail = {
        ...mockPendingOrder,
        type: 'dine_in',
        table: { id: 't-1', label: 'Bàn 01' },
      };
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: dineInOrder,
          onOpenCashConfirm: vi.fn(),
        })
      );
      expect(html).not.toContain('Xác nhận đã nhận tiền mặt');
    });
  });

  describe('4. Confirm Dialog: Ngăn bấm nhầm và nêu rõ tổng tiền', () => {
    it('dialog hiển thị đúng số tiền và mã đơn cần thu', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayCashConfirmDialog, {
          order: mockCashRequestedOrder,
          isOpen: true,
          onClose: vi.fn(),
          onConfirmCashPayment: vi.fn(),
        })
      );
      expect(html).toContain('Xác nhận đã thu đủ');
      expect(html).toContain('29.000 đ');
      expect(html).toContain('#93D51E');
      expect(html).toContain('Hủy');
      expect(html).toContain('Xác nhận đã nhận tiền mặt');
    });

    it('khi isOpen=false, dialog không render ra markup', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayCashConfirmDialog, {
          order: mockCashRequestedOrder,
          isOpen: false,
          onClose: vi.fn(),
          onConfirmCashPayment: vi.fn(),
        })
      );
      expect(html).toBe('');
    });
  });
});
