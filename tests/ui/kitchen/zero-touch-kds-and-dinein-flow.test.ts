import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { KitchenSnapshot } from '@/features/kitchen/schemas';
import type { OrderDetail } from '@contracts';
import { KitchenDisplayView } from '@/components/kitchen/KitchenDisplayView';
import { KitchenTicketCard } from '@/components/kitchen/KitchenTicketCard';
import { OrderQueueCard } from '@/components/owner/orders/OrderQueueCard';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import { resolveOrderLineStation, parseKitchenStationParam } from '@/lib/orders/station';

describe('Zero-Touch KDS & Fast Dine-In Workflow Suite', () => {
  const storeId = '22222222-2222-4000-8000-222222222222';

  const kdsSnapshot: KitchenSnapshot = {
    storeId,
    orders: [
      {
        id: '10000000-0000-4000-8000-000000000001',
        ticketNo: 1,
        serviceDate: '2026-11-25',
        type: 'dine_in',
        tableLabel: 'Bàn 01',
        claimedAt: '2026-11-25T05:00:00.000Z',
        status: 'preparing',
        note: null,
        lines: [
          {
            id: '11000000-0000-4000-8000-000000000001',
            name: 'Phở tái',
            quantity: 3,
            variantName: null,
            toppings: ['Quẩy giòn'],
            note: 'Không hành, nước béo',
            station: 'food',
            categoryName: 'Đồ ăn',
          },
          {
            id: '11000000-0000-4000-8000-000000000002',
            name: 'Nước mía',
            quantity: 2,
            variantName: null,
            toppings: [],
            note: 'Ít đá',
            station: 'drink',
            categoryName: 'Đồ uống (Dì 2)',
          },
        ],
      },
      {
        id: '10000000-0000-4000-8000-000000000002',
        ticketNo: 2,
        serviceDate: '2026-11-25',
        type: 'dine_in',
        tableLabel: 'Bàn 05',
        claimedAt: '2026-11-25T05:02:00.000Z',
        status: 'preparing',
        note: null,
        lines: [
          {
            id: '11000000-0000-4000-8000-000000000003',
            name: 'Phở tái',
            quantity: 1,
            variantName: null,
            toppings: [],
            note: 'Ít bánh',
            station: 'food',
            categoryName: 'Đồ ăn',
          },
          {
            id: '11000000-0000-4000-8000-000000000004',
            name: 'Bún bò',
            quantity: 2,
            variantName: null,
            toppings: [],
            note: null,
            station: 'food',
            categoryName: 'Đồ ăn',
          },
        ],
      },
      {
        id: '10000000-0000-4000-8000-000000000003',
        ticketNo: 3,
        serviceDate: '2026-11-25',
        type: 'dine_in',
        tableLabel: 'Bàn 09',
        claimedAt: '2026-11-25T05:03:00.000Z',
        status: 'preparing',
        note: null,
        lines: [
          {
            id: '11000000-0000-4000-8000-000000000005',
            name: 'Nước mía',
            quantity: 1,
            variantName: null,
            toppings: [],
            note: null,
            station: 'drink',
            categoryName: 'Đồ uống (Dì 2)',
          },
        ],
      },
    ],
  };

  it('1. Phân loại chính xác món Bếp Phở ("food") và Quầy Nước Dì 2 ("drink")', () => {
    expect(resolveOrderLineStation({ name: 'Phở tái nạm', categoryName: 'Menu' })).toBe('food');
    expect(resolveOrderLineStation({ name: 'Bánh phở thêm', categoryName: 'Món thêm' })).toBe('food');
    expect(resolveOrderLineStation({ name: 'Chén nước béo', categoryName: 'Đồ ăn' })).toBe('food');
    expect(resolveOrderLineStation({ name: 'Nước mía', categoryName: 'Menu' })).toBe('drink');
    expect(resolveOrderLineStation({ name: 'Trà đá', categoryName: 'Đồ uống (Dì 2)' })).toBe('drink');
    expect(resolveOrderLineStation({ name: 'Cà phê sữa', categoryName: 'Cà phê' })).toBe('drink');

    expect(parseKitchenStationParam('food')).toBe('food');
    expect(parseKitchenStationParam('drink')).toBe('drink');
    expect(parseKitchenStationParam(null)).toBe('all');
  });

  it('2. Thanh "Tổng hợp món đang chờ" cộng dồn chính xác số lượng từng món trên tất cả các bàn', () => {
    const htmlAll = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideSnapshot: kdsSnapshot,
        overrideConnection: { mode: 'live', isStale: false },
        initialStation: 'all',
      }),
    );

    expect(htmlAll).toContain('data-testid="kds-summary-bar"');
    expect(htmlAll).toContain('Đang chờ:');
    // 3 + 1 = 4 Phở tái; 2 + 1 = 3 Nước mía; 2 Bún bò
    expect(htmlAll).toContain('>4<');
    expect(htmlAll).toContain('Phở tái');
    expect(htmlAll).toContain('>3<');
    expect(htmlAll).toContain('Nước mía');
    expect(htmlAll).toContain('>2<');
    expect(htmlAll).toContain('Bún bò');
  });

  it('3. Lọc trạm ?station=food và ?station=drink tách riêng Bếp Phở và Quầy Nước (Dì 2)', () => {
    const htmlFood = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideSnapshot: kdsSnapshot,
        overrideConnection: { mode: 'live', isStale: false },
        initialStation: 'food',
      }),
    );

    // Bếp Phở chỉ thấy Bàn 01 và Bàn 05 (ẩn Bàn 09 vì chỉ gọi Nước mía, ẩn Nước mía trong Bàn 01)
    expect(htmlFood).toContain('Bàn 01');
    expect(htmlFood).toContain('Bàn 05');
    expect(htmlFood).not.toContain('Bàn 09');
    expect(htmlFood).not.toContain('Nước mía');
    expect(htmlFood).toContain('Phở tái');

    const htmlDrink = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideSnapshot: kdsSnapshot,
        overrideConnection: { mode: 'live', isStale: false },
        initialStation: 'drink',
      }),
    );

    // Quầy Nước (Dì 2) chỉ thấy Bàn 01 (2 Nước mía) và Bàn 09 (1 Nước mía), ẩn Bàn 05 (chỉ có Phở & Bún bò)
    expect(htmlDrink).toContain('Bàn 01');
    expect(htmlDrink).toContain('Bàn 09');
    expect(htmlDrink).not.toContain('Bàn 05');
    expect(htmlDrink).toContain('Nước mía');
    expect(htmlDrink).not.toContain('Phở tái');
    expect(htmlDrink).not.toContain('Bún bò');
  });

  it('4. Thẻ KitchenTicketCard đổi màu cảnh báo thời gian chờ đúng 3 mốc: 0-5p xanh, 5-10p vàng cam, >10p đỏ', () => {
    const order = kdsSnapshot.orders[0];

    const html3m = renderToStaticMarkup(
      React.createElement(KitchenTicketCard, { order, simulatedElapsedSec: 3 * 60 }),
    );
    expect(html3m).toContain('3 phút');
    expect(html3m).toContain('bg-[#35977D]');

    const html7m = renderToStaticMarkup(
      React.createElement(KitchenTicketCard, { order, simulatedElapsedSec: 7 * 60 }),
    );
    expect(html7m).toContain('7 phút');
    expect(html7m).toContain('bg-amber-500');

    const html12m = renderToStaticMarkup(
      React.createElement(KitchenTicketCard, { order, simulatedElapsedSec: 12 * 60 }),
    );
    expect(html12m).toContain('12 phút');
    expect(html12m).toContain('bg-red-600');
  });

  it('5. OrderQueueCard & OrderDetailPanel hỗ trợ nút 1 chạm Đã lên món & Hủy đơn, chi tiết đơn tách nhóm Đồ ăn / Đồ uống (Dì 2)', () => {
    const inlineOrder: OrderDetail = {
      id: '20000000-0000-4000-8000-000000000001',
      storeId,
      type: 'dine_in',
      tableSessionId: '30000000-0000-4000-8000-000000000001',
      table: { id: '40000000-0000-4000-8000-000000000001', label: 'Bàn 03' },
      status: 'preparing',
      statusLabel: 'Đang làm',
      fulfillmentStatus: 'preparing',
      paymentStatus: 'unpaid',
      ticketNo: 8,
      serviceDate: '2026-11-25',
      acceptedAt: '2026-11-25T05:00:00.000Z',
      totalVnd: 85000,
      itemCount: 2,
      createdAt: '2026-11-25T05:00:00.000Z',
      updatedAt: '2026-11-25T05:00:00.000Z',
      version: 1,
      note: 'Cho thêm chén ớt tươi',
      lines: [
        {
          id: '50000000-0000-4000-8000-000000000001',
          menuItemId: '60000000-0000-4000-8000-000000000001',
          name: 'Phở tái gầu',
          baseUnitPriceVnd: 65000,
          variantId: null,
          variantName: 'Tô Đặc Biệt',
          options: [],
          unitPriceVnd: 65000,
          quantity: 1,
          lineTotalVnd: 65000,
          note: 'Không hành, ít bánh',
          station: 'food',
          served: false,
        },
        {
          id: '50000000-0000-4000-8000-000000000002',
          menuItemId: '60000000-0000-4000-8000-000000000002',
          name: 'Nước mía',
          baseUnitPriceVnd: 20000,
          variantId: null,
          variantName: null,
          options: [],
          unitPriceVnd: 20000,
          quantity: 1,
          lineTotalVnd: 20000,
          note: 'Ít đá',
          station: 'drink',
          served: false,
        },
      ],
    };

    const cardHtml = renderToStaticMarkup(
      React.createElement(OrderQueueCard, {
        order: inlineOrder,
        isSelected: false,
        onCompleteOrder: () => {},
        onCancelOrder: () => {},
      }),
    );

    // Thẻ hàng đợi giữ gọn nhẹ (số bàn, mã phiếu, tổng tiền), nút thao tác tập trung ở OrderDetailPanel
    expect(cardHtml).toContain('Bàn 03');
    expect(cardHtml).toContain('#008');
    expect(cardHtml).toContain('85.000');
    expect(cardHtml).not.toContain('Chuyển sang Sẵn sàng');

    const detailHtml = renderToStaticMarkup(
      React.createElement(OrderDetailPanel, {
        order: inlineOrder,
        onComplete: async () => {},
        onOpenCancel: async () => {},
      }),
    );

    // Panel chi tiết có nút 1 chạm "Đã lên món" & "Hủy đơn" và tách 2 nhóm "Đồ ăn" / "Đồ uống (Dì 2)" kèm ghi chú
    expect(detailHtml).toContain('Đã lên món');
    expect(detailHtml).toContain('Hủy đơn');
    expect(detailHtml).not.toContain('Chuyển sang Sẵn sàng');
    expect(detailHtml).toContain('Đồ ăn');
    expect(detailHtml).toContain('Đồ uống (Dì 2)');
    expect(detailHtml).toContain('Phở tái gầu');
    expect(detailHtml).toContain('Không hành, ít bánh');
    expect(detailHtml).toContain('Nước mía');
    expect(detailHtml).toContain('Ít đá');
    expect(detailHtml).toContain('Cho thêm chén ớt tươi');
  });

  it('6. Màn hình KDS trên Mobile khóa tràn ngang (100dvh + overflow-x-hidden) và tách đèn Trực tuyến khỏi thanh lọc khu vực', () => {
    const html = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideSnapshot: kdsSnapshot,
        overrideConnection: { mode: 'live', isStale: false },
      }),
    );

    // Khung KDS cố định 100dvh và khóa tràn ngang tuyệt đối trên mobile
    expect(html).toContain('h-[100dvh]');
    expect(html).toContain('max-w-[100vw]');
    expect(html).toContain('overflow-x-hidden');
    expect(html).toContain('overscroll-x-none');

    // Bộ lọc trạm trên mobile dàn đều full-width (flex w-full sm:w-auto), không ép chung dòng với đèn Trực tuyến
    expect(html).toContain('order-2 sm:order-4');
    expect(html).toContain('flex w-full sm:w-auto sm:inline-flex');
    expect(html).toContain('data-testid="kds-connection-live"');
  });
});
