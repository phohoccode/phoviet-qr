import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StickyCartPreview } from '@/components/customer/StickyCartPreview';
import { CartSheet } from '@/components/customer/cart/CartSheet';
import { CartLineItem } from '@/components/customer/cart/CartLineItem';
import { ItemDetailSheet } from '@/components/customer/ItemDetailSheet';
import {
  MenuPreviewSection,
  sortMenuItemsForDisplay,
} from '@/components/customer/MenuPreviewSection';
import { usePresentationCart } from '@/components/customer/cart/usePresentationCart';
import { createCartStore } from '@/features/cart/store';
import { menu, resolution, id, memoryStorage } from '../../unit/cart/fixtures';
import type { CustomerCartItem } from '@/components/customer/cart/types';
import type { MenuCategory, MenuItem } from '@contracts';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe('Dine-in QR Ordering UX Optimization', () => {
  const sampleItem: CustomerCartItem = {
    lineId: 'line-mi-thuong',
    menuItemId: 'item-mi',
    name: 'Mì (Nước phở)',
    variantId: 'var-thuong',
    variantName: 'Thường',
    basePriceVnd: 30000,
    quantity: 1,
    selectedOptions: [
      { id: 'opt-tai', name: 'Tái', priceDeltaVnd: 0 },
      { id: 'opt-nam', name: 'Nạm', priceDeltaVnd: 0 },
    ],
    note: null,
    imageUrl: null,
    available: true,
    priceChanged: false,
    proposedUnitPriceVnd: 30000,
  };

  it('1. CartSheet gộp bước xác nhận đặt món trực tiếp và hiển thị hướng dẫn thanh toán', () => {
    const html = renderToStaticMarkup(
      React.createElement(CartSheet, {
        isOpen: true,
        onClose: () => {},
        cartState: {
          items: [sampleItem],
          totalQuantity: 1,
          subtotalVnd: 30000,
          isStorageAvailable: true,
        },
        cartActions: {
          addLine: () => ({ ok: true, value: undefined }),
          updateQuantity: () => ({ ok: true, value: undefined }),
          setQuantity: () => ({ ok: true, value: undefined }),
          removeLine: () => ({ ok: true, value: undefined }),
          editLine: () => ({ ok: true, value: undefined }),
          clearCart: () => ({ ok: true, value: undefined }),
        },
        readiness: {
          status: 'ready_to_review',
          issues: [],
          canProceedToReview: true,
          canSubmitOrder: true,
          tableNeedsVerification: false,
          hasUnavailableItems: false,
          hasPriceChanges: false,
          hasInvalidOptions: false,
          noteReviewRequired: false,
          contextChanged: false,
          isEmpty: false,
          blockingReasons: [],
        },
        isTakeaway: false,
        tableLabel: 'Bàn 01',
        isTableVerified: true,
      }),
    );

    expect(html).toContain('Giỏ hàng');
    expect(html).toContain('Xác nhận đặt món ăn tại bàn');
    expect(html).toContain('Xác nhận đặt món');
    expect(html).toContain(
      'Bếp sẽ chuẩn bị món ngay sau khi xác nhận. Quý khách thanh toán tại bàn hoặc quầy thu ngân khi kết thúc bữa ăn.',
    );
    expect(html).not.toContain('Tiếp tục xem lại đơn');
    expect(html).not.toContain('Xem lại trước khi gọi món');
    expect(html).not.toContain(
      'Giá hiển thị là tạm tính. Giá chính xác và tình trạng còn món sẽ được kiểm tra khi gửi đơn.',
    );
  });

  it('2. CartLineItem xóa nút thùng rác góc trên phải và chỉ giữ lại nút giảm/xóa trong cụm - 1 +', () => {
    const html = renderToStaticMarkup(
      React.createElement(CartLineItem, {
        item: sampleItem,
        onUpdateQuantity: () => {},
      }),
    );

    expect(html).not.toContain('aria-label="Xóa món Mì (Nước phở) khỏi giỏ hàng"');
    expect(html).toContain('aria-label="Giảm số lượng Mì (Nước phở)"');
    expect(html).toContain('aria-label="Tăng số lượng Mì (Nước phở)"');
  });

  it('3. Nhãn giá dùng "Tổng cộng", bỏ "Tạm tính" và "(chưa gồm thuế/khuyến mãi)"', () => {
    const stickyHtml = renderToStaticMarkup(
      React.createElement(StickyCartPreview, {
        itemCount: 1,
        totalVnd: 30000,
      }),
    );
    expect(stickyHtml).toContain('Tổng cộng · 1 món');
    expect(stickyHtml).not.toContain('Tạm tính');

    const cartHtml = renderToStaticMarkup(
      React.createElement(CartSheet, {
        isOpen: true,
        onClose: () => {},
        cartState: {
          items: [sampleItem],
          totalQuantity: 1,
          subtotalVnd: 30000,
          isStorageAvailable: true,
        },
        cartActions: {
          addLine: () => ({ ok: true, value: undefined }),
          updateQuantity: () => ({ ok: true, value: undefined }),
          setQuantity: () => ({ ok: true, value: undefined }),
          removeLine: () => ({ ok: true, value: undefined }),
          editLine: () => ({ ok: true, value: undefined }),
          clearCart: () => ({ ok: true, value: undefined }),
        },
        readiness: {
          status: 'ready_to_review',
          issues: [],
          canProceedToReview: true,
          canSubmitOrder: true,
          tableNeedsVerification: false,
          hasUnavailableItems: false,
          hasPriceChanges: false,
          hasInvalidOptions: false,
          noteReviewRequired: false,
          contextChanged: false,
          isEmpty: false,
          blockingReasons: [],
        },
        isTakeaway: false,
        tableLabel: 'Bàn 01',
        isTableVerified: true,
      }),
    );
    expect(cartHtml).toContain('Tổng cộng:');
    expect(cartHtml).not.toContain('Tạm tính');
    expect(cartHtml).not.toContain('(chưa gồm thuế/khuyến mãi)');
  });

  it('3b. Chỉ hiển thị "Giá mới: ..." khi giá thực tế bị thay đổi so với lúc thêm vào giỏ', () => {
    const unchangedHtml = renderToStaticMarkup(
      React.createElement(CartLineItem, {
        item: {
          ...sampleItem,
          priceChanged: true,
          proposedUnitPriceVnd: 30000,
        },
        onUpdateQuantity: () => {},
      }),
    );
    expect(unchangedHtml).not.toContain('Giá mới:');

    const changedHtml = renderToStaticMarkup(
      React.createElement(CartLineItem, {
        item: {
          ...sampleItem,
          priceChanged: true,
          proposedUnitPriceVnd: 35000,
        },
        onUpdateQuantity: () => {},
      }),
    );
    expect(changedHtml).toContain('Giá mới: 35.000 đ');

    // Kiểm tra tích hợp hook usePresentationCart khi giá không đổi vs khi giá đổi
    const currentMenu = menu();
    const target = currentMenu.items[0];
    target.available = true;
    target.priceMode = 'single';
    target.priceVnd = 30000;
    target.variants = [];
    const store = createCartStore({
      qrCode: 'TEST_PRICE_DISPLAY',
      storage: memoryStorage(),
      loadMenu: async () => currentMenu,
      loadResolution: async () => resolution(),
    });
    store.applyResolution(resolution());
    store.reconcileWithMenu(currentMenu);
    store.addLine({ menuItemId: target.id, variantId: null, quantity: 1, optionIds: [], note: null });

    let captured: ReturnType<typeof usePresentationCart> | undefined;
    function Capture() {
      captured = usePresentationCart({ store: { ...store, getServerSnapshot: store.getState } });
      return null;
    }
    renderToStaticMarkup(React.createElement(Capture));
    expect(captured!.cartState.items[0].priceChanged).toBe(false);
    expect(captured!.cartState.items[0].proposedUnitPriceVnd).toBeNull();

    // Đổi giá menu lên 35.000 đ -> phải báo priceChanged = true và proposedUnitPriceVnd = 35000
    const updatedMenu = {
      ...currentMenu,
      menuRevision: id(888),
      items: currentMenu.items.map((it) => (it.id === target.id ? { ...it, priceVnd: 35000 } : it)),
    };
    store.reconcileWithMenu(updatedMenu);
    renderToStaticMarkup(React.createElement(Capture));
    expect(captured!.cartState.items[0].priceChanged).toBe(true);
    expect(captured!.cartState.items[0].proposedUnitPriceVnd).toBe(35000);
  });

  it('4a. Thực đơn ưu tiên món chính (Phở, Bún bò huế, Mì...) lên đầu và đẩy món gọi thêm (Bánh bún, Bánh phở) xuống cuối', () => {
    const categories: MenuCategory[] = [
      { id: 'cat-food', name: 'Đồ ăn', sortOrder: 1 },
      { id: 'cat-drink', name: 'Đồ uống ( Dì 2)', sortOrder: 2 },
    ];
    const items: MenuItem[] = [
      {
        id: 'i-banh-bun',
        categoryId: 'cat-food',
        name: 'Bánh bún',
        description: null,
        priceVnd: 5000,
        priceMode: 'single',
        variants: [],
        imageUrl: null,
        available: true,
        options: [],
        updatedAt: '2026-11-25T00:00:00Z',
      },
      {
        id: 'i-banh-pho',
        categoryId: 'cat-food',
        name: 'Bánh phở',
        description: null,
        priceVnd: 5000,
        priceMode: 'single',
        variants: [],
        imageUrl: null,
        available: true,
        options: [],
        updatedAt: '2026-11-25T00:00:00Z',
      },
      {
        id: 'i-bun-bo',
        categoryId: 'cat-food',
        name: 'Bún bò huế',
        description: null,
        priceVnd: 30000,
        priceMode: 'variants',
        variants: [],
        imageUrl: null,
        available: true,
        options: [],
        updatedAt: '2026-11-25T00:00:00Z',
      },
      {
        id: 'i-mi',
        categoryId: 'cat-food',
        name: 'Mì (Nước phở)',
        description: null,
        priceVnd: 30000,
        priceMode: 'variants',
        variants: [],
        imageUrl: null,
        available: true,
        options: [],
        updatedAt: '2026-11-25T00:00:00Z',
      },
      {
        id: 'i-pho',
        categoryId: 'cat-food',
        name: 'Phở',
        description: null,
        priceVnd: 30000,
        priceMode: 'variants',
        variants: [],
        imageUrl: null,
        available: true,
        options: [],
        updatedAt: '2026-11-25T00:00:00Z',
      },
    ];

    const sorted = sortMenuItemsForDisplay(items, categories);
    expect(sorted.map((x) => x.name)).toEqual([
      'Phở',
      'Bún bò huế',
      'Mì (Nước phở)',
      'Bánh bún',
      'Bánh phở',
    ]);

    const menuHtml = renderToStaticMarkup(
      React.createElement(MenuPreviewSection, {
        categories,
        items,
        isTableVerified: true,
      }),
    );
    expect(menuHtml).toContain('Món gọi thêm (2)');
    expect(menuHtml.indexOf('Phở')).toBeLessThan(menuHtml.indexOf('Bánh bún'));
    expect(menuHtml.indexOf('Bún bò huế')).toBeLessThan(menuHtml.indexOf('Bánh phở'));
  });

  it('4b. ItemDetailSheet sắp xếp Size theo giá tăng dần (Vừa 20k -> Thường 30k -> Đặc biệt 40k), mặc định chọn Thường, và dùng nhãn "Tổng cộng:"', () => {
    const noodleItem: MenuItem = {
      id: 'item-mi-nuoc-pho',
      categoryId: 'cat-food',
      name: 'Mì (Nước phở)',
      description: null,
      priceVnd: 30000,
      priceMode: 'variants',
      variants: [
        { id: 'v-thuong', name: 'Thường', priceVnd: 30000, isDefault: true, isActive: true, sortOrder: 1 },
        { id: 'v-vua', name: 'Vừa', priceVnd: 20000, isDefault: false, isActive: true, sortOrder: 2 },
        { id: 'v-dacbiet', name: 'Đặc biệt', priceVnd: 40000, isDefault: false, isActive: true, sortOrder: 3 },
      ],
      imageUrl: null,
      available: true,
      options: [],
      updatedAt: '2026-11-25T00:00:00Z',
    };

    const html = renderToStaticMarkup(
      React.createElement(ItemDetailSheet, {
        item: noodleItem,
        isOpen: true,
        onClose: () => {},
        canAddToCart: true,
      }),
    );

    const vuaIdx = html.indexOf('Vừa');
    const thuongIdx = html.indexOf('Thường');
    const dacBietIdx = html.indexOf('Đặc biệt');

    expect(vuaIdx).toBeGreaterThan(-1);
    expect(thuongIdx).toBeGreaterThan(-1);
    expect(dacBietIdx).toBeGreaterThan(-1);
    expect(vuaIdx).toBeLessThan(thuongIdx);
    expect(thuongIdx).toBeLessThan(dacBietIdx);

    // Mặc định vẫn chọn Thường (30.000 đ)
    expect(html).toContain('Thêm vào giỏ · 30.000 đ');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Tổng cộng:');
    expect(html).not.toContain('Tổng tạm tính');
    expect(html).not.toContain('Giá hiển thị là giá tạm tính');
  });
});
