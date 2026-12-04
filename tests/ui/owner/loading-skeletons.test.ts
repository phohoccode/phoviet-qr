import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import { OrderQueueCard } from '@/components/owner/orders/OrderQueueCard';
import { StoreAdmissionControlCard } from '@/components/owner/settings/StoreAdmissionControlCard';
import { TakeawayQrCard } from '@/components/owner/settings/TakeawayQrCard';
import { VietQrPaymentSettingsCard } from '@/components/owner/settings/VietQrPaymentSettingsCard';
import { MenuGridSkeleton, OwnerMenuListSkeleton, SettingsTabSkeleton } from '@/components/owner/OwnerTabSkeletons';
import { TableManagementView } from '@/components/owner/tables/TableManagementView';
import type { OrderDetail, OrderSummary } from '@contracts';

const mockOrder: OrderDetail = {
  id: 'ord-12345678-0001',
  ticketNo: 28,
  type: 'dine_in',
  status: 'preparing',
  statusLabel: 'Đang làm',
  totalVnd: 75000,
  itemCount: 2,
  createdAt: '2026-10-25T10:00:00.000Z',
  acceptedAt: '2026-10-25T10:01:00.000Z',
  version: 1,
  table: {
    id: 'tbl-01',
    label: 'Bàn 01',
  },
  lines: [
    {
      id: 'line-01',
      menuItemId: 'mi-01',
      name: 'Phở Tái Nạm',
      priceVnd: 75000,
      quantity: 1,
      subtotalVnd: 75000,
    },
  ],
};

const mockSummary: OrderSummary = {
  id: 'ord-12345678-0002',
  ticketNo: 29,
  type: 'takeaway',
  status: 'accepted',
  statusLabel: 'Chờ nhận',
  totalVnd: 50000,
  itemCount: 1,
  createdAt: '2026-10-25T10:05:00.000Z',
  version: 1,
};

describe('Loading Skeletons — Chuyển đơn hàng & Tab Cài đặt khi Call API', () => {
  describe('1. Chuyển đơn hàng (Order Switching)', () => {
    it('OrderDetailPanel hiển thị OrderDetailSkeleton khi isLoadingDetail = true dù order đang là null', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: null,
          isLoadingDetail: true,
        })
      );

      expect(html).toContain('role="status"');
      expect(html).toContain('aria-label="Đang tải chi tiết đơn hàng..."');
      expect(html).toContain('animate-pulse');
      expect(html).not.toContain('Chưa chọn đơn hàng');
    });

    it('OrderDetailPanel hiển thị OrderDetailSkeleton khi isLoadingDetail = true kể cả khi đang giữ snapshot order cũ', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderDetailPanel, {
          order: mockOrder,
          isLoadingDetail: true,
        })
      );

      // Phải ưu tiên hiển thị skeleton thay vì nội dung của đơn cũ để tránh nhầm lẫn dữ liệu khi chuyển đơn
      expect(html).toContain('aria-label="Đang tải chi tiết đơn hàng..."');
      expect(html).toContain('animate-pulse');
      expect(html).not.toContain('Phở Tái Nạm');
      expect(html).not.toContain('#028');
    });

    it('OrderQueueCard hiển thị hiệu ứng pulse và spinner khi đang được chọn và tải chi tiết (isLoading = true)', () => {
      const html = renderToStaticMarkup(
        React.createElement(OrderQueueCard, {
          order: mockSummary,
          isSelected: true,
          isLoading: true,
          onSelect: () => {},
        })
      );

      expect(html).toContain('animate-pulse');
      expect(html).toContain('title="Đang tải dữ liệu..."');
      expect(html).toContain('animate-spin');
    });
  });

  describe('2. Khu vực Tab Cài đặt khi Call API (Settings Tab Skeletons)', () => {
    it('StoreAdmissionControlCard hiển thị StoreAdmissionSkeleton khi isLoading = true', () => {
      const html = renderToStaticMarkup(
        React.createElement(StoreAdmissionControlCard, {
          isLoading: true,
        })
      );

      expect(html).toContain('role="status"');
      expect(html).toContain('aria-label="Đang tải thiết lập tiếp nhận đơn hàng..."');
      expect(html).toContain('animate-pulse');
      // Không render các toggle buttons thực tế khi đang tải
      expect(html).not.toContain('aria-label="Tạm dừng nhận đơn tại bàn"');
    });

    it('renders the takeaway skeleton while the QR is missing', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayQrCard, {
          loadState: 'loading',
          qrCode: null,
          onReloadQr: async () => {},
          onQrUpdated: () => {},
        })
      );

      expect(html).toContain('aria-label="Đang kiểm tra mã QR mang đi..."');
      expect(html).toContain('animate-pulse');
    });

    it('renders an available takeaway QR during a refresh', () => {
      const html = renderToStaticMarkup(
        React.createElement(TakeawayQrCard, {
          loadState: 'loading',
          qrCode: {
            id: 'qr-takeaway-01',
            type: 'takeaway',
            active: true,
            publicCode: 'TAKEAWAY01',
            path: '/q/TAKEAWAY01',
            publicUrl: 'https://example.invalid/q/TAKEAWAY01',
            updatedAt: '2026-10-25T00:00:00Z',
            retiredAt: null,
            table: null,
          },
          onReloadQr: async () => {},
          onQrUpdated: () => {},
        })
      );

      expect(html).toContain('width="140"');
      expect(html).not.toContain('aria-label="Đang kiểm tra mã QR mang đi..."');
    });

    it('VietQrPaymentSettingsCard hiển thị VietQrPaymentSkeleton khi isLoading = true', () => {
      const html = renderToStaticMarkup(
        React.createElement(VietQrPaymentSettingsCard, {
          isLoading: true,
        })
      );

      expect(html).toContain('role="status"');
      expect(html).toContain('aria-label="Đang tải cấu hình cổng thanh toán VietQR..."');
      expect(html).toContain('animate-pulse');
    });

    it('SettingsTabSkeleton bao gồm đầy đủ khung xương cho tất cả các card thiết lập', () => {
      const html = renderToStaticMarkup(
        React.createElement(SettingsTabSkeleton)
      );

      expect(html).toContain('aria-label="Đang tải thiết lập cài đặt quán..."');
      expect(html).toContain('aria-label="Đang tải thiết lập tiếp nhận đơn hàng..."');
      expect(html).toContain('aria-label="Đang kiểm tra mã QR mang đi..."');
      expect(html).toContain('aria-label="Đang tải cấu hình cổng thanh toán VietQR..."');
    });

    it('TableManagementView hiển thị TablesGridSkeleton khi isLoading = true và chưa có dữ liệu bàn', () => {
      const html = renderToStaticMarkup(
        React.createElement(TableManagementView, {
          tables: [],
          qrCodes: [],
          isLoading: true,
        })
      );

      expect(html).toContain('role="status"');
      expect(html).toContain('aria-label="Đang tải sơ đồ bàn..."');
      expect(html).toContain('animate-pulse');
    });

    it('TableManagementView giữ nguyên danh sách bàn (không bật skeleton) khi đang làm mới dữ liệu đã có', () => {
      const html = renderToStaticMarkup(
        React.createElement(TableManagementView, {
          tables: [
            {
              id: 'tbl-01',
              label: 'Bàn 01',
              active: true,
              updatedAt: '2026-11-25T10:00:00Z',
              qr: null,
              session: null,
            },
          ],
          qrCodes: [],
          isLoading: true,
          isRefreshing: true,
        })
      );

      expect(html).toContain('Bàn 01');
      expect(html).toContain('Xem QR');
      expect(html).not.toContain('aria-label="Đang tải sơ đồ bàn..."');
    });

    it('MenuGridSkeleton khớp với layout mới (toolbar + sidebar 250px + bảng 5 cột & mobile list)', () => {
      const html = renderToStaticMarkup(React.createElement(MenuGridSkeleton));

      expect(html).toContain('aria-label="Đang tải danh mục món..."');
      expect(html).toContain('w-[250px]');
      expect(html).toContain('grid-cols-[minmax(220px,2fr)_1fr_1fr_1fr_120px]');
      expect(html).toContain('animate-pulse');
    });

    it('OwnerMenuListSkeleton hỗ trợ cả chế độ Bảng (table) và Lưới 3 cột (grid)', () => {
      const tableHtml = renderToStaticMarkup(
        React.createElement(OwnerMenuListSkeleton, { viewMode: 'table' })
      );
      expect(tableHtml).toContain('grid-cols-[minmax(220px,2fr)_1fr_1fr_1fr_120px]');

      const gridHtml = renderToStaticMarkup(
        React.createElement(OwnerMenuListSkeleton, { viewMode: 'grid' })
      );
      expect(gridHtml).toContain('xl:grid-cols-3');
    });

    it('Tab Đơn hàng và Tab Bàn kích hoạt skeleton loading khi người dùng bấm Làm mới thủ công', () => {
      const ordersQuerySrc = readFileSync(
        path.join(process.cwd(), 'src/components/owner/orders/use-owner-orders-query.ts'),
        'utf8'
      );
      expect(ordersQuerySrc).toContain('isManualRefreshing');
      expect(ordersQuerySrc).toContain('setIsManualRefreshing(true)');

      const ordersViewSrc = readFileSync(
        path.join(process.cwd(), 'src/components/owner/orders/OwnerOrdersView.tsx'),
        'utf8'
      );
      expect(ordersViewSrc).toContain('isLoading || isManualRefreshing ?');
      expect(ordersViewSrc).toContain('<OrdersQueueSkeleton />');
      expect(ordersViewSrc).toContain('<OrderDetailSkeleton />');

      const tablesViewSrc = readFileSync(
        path.join(process.cwd(), 'src/components/owner/tables/TableManagementView.tsx'),
        'utf8'
      );
      expect(tablesViewSrc).toContain('handleManualRefresh');
      expect(tablesViewSrc).toContain('const showSkeleton = showInitialSkeleton || isManualRefreshing;');
      expect(tablesViewSrc).toContain('<TablesGridSkeleton />');
      expect(tablesViewSrc).toContain('owner:refresh-tables');

      const headerSrc = readFileSync(
        path.join(process.cwd(), 'src/components/owner/OwnerHeader.tsx'),
        'utf8'
      );
      expect(headerSrc).toContain('owner:refresh-tables');
    });
  });
});
