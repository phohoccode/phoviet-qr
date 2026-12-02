import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MenuItemPreviewCard } from '@/components/customer/MenuItemPreviewCard';
import { ItemDetailSheet } from '@/components/customer/ItemDetailSheet';
import { CartLineItem } from '@/components/customer/cart/CartLineItem';
import { CartSheet } from '@/components/customer/cart/CartSheet';
import type { CustomerCartItem } from '@/components/customer/cart/types';
import type { MenuItem } from '@contracts';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

describe('MENU VARIANTS I01 — Customer Menu, Detail, Cart & Order UI Tests', () => {
  const singleItem: MenuItem = {
    id: 'item-pho',
    categoryId: 'cat-01',
    name: 'Phở bò đặc biệt',
    description: 'Thịt bò tươi kèm nước dùng thơm ngon',
    priceVnd: 50000,
    priceMode: 'single',
    variants: [],
    imageUrl: null,
    available: true,
    options: [
      { id: 'opt-quay', name: 'Quẩy giòn', priceDeltaVnd: 5000, available: true },
    ],
    updatedAt: '2026-10-25T08:00:00Z',
  };

  const variantsItem: MenuItem = {
    id: 'item-cafe',
    categoryId: 'cat-02',
    name: 'Cà phê sữa',
    description: 'Cà phê rang mộc nguyên chất',
    priceVnd: 20000,
    priceMode: 'variants',
    variants: [
      { id: 'var-thuong', name: 'Thường', priceVnd: 20000, isDefault: true, isActive: true, sortOrder: 1 },
      { id: 'var-vua', name: 'Vừa', priceVnd: 25000, isDefault: false, isActive: true, sortOrder: 2 },
      { id: 'var-dacbiet', name: 'Đặc biệt', priceVnd: 30000, isDefault: false, isActive: true, sortOrder: 3 },
    ],
    imageUrl: null,
    available: true,
    options: [
      { id: 'opt-tranchau', name: 'Trân châu', priceDeltaVnd: 5000, available: true },
      { id: 'opt-itduong', name: 'Ít đường', priceDeltaVnd: 0, available: true },
    ],
    updatedAt: '2026-10-25T08:00:00Z',
  };

  const allInactiveVariantsItem: MenuItem = {
    ...variantsItem,
    id: 'item-cafe-inactive',
    variants: [
      { id: 'var-1', name: 'Thường', priceVnd: 20000, isDefault: true, isActive: false, sortOrder: 1 },
      { id: 'var-2', name: 'Vừa', priceVnd: 25000, isDefault: false, isActive: false, sortOrder: 2 },
    ],
  };

  describe('1. Customer MenuItemPreviewCard', () => {
    it('render món một giá với giá trực tiếp và nút Chọn', () => {
      const html = renderToStaticMarkup(
        React.createElement(MenuItemPreviewCard, {
          item: singleItem,
          canAddToCart: true,
        })
      );

      expect(html).toContain('Phở bò đặc biệt');
      expect(html).toContain('50.000 đ');
      expect(html).toContain('Chọn');
      expect(html).not.toContain('Chọn size');
    });

    it('render món nhiều size với "Từ 20.000 đ", badge "3 size" và nút CTA "Chọn size"', () => {
      const html = renderToStaticMarkup(
        React.createElement(MenuItemPreviewCard, {
          item: variantsItem,
          canAddToCart: true,
        })
      );

      expect(html).toContain('Cà phê sữa');
      expect(html).toContain('Từ 20.000 đ');
      expect(html).toContain('3 size');
      expect(html).toContain('Chọn size');
    });

    it('render thông báo hết size khi toàn bộ biến thể bị tắt', () => {
      const html = renderToStaticMarkup(
        React.createElement(MenuItemPreviewCard, {
          item: allInactiveVariantsItem,
          canAddToCart: true,
        })
      );

      expect(html).toContain('Chưa có size bán');
      expect(html).toContain('Hết');
    });
  });

  describe('2. Customer ItemDetailSheet', () => {
    it('render bộ chọn size (RadioGroup) bắt buộc khi món có nhiều size', () => {
      const html = renderToStaticMarkup(
        React.createElement(ItemDetailSheet, {
          item: variantsItem,
          isOpen: true,
          onClose: () => {},
          canAddToCart: true,
        })
      );

      expect(html).toContain('Chọn size');
      expect(html).toContain('Bắt buộc chọn 1 size');
      expect(html).toContain('Thường');
      expect(html).toContain('20.000 đ');
      expect(html).toContain('Vừa');
      expect(html).toContain('25.000 đ');
      expect(html).toContain('Đặc biệt');
      expect(html).toContain('30.000 đ');
      expect(html).toContain('Tùy chọn thêm');
      expect(html).toContain('Trân châu');
      expect(html).toContain('+5.000 đ');
    });

    it('KHÔNG render bộ chọn size khi món chỉ có một giá cố định', () => {
      const html = renderToStaticMarkup(
        React.createElement(ItemDetailSheet, {
          item: singleItem,
          isOpen: true,
          onClose: () => {},
          canAddToCart: true,
        })
      );

      expect(html).toContain('Phở bò đặc biệt');
      expect(html).toContain('50.000 đ');
      expect(html).not.toContain('Chọn size');
      expect(html).not.toContain('Bắt buộc chọn 1 size');
    });
  });

  describe('3. Customer Cart Line & PreCheckout Review', () => {
    const cartItemRegular: CustomerCartItem = {
      lineId: 'line-cafe-thuong',
      menuItemId: 'item-cafe',
      name: 'Cà phê sữa',
      variantId: 'var-thuong',
      variantName: 'Thường',
      basePriceVnd: 20000,
      quantity: 1,
      selectedOptions: [],
      note: null,
      imageUrl: null,
      available: true,
    };

    const cartItemSpecial: CustomerCartItem = {
      lineId: 'line-cafe-dacbiet',
      menuItemId: 'item-cafe',
      name: 'Cà phê sữa',
      variantId: 'var-dacbiet',
      variantName: 'Đặc biệt',
      basePriceVnd: 30000,
      quantity: 2,
      selectedOptions: [
        { id: 'opt-tranchau', name: 'Trân châu', priceDeltaVnd: 5000 },
      ],
      note: 'Ít đá',
      imageUrl: null,
      available: true,
    };

    it('hiển thị nhãn size riêng biệt trên từng dòng giỏ hàng (CartLineItem)', () => {
      const htmlRegular = renderToStaticMarkup(
        React.createElement(CartLineItem, {
          item: cartItemRegular,
          onUpdateQuantity: () => {},
          onRemove: () => {},
        })
      );
      expect(htmlRegular).toContain('Cà phê sữa');
      expect(htmlRegular).toContain('Thường');
      expect(htmlRegular).toContain('20.000 đ');

      const htmlSpecial = renderToStaticMarkup(
        React.createElement(CartLineItem, {
          item: cartItemSpecial,
          onUpdateQuantity: () => {},
          onRemove: () => {},
        })
      );
      expect(htmlSpecial).toContain('Cà phê sữa');
      expect(htmlSpecial).toContain('Đặc biệt');
      // Đơn giá 1 phần: 30k size + 5k trân châu = 35.000 đ
      expect(htmlSpecial).toContain('35.000 đ');
      // Tổng dòng: 35.000 * 2 = 70.000 đ
      expect(htmlSpecial).toContain('70.000 đ');
      expect(htmlSpecial).toContain('Trân châu');
      expect(htmlSpecial).toContain('Ít đá');
    });

    it('hiển thị nhãn size và xác nhận đặt món trực tiếp trong Giỏ hàng (CartSheet)', () => {
      const html = renderToStaticMarkup(
        React.createElement(CartSheet, {
          isOpen: true,
          onClose: () => {},
          cartState: {
            items: [cartItemRegular, cartItemSpecial],
            totalQuantity: 3,
            subtotalVnd: 90000,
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
          isTakeaway: false,
          tableLabel: 'Bàn 01',
          storeName: 'Phở Việt QR',
          isTableVerified: true,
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
        })
      );

      expect(html).toContain('Cà phê sữa');
      expect(html).toContain('Thường');
      expect(html).toContain('Đặc biệt');
      expect(html).toContain('90.000 đ');
      expect(html).toContain('Giỏ hàng');
      expect(html).toContain('Xác nhận đặt món ăn tại bàn');
      expect(html).toContain('Xác nhận đặt món');
      expect(html).not.toContain('Xem lại trước khi gọi món');
    });
  });
});
