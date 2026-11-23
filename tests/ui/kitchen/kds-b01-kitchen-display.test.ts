import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { KitchenSnapshot } from '@/features/kitchen/schemas';
import { KitchenDisplayView } from '@/components/kitchen/KitchenDisplayView';
import { KitchenTicketCard } from '@/components/kitchen/KitchenTicketCard';
import { QueueHeader } from '@/components/owner/orders/QueueHeader';
import { ClaimNextButton } from '@/components/owner/orders/ClaimNextButton';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import type { OrderDetail } from '../../../docs/contracts/types';

describe('KDS B01: Passive Multi-Order Kitchen Display — UI & Integration Test Suite', () => {
  const storeId = '11111111-1111-4000-8000-111111111111';

  // Fixture: Đơn A (Tại bàn)
  const orderA: KitchenSnapshot['orders'][number] = {
    id: 'a0000000-0000-4000-8000-000000000001',
    ticketNo: 1,
    serviceDate: '2026-11-23',
    type: 'dine_in',
    tableLabel: 'Bàn 01',
    claimedAt: '2026-11-23T11:00:00.000Z',
    status: 'preparing',
    note: 'Khách ăn ít cay',
    lines: [
      {
        id: 'line-a1',
        name: 'Phở Bò Tái Lăn',
        quantity: 2,
        variantName: 'Tô Lớn',
        toppings: ['Trứng chần', 'Thịt tái thêm'],
        note: 'Không hành lá',
      },
      {
        id: 'line-a2',
        name: 'Trà đá',
        quantity: 2,
        variantName: null,
        toppings: [],
        note: null,
      },
    ],
  };

  // Fixture: Đơn B (Mang đi)
  const orderB: KitchenSnapshot['orders'][number] = {
    id: 'b0000000-0000-4000-8000-000000000002',
    ticketNo: 2,
    serviceDate: '2026-11-23',
    type: 'takeaway',
    tableLabel: null,
    claimedAt: '2026-11-23T11:05:00.000Z',
    status: 'preparing',
    note: 'Đóng gói mang về kỹ',
    lines: [
      {
        id: 'line-b1',
        name: 'Phở Gà Đùi',
        quantity: 1,
        variantName: 'Đặc Biệt',
        toppings: ['Quẩy giòn'],
        note: 'Nước dùng trong',
      },
    ],
  };

  // Fixture: Đơn C (Tại bàn)
  const orderC: KitchenSnapshot['orders'][number] = {
    id: 'c0000000-0000-4000-8000-000000000003',
    ticketNo: 3,
    serviceDate: '2026-11-23',
    type: 'dine_in',
    tableLabel: 'Bàn 08',
    claimedAt: '2026-11-23T11:10:00.000Z',
    status: 'preparing',
    note: null,
    lines: [
      {
        id: 'line-c1',
        name: 'Phở Tái Nạm',
        quantity: 3,
        variantName: null,
        toppings: [],
        note: null,
      },
    ],
  };

  // Fixture: Đơn D (Claim kế tiếp)
  const orderD: KitchenSnapshot['orders'][number] = {
    id: 'd0000000-0000-4000-8000-000000000004',
    ticketNo: 4,
    serviceDate: '2026-11-23',
    type: 'dine_in',
    tableLabel: 'Bàn 12',
    claimedAt: '2026-11-23T11:15:00.000Z',
    status: 'preparing',
    note: null,
    lines: [
      {
        id: 'line-d1',
        name: 'Phở Bò Sốt Vang',
        quantity: 1,
        variantName: 'Tô Vừa',
        toppings: [],
        note: 'Nhiều rau thơm',
      },
    ],
  };

  // Fixture đơn OrderDetail cho Admin Panel
  const mockOwnerOrderDetail: OrderDetail = {
    id: orderA.id,
    storeId,
    type: 'dine_in',
    tableSessionId: 'sess-01',
    table: { id: 't-1', label: 'Bàn 01' },
    status: 'preparing',
    statusLabel: 'Đang làm',
    fulfillmentStatus: 'in_preparation',
    paymentStatus: 'unpaid',
    ticketNo: 1,
    serviceDate: '2026-11-23',
    acceptedAt: '2026-11-23T10:55:00Z',
    totalVnd: 150000,
    itemCount: 4,
    createdAt: '2026-11-23T10:55:00Z',
    updatedAt: '2026-11-23T11:00:00Z',
    version: 2,
    lines: [
      {
        id: 'line-a1',
        menuItemId: 'item-1',
        name: 'Phở Bò Tái Lăn',
        variantName: 'Tô Lớn',
        priceVnd: 65000,
        quantity: 2,
        lineTotalVnd: 130000,
        options: [{ menuOptionId: 'opt-1', name: 'Trứng chần', priceDeltaVnd: 5000 }],
        note: 'Không hành lá',
      },
    ],
  };

  describe('1. Acceptance Scenario 1: Claim A, B, C — TV hiển thị đúng 3 ticket theo thứ tự nhận', () => {
    it('hiển thị đồng thời 3 ticket A, B, C theo đúng thứ tự FIFO (không tự đảo vị trí)', () => {
      const snapshot: KitchenSnapshot = {
        storeId,
        orders: [orderA, orderB, orderC],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      // Có đủ 3 ticket
      expect(html).toContain('data-testid="kds-ticket-a0000000-0000-4000-8000-000000000001"');
      expect(html).toContain('data-testid="kds-ticket-b0000000-0000-4000-8000-000000000002"');
      expect(html).toContain('data-testid="kds-ticket-c0000000-0000-4000-8000-000000000003"');

      // Số phiếu lớn hiển thị
      expect(html).toContain('#001');
      expect(html).toContain('#002');
      expect(html).toContain('#003');

      // Phân biệt Bàn 01, Mang đi, Bàn 08
      expect(html).toContain('Bàn 01');
      expect(html).toContain('MANG ĐI');
      expect(html).toContain('Bàn 08');

      // Số lượng đơn đang làm ở header
      expect(html).toContain('data-testid="kds-order-count-badge"');
      expect(html).toContain('Đang làm:');
      expect(html).toContain('3');

      // Vị trí xuất hiện trong HTML phải theo đúng thứ tự A -> B -> C
      const indexA = html.indexOf('kds-ticket-a0000000-0000-4000-8000-000000000001');
      const indexB = html.indexOf('kds-ticket-b0000000-0000-4000-8000-000000000002');
      const indexC = html.indexOf('kds-ticket-c0000000-0000-4000-8000-000000000003');
      expect(indexA).toBeLessThan(indexB);
      expect(indexB).toBeLessThan(indexC);
    });

    it('hiển thị đầy đủ số lượng lớn, tên món, size variant, danh sách toppings và ghi chú đặc biệt', () => {
      const html = renderToStaticMarkup(
        React.createElement(KitchenTicketCard, { order: orderA })
      );

      // Số lượng 2× nổi bật
      expect(html).toContain('2×');
      // Tên món
      expect(html).toContain('Phở Bò Tái Lăn');
      // Size variant
      expect(html).toContain('Tô Lớn');
      // Toppings
      expect(html).toContain('+ Trứng chần');
      expect(html).toContain('+ Thịt tái thêm');
      // Ghi chú dòng món
      expect(html).toContain('Không hành lá');
      // Ghi chú chung của đơn
      expect(html).toContain('Khách ăn ít cay');
    });
  });

  describe('2. Acceptance Scenario 2: Ready B — chỉ B biến mất, A và C giữ nguyên vị trí, Admin có thể claim D', () => {
    it('khi đơn B hoàn thành ready, danh sách preparing chỉ còn [A, C]', () => {
      // Sau khi Admin bấm Đã làm xong cho đơn B
      const snapshotAfterBReady: KitchenSnapshot = {
        storeId,
        orders: [orderA, orderC],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshotAfterBReady,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      // B biến mất
      expect(html).not.toContain('data-testid="kds-ticket-b0000000-0000-4000-8000-000000000002"');
      expect(html).not.toContain('#002');

      // A và C giữ nguyên
      expect(html).toContain('data-testid="kds-ticket-a0000000-0000-4000-8000-000000000001"');
      expect(html).toContain('data-testid="kds-ticket-c0000000-0000-4000-8000-000000000003"');
      expect(html).toContain('#001');
      expect(html).toContain('#003');

      // Đếm còn 2 đơn
      expect(html).toContain('2');
    });

    it('Admin tiếp tục claim D: D được bổ sung vào cuối danh sách preparing [A, C, D]', () => {
      const snapshotWithD: KitchenSnapshot = {
        storeId,
        orders: [orderA, orderC, orderD],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshotWithD,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('#001');
      expect(html).toContain('#003');
      expect(html).toContain('#004');
      expect(html).toContain('Phở Bò Sốt Vang');

      const indexA = html.indexOf('kds-ticket-a0000000-0000-4000-8000-000000000001');
      const indexC = html.indexOf('kds-ticket-c0000000-0000-4000-8000-000000000003');
      const indexD = html.indexOf('kds-ticket-d0000000-0000-4000-8000-000000000004');
      expect(indexA).toBeLessThan(indexC);
      expect(indexC).toBeLessThan(indexD);
    });
  });

  describe('3. Acceptance Scenario 3: Cancel C01 A — Bếp thấy A hủy và không tiếp tục hiển thị là đang làm', () => {
    it('khi đơn A bị hủy qua C01, ticket A biến mất khỏi màn hình bếp', () => {
      // Giả lập sau khi hủy A, snapshot chỉ còn [C, D]
      const snapshotAfterCancelA: KitchenSnapshot = {
        storeId,
        orders: [orderC, orderD],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshotAfterCancelA,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      // Đơn A không còn xuất hiện
      expect(html).not.toContain('data-testid="kds-ticket-a0000000-0000-4000-8000-000000000001"');
      expect(html).not.toContain('#001');

      // Đơn C và D vẫn hiển thị
      expect(html).toContain('data-testid="kds-ticket-c0000000-0000-4000-8000-000000000003"');
      expect(html).toContain('data-testid="kds-ticket-d0000000-0000-4000-8000-000000000004"');
    });
  });

  describe('4. Acceptance Scenario 4: Phục hồi mạng, snapshot stale & Deduplication', () => {
    it('khi mất mạng hoặc dữ liệu stale: hiển thị cảnh báo nổi bật nhưng GIỮ NGUYÊN snapshot gần nhất', () => {
      const snapshot: KitchenSnapshot = {
        storeId,
        orders: [orderA],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: {
            mode: 'offline',
            isStale: true,
            lastSyncedAt: '2026-11-23T11:20:00Z',
          },
        })
      );

      // Banner cảnh báo mất kết nối
      expect(html).toContain('data-testid="kds-offline-banner"');
      expect(html).toContain('Mất kết nối — dữ liệu có thể chưa cập nhật');

      // Huy hiệu offline
      expect(html).toContain('data-testid="kds-connection-offline"');

      // VẪN giữ ticket đang làm để bếp không bị mất thông tin
      expect(html).toContain('data-testid="kds-ticket-a0000000-0000-4000-8000-000000000001"');
      expect(html).toContain('Phở Bò Tái Lăn');
    });

    it('khi không có đơn nào đang chế biến: hiển thị thông điệp empty state thân thiện', () => {
      const emptySnapshot: KitchenSnapshot = {
        storeId,
        orders: [],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: emptySnapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      expect(html).toContain('data-testid="kds-empty-state"');
      expect(html).toContain('Chưa có đơn đang chế biến');
      expect(html).toContain('Đang chờ nhân viên điều phối nhận đơn');
    });

    it('khi thiết bị chưa xác thực (unauthorized): hiển thị màn hình đăng nhập thiết bị KDS kèm nút toggle ẩn/hiện mật khẩu', () => {
      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: null,
          overrideConnection: { mode: 'unauthorized', isStale: true },
        })
      );

      expect(html).toContain('data-testid="kds-device-login"');
      expect(html).toContain('Đăng nhập Màn hình Bếp');
      expect(html).toContain('Email thiết bị');
      expect(html).toContain('Mật khẩu thiết bị');
      expect(html).toContain('data-testid="kds-toggle-password-visibility"');
      expect(html).toContain('aria-label="Hiển thị mật khẩu"');
    });
  });

  describe('5. Acceptance Scenario 5: Passive TV Guarantee & Bảo mật thông tin khách hàng', () => {
    it('màn hình bếp thụ động: TUYỆT ĐỐI KHÔNG có nút hành động nghiệp vụ (claim/ready/complete/cancel)', () => {
      const snapshot: KitchenSnapshot = {
        storeId,
        orders: [orderA, orderB],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      // Không chứa bất kỳ nút thao tác nào cho ticket
      expect(html).not.toContain('Nhận đơn');
      expect(html).not.toContain('Đã làm xong');
      expect(html).not.toContain('Hoàn thành');
      expect(html).not.toContain('Hủy đơn');
      expect(html).not.toContain('data-testid="order-detail-ready-button"');
      expect(html).not.toContain('data-testid="order-detail-cancel-button"');
    });

    it('không lộ thông tin nhạy cảm của khách hàng (số điện thoại, tên khách, tổng tiền VND)', () => {
      const snapshot: KitchenSnapshot = {
        storeId,
        orders: [orderA, orderB],
      };

      const html = renderToStaticMarkup(
        React.createElement(KitchenDisplayView, {
          overrideSnapshot: snapshot,
          overrideConnection: { mode: 'live', isStale: false },
        })
      );

      // Không có trường giá tiền hay tổng thanh toán
      expect(html).not.toContain('150.000');
      expect(html).not.toContain('150,000');
      expect(html).not.toContain('Tổng tiền');
      expect(html).not.toContain('Thanh toán');
      expect(html).not.toContain('VietQR');
    });
  });

  describe('6. Acceptance Scenario 6: Admin Integration — Liên kết Mở màn hình bếp & FIFO Multi-Order', () => {
    it('QueueHeader của Admin có link mở màn hình bếp sang tab mới (/kitchen/display)', () => {
      const html = renderToStaticMarkup(
        React.createElement(QueueHeader, {
          counts: { accepted: 5, preparing: 2, ready: 1, paymentException: 0 },
          lastUpdated: new Date(),
          isLoading: false,
          onRefresh: () => {},
        })
      );

      expect(html).toContain('data-testid="open-kitchen-display-link"');
      expect(html).toContain('href="/kitchen/display"');
      expect(html).toContain('target="_blank"');
      expect(html).toContain('rel="noopener noreferrer"');
      expect(html).toContain('Màn hình bếp');
    });

    it('ClaimNextButton vẫn ENABLED khi có đơn accepted, không bị khóa dù đang có đơn khác preparing', () => {
      // Có 5 đơn accepted, đang có 2 đơn preparing
      const html = renderToStaticMarkup(
        React.createElement(ClaimNextButton, {
          hasAcceptedOrders: true,
          isClaiming: false,
          onClaimNext: async () => {},
        })
      );

      expect(html).toContain('Nhận đơn tiếp theo');
      expect(html).not.toContain('cursor-not-allowed');
      expect(html).not.toContain('disabled=""');
    });

    it('OrderDetailPanel có per-order loading cho nút "Đã làm xong" và chặn double submit', () => {
      // Khi order này đang trong quá trình chuyển trạng thái ready
      const htmlPending = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockOwnerOrderDetail,
          isActionPending: true,
          pendingActionType: 'ready',
          pendingActionOrderId: mockOwnerOrderDetail.id,
        })
      );

      expect(htmlPending).toContain('data-testid="order-detail-ready-button"');
      expect(htmlPending).toContain('disabled=""');
      expect(htmlPending).toContain('Đang cập nhật...');

      // Khi một order KHÁC đang pending: order hiện tại bị disabled để chống double submit nhưng không quay spinner của order khác
      const htmlOtherPending = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockOwnerOrderDetail,
          isActionPending: true,
          pendingActionType: 'ready',
          pendingActionOrderId: 'some-other-order-id',
        })
      );

      expect(htmlOtherPending).toContain('data-testid="order-detail-ready-button"');
      expect(htmlOtherPending).toContain('disabled=""');
      expect(htmlOtherPending).toContain('Đã làm xong (Chuyển sang Sẵn sàng)');
      expect(htmlOtherPending).not.toContain('Đang cập nhật...');
    });
  });
});
