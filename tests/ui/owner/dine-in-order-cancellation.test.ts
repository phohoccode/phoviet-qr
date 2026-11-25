import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

import type { OrderDetail, TakeawayOrderDetail } from '../../../docs/contracts/types';
import {
  resolveOrderCancellationEligibility,
  formatCancellationErrorMessage,
  type OwnerOrderCancellationView,
} from '@/components/owner/orders/order-cancellation-types';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import { DineInCancelOrderDialog } from '@/components/owner/orders/DineInCancelOrderDialog';

describe('PHỞ VIỆT — C01 Dine-in Unpaid Order Cancellation UI Tests', () => {
  const storeId = 'store-test-c01';

  const mockDineInAcceptedOrder: OrderDetail = {
    id: 'c0100000-0000-4000-8000-000000000001',
    storeId,
    type: 'dine_in',
    tableSessionId: 'sess-01',
    table: { id: 'table-01', label: 'Bàn 01' },
    status: 'accepted',
    statusLabel: 'Chờ làm',
    fulfillmentStatus: 'awaiting_preparation',
    paymentStatus: 'unpaid',
    ticketNo: 101,
    serviceDate: '2026-10-31',
    acceptedAt: '2026-10-31T08:00:00Z',
    totalVnd: 75000,
    itemCount: 2,
    createdAt: '2026-10-31T08:00:00Z',
    updatedAt: '2026-10-31T08:00:00Z',
    version: 1,
    lines: [
      {
        id: 'line-01',
        menuItemId: 'item-01',
        name: 'Phở Bò Tái Nạm',
        baseUnitPriceVnd: 50000,
        options: [],
        unitPriceVnd: 50000,
        quantity: 1,
        lineTotalVnd: 50000,
        note: null,
      },
      {
        id: 'line-02',
        menuItemId: 'item-02',
        name: 'Trà Chanh Hà Nội',
        baseUnitPriceVnd: 25000,
        options: [],
        unitPriceVnd: 25000,
        quantity: 1,
        lineTotalVnd: 25000,
        note: null,
      },
    ],
    note: null,
    payment: {
      kind: 'table',
      tableSessionId: 'sess-01',
      status: 'unpaid',
      statusLabel: 'Chưa thanh toán',
      totalOrders: 1,
      subtotalVnd: 75000,
      discountVnd: 0,
      finalTotalVnd: 75000,
      settledAt: null,
      settledBy: null,
    },
  };

  const mockDineInPreparingOrder: OrderDetail = {
    ...mockDineInAcceptedOrder,
    id: 'c0100000-0000-4000-8000-000000000002',
    status: 'preparing',
    statusLabel: 'Đang làm',
    fulfillmentStatus: 'preparing',
    ticketNo: 102,
    version: 2,
  };

  const mockDineInReadyOrder: OrderDetail = {
    ...mockDineInAcceptedOrder,
    id: 'c0100000-0000-4000-8000-000000000003',
    status: 'ready',
    statusLabel: 'Sẵn sàng',
    fulfillmentStatus: 'ready',
    ticketNo: 103,
    version: 3,
  };

  const mockDineInPaidOrder: OrderDetail = {
    ...mockDineInAcceptedOrder,
    id: 'c0100000-0000-4000-8000-000000000004',
    paymentStatus: 'paid',
  };

  const mockDineInCompletedOrder: OrderDetail = {
    ...mockDineInAcceptedOrder,
    id: 'c0100000-0000-4000-8000-000000000005',
    status: 'completed',
    statusLabel: 'Đã giao',
    fulfillmentStatus: 'served',
  };

  const mockCancelledWithRecordOrder: OrderDetail & { cancellation: OwnerOrderCancellationView } = {
    ...mockDineInAcceptedOrder,
    id: 'c0100000-0000-4000-8000-000000000006',
    status: 'cancelled',
    statusLabel: 'Đã hủy',
    fulfillmentStatus: 'cancelled',
    version: 4,
    cancellation: {
      canCancel: false,
      blockedReason: 'ORDER_ALREADY_CANCELLED',
      warning: null,
      record: {
        eventId: 'evt-01',
        requestId: 'req-01',
        reasonCode: 'OUT_OF_STOCK',
        note: 'Hết phở nạm bò',
        cancelledBy: 'user-01',
        cancelledAt: '2026-10-31T09:15:00Z',
        previousStatus: 'preparing',
      },
    },
  };

  const mockTakeawayOrder: TakeawayOrderDetail = {
    id: 'c0100000-0000-4000-8000-000000000007',
    storeId,
    type: 'takeaway',
    tableSessionId: null,
    table: null,
    paymentReviewRequired: false,
    status: 'preparing',
    statusLabel: 'Đang làm',
    fulfillmentStatus: 'preparing',
    paymentStatus: 'paid',
    ticketNo: 201,
    serviceDate: '2026-10-31',
    acceptedAt: '2026-10-31T08:00:00Z',
    totalVnd: 55000,
    itemCount: 1,
    createdAt: '2026-10-31T08:00:00Z',
    updatedAt: '2026-10-31T08:00:00Z',
    version: 1,
    lines: [],
    note: null,
    payment: {
      kind: 'takeaway',
      intentId: 'intent-01',
      status: 'paid',
      statusLabel: 'Đã thanh toán',
      intentStatus: 'succeeded',
      amountVnd: 55000,
      currency: 'VND',
      reconciliationRequired: false,
      updatedAt: '2026-10-31T08:00:00Z',
      expiresAt: '2026-10-31T08:30:00Z',
    },
  };

  describe('1. resolveOrderCancellationEligibility — Phân quyền & Server Guard', () => {
    it('Cho phép hủy đơn Tại bàn chưa thanh toán ở trạng thái accepted', () => {
      const res = resolveOrderCancellationEligibility(mockDineInAcceptedOrder);
      expect(res.canCancel).toBe(true);
      expect(res.warning).toBeNull();
      expect(res.blockedReason).toBeNull();
    });

    it('Cho phép hủy đơn Tại bàn đang preparing kèm cảnh báo PREPARATION_STARTED', () => {
      const res = resolveOrderCancellationEligibility(mockDineInPreparingOrder);
      expect(res.canCancel).toBe(true);
      expect(res.warning).toBe('PREPARATION_STARTED');
      expect(res.blockedReason).toBeNull();
    });

    it('Cho phép hủy đơn Tại bàn ready kèm cảnh báo READY_TO_SERVE', () => {
      const res = resolveOrderCancellationEligibility(mockDineInReadyOrder);
      expect(res.canCancel).toBe(true);
      expect(res.warning).toBe('READY_TO_SERVE');
      expect(res.blockedReason).toBeNull();
    });

    it('Chặn hủy đơn Mang đi (TAKEAWAY_NOT_SUPPORTED)', () => {
      const res = resolveOrderCancellationEligibility(mockTakeawayOrder);
      expect(res.canCancel).toBe(false);
      expect(res.blockedReason).toBe('TAKEAWAY_NOT_SUPPORTED');
    });

    it('Chặn hủy đơn đã thanh toán (PAYMENT_REVIEW_REQUIRED)', () => {
      const res = resolveOrderCancellationEligibility(mockDineInPaidOrder);
      expect(res.canCancel).toBe(false);
      expect(res.blockedReason).toBe('PAYMENT_REVIEW_REQUIRED');
    });

    it('Chặn hủy đơn đã completed hoặc cancelled', () => {
      const resCompleted = resolveOrderCancellationEligibility(mockDineInCompletedOrder);
      expect(resCompleted.canCancel).toBe(false);
      expect(resCompleted.blockedReason).toBe('ORDER_NOT_CANCELLABLE');

      const resCancelled = resolveOrderCancellationEligibility(mockCancelledWithRecordOrder);
      expect(resCancelled.canCancel).toBe(false);
      expect(resCancelled.blockedReason).toBe('ORDER_ALREADY_CANCELLED');
    });

    it('Tôn trọng server guard canCancel: false nếu contract trả về', () => {
      const orderWithServerGuard = {
        ...mockDineInAcceptedOrder,
        cancellation: {
          canCancel: false,
          blockedReason: 'SESSION_CHECKOUT_PENDING' as const,
          warning: null,
          record: null,
        },
      };
      const res = resolveOrderCancellationEligibility(orderWithServerGuard);
      expect(res.canCancel).toBe(false);
      expect(res.blockedReason).toBe('SESSION_CHECKOUT_PENDING');
    });
  });

  describe('2. OrderDetailPanel — Nút Hủy đơn & Audit View', () => {
    it('Hiển thị nút "Hủy đơn" cho đơn Tại bàn accepted', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockDineInAcceptedOrder,
        })
      );
      expect(html).toContain('Hủy đơn');
      expect(html).toContain('data-testid="order-detail-cancel-button"');
    });

    it('Hiển thị cả nút 1 chạm "Đã lên món" và "Hủy đơn" cho đơn Tại bàn preparing', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockDineInPreparingOrder,
        })
      );
      expect(html).toContain('Đã lên món');
      expect(html).not.toContain('Chuyển sang Sẵn sàng');
      expect(html).toContain('Hủy đơn');
      expect(html).toContain('data-testid="order-detail-cancel-button"');
    });

    it('Hiển thị cả nút "Đã lên món" và "Hủy đơn" cho đơn Tại bàn ready', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockDineInReadyOrder,
        })
      );
      expect(html).toContain('Đã lên món');
      expect(html).toContain('Hủy đơn');
      expect(html).toContain('data-testid="order-detail-cancel-button"');
    });

    it('TUYỆT ĐỐI KHÔNG hiển thị nút "Hủy đơn" cho đơn Mang đi', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockTakeawayOrder,
        })
      );
      expect(html).not.toContain('data-testid="order-detail-cancel-button"');
    });

    it('TUYỆT ĐỐI KHÔNG hiển thị nút "Hủy đơn" cho đơn đã thanh toán', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockDineInPaidOrder,
        })
      );
      expect(html).not.toContain('data-testid="order-detail-cancel-button"');
    });

    it('Hiển thị thông tin lý do và audit log khi xem đơn đã hủy (cancelled)', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockCancelledWithRecordOrder,
        })
      );
      expect(html).toContain('Đơn hàng này đã bị hủy');
      expect(html).toContain('Hết nguyên liệu món');
      expect(html).toContain('Hết phở nạm bò');
      expect(html).not.toContain('data-testid="order-detail-cancel-button"');
    });
  });

  describe('3. DineInCancelOrderDialog — Hộp thoại xác nhận, cảnh báo & lý do', () => {
    it('Render đầy đủ thông tin đơn hàng, số tiền, và danh sách lý do hủy', () => {
      const html = renderToStaticMarkup(
        React.createElement(DineInCancelOrderDialog, {
          order: mockDineInAcceptedOrder,
          isOpen: true,
          onClose: () => {},
          onConfirmCancel: async () => {},
        })
      );
      expect(html).toContain('Hủy đơn hàng #101');
      expect(html).toContain('Bàn 01');
      expect(html).toContain('75.000 đ');
      expect(html).toContain('Khách yêu cầu hủy');
      expect(html).toContain('Nhân viên / Khách đặt nhầm');
      expect(html).toContain('Hết nguyên liệu món');
      expect(html).toContain('Không thể phục vụ');
      expect(html).toContain('Lý do khác');
      expect(html).toContain('Xác nhận hủy đơn');
      expect(html).toContain('Quay lại');
    });

    it('Hiển thị cảnh báo chế biến khi hủy đơn đang preparing', () => {
      const html = renderToStaticMarkup(
        React.createElement(DineInCancelOrderDialog, {
          order: mockDineInPreparingOrder,
          isOpen: true,
          onClose: () => {},
          onConfirmCancel: async () => {},
        })
      );
      expect(html).toContain('Cảnh báo: Đơn đang trong quá trình chế biến!');
      expect(html).toContain('Việc hủy đơn lúc này có thể gây hao hụt nguyên liệu');
      expect(html).toContain('data-testid="cancel-order-acknowledge-checkbox"');
      expect(html).toContain('class="qr-checkbox mt-0.5"');
    });

    it('Hiển thị cảnh báo đặc biệt khi hủy đơn đã ready', () => {
      const html = renderToStaticMarkup(
        React.createElement(DineInCancelOrderDialog, {
          order: mockDineInReadyOrder,
          isOpen: true,
          onClose: () => {},
          onConfirmCancel: async () => {},
        })
      );
      expect(html).toContain('Cảnh báo: Món đã sẵn sàng phục vụ!');
      expect(html).toContain('thu hồi phần ăn trước khi xác nhận hủy');
      expect(html).toContain('data-testid="cancel-order-acknowledge-checkbox"');
      expect(html).toContain('class="qr-checkbox mt-0.5"');
    });

    it('Không hiển thị hộp thoại khi isOpen = false hoặc order = null', () => {
      const closedHtml = renderToStaticMarkup(
        React.createElement(DineInCancelOrderDialog, {
          order: mockDineInAcceptedOrder,
          isOpen: false,
          onClose: () => {},
          onConfirmCancel: async () => {},
        })
      );
      expect(closedHtml).toBe('');

      const nullOrderHtml = renderToStaticMarkup(
        React.createElement(DineInCancelOrderDialog, {
          order: null,
          isOpen: true,
          onClose: () => {},
          onConfirmCancel: async () => {},
        })
      );
      expect(nullOrderHtml).toBe('');
    });
  });

  describe('4. formatCancellationErrorMessage — Thân thiện hóa mã lỗi', () => {
    it('Chuyển đổi các mã lỗi API chính xác sang tiếng Việt', () => {
      expect(formatCancellationErrorMessage({ error: { code: 'ORDER_VERSION_CONFLICT' } } as unknown)).toContain('Đơn hàng đã được cập nhật bởi thao tác khác');
      expect(formatCancellationErrorMessage({ error: { code: 'ORDER_ALREADY_CANCELLED' } } as unknown)).toContain('Đơn hàng này đã bị hủy trước đó');
      expect(formatCancellationErrorMessage({ error: { code: 'SESSION_CHECKOUT_PENDING' } } as unknown)).toContain('Bàn đang thực hiện thanh toán');
      expect(formatCancellationErrorMessage({ error: { code: 'PAYMENT_REVIEW_REQUIRED' } } as unknown)).toContain('Đơn hàng có phát sinh thanh toán cần đối soát');
      expect(formatCancellationErrorMessage({ error: { code: 'RATE_LIMITED' } } as unknown)).toContain('Thao tác quá nhanh');
      expect(formatCancellationErrorMessage(new Error('Lỗi timeout kết nối'))).toContain('Lỗi timeout kết nối');
    });
  });
});

