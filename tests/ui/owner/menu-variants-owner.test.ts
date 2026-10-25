import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OwnerMenuItemForm } from '@/components/owner/menu/OwnerMenuItemForm';
import {
  getMenuItemPriceDisplay,
  formatOrderLineVariantLabel,
  QUICK_PRESET_SIZES,
} from '@/types/contracts/menu-variants';
import type { OwnerMenuItem, MenuCategory } from '../../../docs/contracts/types';

describe('MENU VARIANTS I01 — Owner Menu & Variants UI Tests', () => {
  const mockCategories: (MenuCategory & { active: boolean })[] = [
    { id: 'cat-01', name: 'Món chính', sortOrder: 1, active: true },
    { id: 'cat-02', name: 'Đồ uống', sortOrder: 2, active: true },
  ];

  const singlePriceItem: OwnerMenuItem = {
    id: 'item-01',
    categoryId: 'cat-01',
    name: 'Phở bò tái lăn',
    description: 'Bò tươi xào lăn thơm phức',
    priceVnd: 55000,
    priceMode: 'single',
    variants: [],
    imageUrl: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43',
    available: true,
    active: true,
    options: [
      { id: 'opt-01', name: 'Thêm trứng chần', priceDeltaVnd: 5000, available: true },
    ],
    updatedAt: '2026-10-25T08:00:00Z',
  };

  const variantsPriceItem: OwnerMenuItem = {
    id: 'item-02',
    categoryId: 'cat-02',
    name: 'Cà phê sữa đá',
    description: 'Cà phê Robusta pha phin nguyên chất',
    priceVnd: 20000,
    priceMode: 'variants',
    variants: [
      { id: 'var-01', name: 'Thường', priceVnd: 20000, isDefault: true, isActive: true, sortOrder: 1 },
      { id: 'var-02', name: 'Vừa', priceVnd: 25000, isDefault: false, isActive: true, sortOrder: 2 },
      { id: 'var-03', name: 'Đặc biệt', priceVnd: 30000, isDefault: false, isActive: true, sortOrder: 3 },
    ],
    imageUrl: null,
    available: true,
    active: true,
    options: [],
    updatedAt: '2026-10-25T08:00:00Z',
  };

  const allInactiveVariantsItem: OwnerMenuItem = {
    ...variantsPriceItem,
    id: 'item-03',
    name: 'Trà đào cam sả',
    variants: [
      { id: 'var-04', name: 'Ly nhỏ', priceVnd: 25000, isDefault: true, isActive: false, sortOrder: 1 },
      { id: 'var-05', name: 'Ly lớn', priceVnd: 35000, isDefault: false, isActive: false, sortOrder: 2 },
    ],
  };

  describe('1. Owner Price Display Helper (getMenuItemPriceDisplay)', () => {
    it('hiển thị chính xác giá món cố định (single mode)', () => {
      const res = getMenuItemPriceDisplay(singlePriceItem);
      expect(res.isVariants).toBe(false);
      expect(res.hasActiveVariants).toBe(true);
      expect(res.displayPrice).toBe('55.000 đ');
      expect(res.minPriceVnd).toBe(55000);
    });

    it('hiển thị "Từ {minPrice} đ" và đếm số biến thể đang bán cho món nhiều size', () => {
      const res = getMenuItemPriceDisplay(variantsPriceItem);
      expect(res.isVariants).toBe(true);
      expect(res.hasActiveVariants).toBe(true);
      expect(res.countActiveVariants).toBe(3);
      expect(res.displayPrice).toBe('Từ 20.000 đ');
      expect(res.minPriceVnd).toBe(20000);
    });

    it('hiển thị "Chưa có size đang bán" khi toàn bộ biến thể bị tắt (inactive)', () => {
      const res = getMenuItemPriceDisplay(allInactiveVariantsItem);
      expect(res.isVariants).toBe(true);
      expect(res.hasActiveVariants).toBe(false);
      expect(res.countActiveVariants).toBe(0);
      expect(res.displayPrice).toBe('Chưa có size đang bán');
      expect(res.minPriceVnd).toBeNull();
    });

    it('không đặt giá giả cho PRESET 3 size chuẩn', () => {
      expect(QUICK_PRESET_SIZES).toHaveLength(3);
      expect(QUICK_PRESET_SIZES[0].name).toBe('Thường');
      expect(QUICK_PRESET_SIZES[1].name).toBe('Vừa');
      expect(QUICK_PRESET_SIZES[2].name).toBe('Đặc biệt');
      // Không tự đặt giá giả > 0
      expect(QUICK_PRESET_SIZES.every((s) => s.priceVnd === 0)).toBe(true);
      expect(QUICK_PRESET_SIZES[0].isDefault).toBe(true);
      expect(QUICK_PRESET_SIZES[1].isDefault).toBe(false);
    });
  });

  describe('2. OwnerMenuItemForm Rendering & Layout', () => {
    it('render khu vực "Cách tính giá" với 2 lựa chọn: Một giá cố định & Nhiều size', () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerMenuItemForm, {
          item: null,
          categories: mockCategories,
          isOpen: true,
          isSidePanel: true,
        })
      );

      expect(html).toContain('Cách tính giá');
      expect(html).toContain('Một giá cố định');
      expect(html).toContain('Nhiều size / biến thể');
      // Món mới mặc định chọn "Một giá cố định"
      expect(html).toContain('Giá bán (VND)');
    });

    it('mở form sửa món nhiều size hiển thị danh sách size, tên và giá từng size', () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerMenuItemForm, {
          item: variantsPriceItem,
          categories: mockCategories,
          isOpen: true,
          isSidePanel: true,
        })
      );

      expect(html).toContain('Mỗi size có giá bán riêng. Khách sẽ chọn một size khi gọi món.');
      expect(html).toContain('Thường');
      expect(html).toContain('20.000');
      expect(html).toContain('Vừa');
      expect(html).toContain('25.000');
      expect(html).toContain('Đặc biệt');
      expect(html).toContain('30.000');
      expect(html).toContain('Tạo nhanh 3 size');
      expect(html).toContain('Thêm size');
      // Không hiển thị ô nhập giá single khi đang ở mode variants
      expect(html).not.toContain('id="item-price"');
    });

    it('bảo toàn tính năng upload hình ảnh, trạng thái còn hàng và tùy chọn kèm theo', () => {
      const html = renderToStaticMarkup(
        React.createElement(OwnerMenuItemForm, {
          item: singlePriceItem,
          categories: mockCategories,
          isOpen: true,
          isSidePanel: true,
        })
      );

      // Upload ảnh Supabase Storage
      expect(html).toContain('Hình ảnh món ăn');
      // Tùy chọn kèm theo (Toppings)
      expect(html).toContain('Tùy chọn kèm theo');
      expect(html).toContain('Thêm trứng chần');
      // Công tắc còn hàng
      expect(html).toContain('Tình trạng món');
      expect(html).toContain('Hiển thị trong thực đơn');
    });
  });

  describe('3. Order Line Name Snapshot Helper (formatOrderLineVariantLabel)', () => {
    it('thêm tên size vào sau tên món nếu chưa có', () => {
      const label = formatOrderLineVariantLabel('Cà phê sữa', 'Thường');
      expect(label).toBe('Cà phê sữa — Thường');
    });

    it('không lặp lại tên size nếu tên món đã chứa sẵn tên size', () => {
      const label = formatOrderLineVariantLabel('Cà phê sữa — Thường', 'Thường');
      expect(label).toBe('Cà phê sữa — Thường');
    });

    it('trả về tên gốc nếu variantName rỗng hoặc null', () => {
      expect(formatOrderLineVariantLabel('Phở tái')).toBe('Phở tái');
      expect(formatOrderLineVariantLabel('Phở tái', null)).toBe('Phở tái');
      expect(formatOrderLineVariantLabel('Phở tái', '')).toBe('Phở tái');
    });
  });
});
