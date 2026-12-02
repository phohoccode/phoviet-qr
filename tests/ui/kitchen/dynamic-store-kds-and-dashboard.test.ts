import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/lib/validations/orders', () => ({
  isPaymentReviewRequired: () => false,
}));

import { KitchenDisplayView } from '@/components/kitchen/KitchenDisplayView';
import { KitchenHeader } from '@/components/kitchen/KitchenHeader';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import { TableReceiptPrintView } from '@/components/owner/tables/TableReceiptPrintView';
import { PrintQrVoucher } from '@/components/owner/qr/PrintQrVoucher';
import { generateDailyRevenueCsv } from '@/components/owner/reports/csv-export';
import { CustomerOrderModeHeader } from '@/components/customer/CustomerOrderModeHeader';
import { ItemDetailSheet } from '@/components/customer/ItemDetailSheet';
import { StoreProfileSettingsCard } from '@/components/owner/settings/StoreProfileSettingsCard';
import { OwnerCategoryDialog } from '@/components/owner/menu/OwnerCategoryDialog';
import {
  parseKitchenStationParam,
  resolveOrderLineStation,
} from '@/lib/orders/station';
import { getStoreTypePreset } from '@/lib/stores/presets';
import type { KitchenSnapshot } from '@/features/kitchen/schemas';

describe('Phase 3: Multi-store dynamic Dashboard, Printing, KDS, and Customer QR UI', () => {
  it('supports arbitrary valid station keys in parseKitchenStationParam and store-aware resolution', () => {
    const cafeProfile = getStoreTypePreset('cafe_tea').defaultProfile;

    expect(parseKitchenStationParam('bar')).toBe('bar');
    expect(parseKitchenStationParam('pastry')).toBe('pastry');
    expect(parseKitchenStationParam('grill_zone')).toBe('grill_zone');
    expect(parseKitchenStationParam('INVALID KEY!')).toBe('all');

    expect(
      resolveOrderLineStation(
        { station: 'bar', categoryName: 'Trà sữa', name: 'Trà Sữa Trân Châu' },
        cafeProfile,
      ),
    ).toBe('bar');

    expect(
      resolveOrderLineStation(
        { categoryName: 'Bánh ngọt & Topping', name: 'Bánh Croissant' },
        cafeProfile,
      ),
    ).toBe('pastry');
  });

  it('groups OrderDetailPanel items using storeProfile stations or disables split for single-station stores', () => {
    const cafeProfile = getStoreTypePreset('cafe_tea').defaultProfile;
    const customProfile = getStoreTypePreset('custom').defaultProfile;

    const sampleOrder = {
      id: '11111111-1111-4000-8000-111111111111',
      ticketNo: 18,
      type: 'takeaway' as const,
      status: 'preparing' as const,
      paymentStatus: 'paid' as const,
      paymentMethod: 'cash' as const,
      tableId: null,
      tableLabel: null,
      note: null,
      subtotalVnd: 85000,
      totalVnd: 85000,
      itemCount: 2,
      receivedAt: '2026-12-02T10:00:00.000Z',
      lines: [
        {
          id: 'l-1',
          menuItemId: 'm-1',
          name: 'Trà Sữa Ô Long',
          categoryName: 'Trà sữa',
          station: 'bar',
          quantity: 1,
          unitPriceVnd: 45000,
          lineTotalVnd: 45000,
          served: false,
        },
        {
          id: 'l-2',
          menuItemId: 'm-2',
          name: 'Bánh Croissant Bơ',
          categoryName: 'Bánh ngọt',
          station: 'pastry',
          quantity: 1,
          unitPriceVnd: 40000,
          lineTotalVnd: 40000,
          served: false,
        },
      ],
    };

    const cafeHtml = renderToStaticMarkup(
      React.createElement(OrderDetailPanel, {
        order: sampleOrder as never,
        storeProfile: cafeProfile,
      }),
    );
    expect(cafeHtml).toContain('Quầy pha chế');
    expect(cafeHtml).toContain('Quầy bánh');
    expect(cafeHtml).not.toContain('Đồ uống (Dì 2)');

    const customHtml = renderToStaticMarkup(
      React.createElement(OrderDetailPanel, {
        order: sampleOrder as never,
        storeProfile: customProfile,
      }),
    );
    expect(customHtml).toContain('Bếp / Quầy chính');
    expect(customHtml).not.toContain('Quầy pha chế');
  });

  it('renders KitchenHeader and KitchenDisplayView dynamically per storeType snapshot', () => {
    const customHeaderHtml = renderToStaticMarkup(
      React.createElement(KitchenHeader, {
        orderCount: 2,
        connectionMode: 'live',
        storeName: 'Trà Sữa May',
      }),
    );
    expect(customHeaderHtml).toContain('BẾP TRÀ SỮA MAY');
    expect(customHeaderHtml).not.toContain('BẾP PHỞ VIỆT');

    const cafeSnapshot: KitchenSnapshot = {
      serverTime: '2026-12-02T10:05:00.000Z',
      store: {
        id: '22222222-2222-4000-8000-222222222222',
        name: 'Tiệm Trà Sữa May',
        storeType: 'cafe_tea',
        status: 'active',
        profileConfig: {},
      },
      orders: [
        {
          id: '33333333-3333-4000-8000-333333333333',
          ticketNo: 105,
          serviceDate: '2026-12-02',
          type: 'takeaway',
          tableLabel: null,
          claimedAt: '2026-12-02T10:04:00.000Z',
          status: 'preparing',
          note: null,
          lines: [
            {
              id: 'line-bar-1',
              name: 'Matcha Latte Đá',
              categoryName: 'Trà & Matcha',
              station: 'bar',
              quantity: 1,
              variantName: 'Size L',
              toppings: ['Trân châu trắng'],
              note: '70% đường',
            },
            {
              id: 'line-pastry-1',
              name: 'Bánh Flan Caramel',
              categoryName: 'Bánh ngọt',
              station: 'pastry',
              quantity: 2,
              variantName: null,
              toppings: [],
              note: null,
            },
          ],
        },
      ],
    };

    const cafeKdsAllHtml = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideSnapshot: cafeSnapshot,
        overrideConnection: { mode: 'live', isStale: false },
        initialStation: 'bar',
      }),
    );
    expect(cafeKdsAllHtml).toContain('Tiệm Trà Sữa May');
    expect(cafeKdsAllHtml).toContain('data-testid="kds-station-bar"');
    expect(cafeKdsAllHtml).toContain('Quầy pha chế');
    expect(cafeKdsAllHtml).toContain('data-testid="kds-station-pastry"');
    expect(cafeKdsAllHtml).toContain('Quầy bánh');
    // cafe_tea disables showSummaryBar -> batch summary aggregator hidden
    expect(cafeKdsAllHtml).not.toContain('data-testid="kds-summary-items"');
    // ticket_detail layout mode active + filtered to bar only
    expect(cafeKdsAllHtml).toContain('data-layout-mode="ticket_detail"');
    expect(cafeKdsAllHtml).toContain('Matcha Latte Đá');
    expect(cafeKdsAllHtml).not.toContain('Bánh Flan Caramel');

    // Single-station store hides station filter pills and shows summary bar
    const singleStationSnapshot: KitchenSnapshot = {
      ...cafeSnapshot,
      store: {
        id: '22222222-2222-4000-8000-222222222222',
        name: 'Quán Cơm Gà Hội An',
        storeType: 'custom',
        status: 'active',
        profileConfig: {},
      },
    };
    const singleStationHtml = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideSnapshot: singleStationSnapshot,
        overrideConnection: { mode: 'live', isStale: false },
      }),
    );
    expect(singleStationHtml).not.toContain('data-testid="kds-station-filter"');
    expect(singleStationHtml).toContain('data-testid="kds-summary-items"');
  });

  it('parameterizes receipt footer, QR voucher footer, CSV header, and customer QR branding', () => {
    const receiptHtml = renderToStaticMarkup(
      React.createElement(TableReceiptPrintView, {
        storeName: 'Tiệm Trà Chanh Phố',
        receiptFooter: 'Wifi: TraChanh2026 · Pass: 88888888',
        receipt: {
          kind: 'official',
          printedAtIso: '2026-12-02T10:10:00.000Z',
          tableLabel: 'Bàn 02',
          channelLabel: 'Tại bàn',
          paymentMethod: 'cash',
          lines: [
            {
              key: 'line-tra-chanh',
              name: 'Trà Chanh Giã Tay',
              quantity: 1,
              unitPriceVnd: 25000,
              lineTotalVnd: 25000,
            },
          ],
          subtotalVnd: 25000,
          totalVnd: 25000,
        },
      }),
    );
    expect(receiptHtml).toContain('Tiệm Trà Chanh Phố');
    expect(receiptHtml).toContain('Wifi: TraChanh2026');

    const voucherHtml = renderToStaticMarkup(
      React.createElement(PrintQrVoucher, {
        type: 'takeaway',
        storeName: 'Lẩu Nướng 3 Miền',
        title: 'MUA MANG ĐI',
        publicUrl: 'https://example.test/q/abc',
      }),
    );
    expect(voucherHtml).toContain('Lẩu Nướng 3 Miền');
    expect(voucherHtml).not.toContain('Phở Việt QR');

    const csv = generateDailyRevenueCsv(
      {
        businessDate: '2026-12-02',
        timezone: 'Asia/Ho_Chi_Minh',
        currency: 'VND',
        generatedAt: '2026-12-02T22:00:00.000Z',
        totals: {
          netCollected: 45000,
          grossItemSales: 45000,
          paidOrderCount: 1,
          quantitySold: 1,
        },
        categories: [],
        channels: [],
        paymentMethods: [],
      } as never,
      'Tất cả',
      'Cơm Tấm Sườn Bì',
    );
    expect(csv).toContain('BÁO CÁO DOANH THU CUỐI NGÀY — CƠM TẤM SƯỜN BÌ');

    const custHeaderHtml = renderToStaticMarkup(
      React.createElement(CustomerOrderModeHeader, {
        store: { id: 's1', name: 'Bún Chả Hà Nội', acceptingOrders: true } as never,
        mode: 'dine_in',
        logoUrl: 'https://cdn.example.test/buncha.png',
        tableLabel: 'Bàn 03',
      }),
    );
    expect(custHeaderHtml).toContain('Bún Chả Hà Nội');
    expect(custHeaderHtml).toContain('buncha.png');

    const detailHtml = renderToStaticMarkup(
      React.createElement(ItemDetailSheet, {
        item: {
          id: 'item-1',
          categoryId: 'cat-1',
          name: 'Trà Đào Cam Sả',
          priceMode: 'fixed',
          priceVnd: 39000,
          isAvailable: true,
        } as never,
        storeName: 'Tiệm Trà Sữa May',
        isOpen: true,
        onClose: () => {},
      }),
    );
    expect(detailHtml).toContain('Tiệm Trà Sữa May · Món ngon');
    expect(detailHtml).not.toContain('Phở Việt QR');

    const settingsHtml = renderToStaticMarkup(
      React.createElement(StoreProfileSettingsCard, {
        storeName: 'Lẩu Nướng Phố',
        storeType: 'hotpot_grill',
        storeProfile: getStoreTypePreset('hotpot_grill').defaultProfile,
      }),
    );
    expect(settingsHtml).toContain('Quán Lẩu / Nướng / Quán ăn');
    expect(settingsHtml).toContain('Bếp nóng &amp; Lẩu (kitchen)');
    expect(settingsHtml).toContain('Bếp nướng (grill)');
    expect(settingsHtml).toContain('Quầy bia &amp; nước (bar)');
    expect(settingsHtml).toContain('Lẩu Nướng Phố');
    expect(settingsHtml).toContain('owner-station-label-kitchen');
    expect(settingsHtml).toContain('Chia quầy KDS');
    expect(settingsHtml).toContain('role="switch"');

    const editCatHtml = renderToStaticMarkup(
      React.createElement(OwnerCategoryDialog, {
        isOpen: true,
        onClose: () => {},
        categoryToEdit: {
          id: 'cat-1',
          name: 'Trà Sữa Signature',
          sortOrder: 2,
          active: true,
          station: 'bar',
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
        stations: getStoreTypePreset('cafe_tea').defaultProfile.kitchen.stations,
        defaultStationKey: 'bar',
      }),
    );
    expect(editCatHtml).toContain('Chỉnh sửa danh mục');
    expect(editCatHtml).toContain('Lưu thay đổi');
    expect(editCatHtml).toContain('Trà Sữa Signature');
    expect(editCatHtml).toContain('Quầy pha chế (bar)');
    expect(editCatHtml).toContain('Quầy bánh (pastry)');

    const splitDisabledKdsHtml = renderToStaticMarkup(
      React.createElement(KitchenDisplayView, {
        overrideConnection: { mode: 'live', isStale: false, lastSyncedAt: '2026-12-02T10:05:00.000Z' },
        overrideSnapshot: {
          serverTime: '2026-12-02T10:05:00.000Z',
          store: {
            id: '22222222-2222-4000-8000-222222222222',
            name: 'Tiệm Trà Sữa May',
            storeType: 'cafe_tea',
            status: 'active',
            profileConfig: {
              features: { enableStationSplit: false },
            },
          },
          orders: [
            {
              id: '33333333-3333-4000-8000-333333333333',
              ticketNo: 105,
              serviceDate: '2026-12-02',
              type: 'takeaway',
              tableLabel: null,
              claimedAt: '2026-12-02T10:04:00.000Z',
              note: null,
              lines: [
                {
                  id: 'line-1',
                  name: 'Trà Sữa Khoai Môn',
                  categoryName: 'Trà sữa',
                  station: 'bar',
                  variantName: 'Size L',
                  quantity: 1,
                  options: [],
                  note: null,
                },
              ],
            },
          ],
        },
        initialStation: 'pastry',
      }),
    );
    expect(splitDisabledKdsHtml).toContain('Trà Sữa Khoai Môn');
    expect(splitDisabledKdsHtml).not.toContain('aria-label="Lọc khu vực chế biến"');
  });
});
