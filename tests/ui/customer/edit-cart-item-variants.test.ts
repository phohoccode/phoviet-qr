import { describe, it, expect } from 'vitest';
import { createCartStore } from '../../../src/features/cart/store';
import { publicMenuResponse } from '../../../src/lib/validations/menu';
import type { MenuV1View } from '../../../docs/contracts/types';

describe('Edit Cart Item — Variant & Option Preservation Audit', () => {
  const qrCode = 'TEST_QR_EDIT_VARIANT';

  const storeId = '11111111-1111-4111-8111-111111111111';
  const catId = '22222222-2222-4222-8222-222222222222';
  const phoId = '33333333-3333-4333-8333-333333333333';
  const varThuongId = '44444444-4444-4444-8444-444444444444';
  const varDacBietId = '55555555-5555-4555-8555-555555555555';
  const optQuayId = '66666666-6666-4666-8666-666666666666';
  const optTrungId = '77777777-7777-4777-8777-777777777777';
  const optThitId = '88888888-8888-4888-8888-888888888888';
  const traId = '99999999-9999-4999-8999-999999999999';

  const resolution = {
    type: 'takeaway' as const,
    mode: 'takeaway' as const,
    store: {
      id: storeId,
      name: 'Phở Việt',
      timezone: 'Asia/Ho_Chi_Minh',
      acceptingOrders: true,
    },
    table: null,
    requiresSessionCode: false,
    session: null,
  };

  const mockMenu: MenuV1View = {
    menuRevision: 'rev-01',
    serverTime: '2026-10-31T00:00:00Z',
    categories: [
      { id: catId, name: 'Phở & Bún', sortOrder: 1 },
    ],
    items: [
      {
        id: phoId,
        categoryId: catId,
        name: 'Phở bò',
        description: 'Phở truyền thống',
        priceMode: 'variants',
        priceVnd: 35000,
        imageUrl: null,
        available: true,
        updatedAt: '2026-10-31T00:00:00Z',
        variants: [
          { id: varThuongId, name: 'Thường', priceVnd: 35000, isActive: true, sortOrder: 1, isDefault: true },
          { id: varDacBietId, name: 'Đặc biệt', priceVnd: 45000, isActive: true, sortOrder: 2, isDefault: false },
        ],
        options: [
          { id: optQuayId, name: 'Quẩy giòn', priceDeltaVnd: 5000, available: true },
          { id: optTrungId, name: 'Trứng chần', priceDeltaVnd: 7000, available: true },
          { id: optThitId, name: 'Thịt thêm', priceDeltaVnd: 20000, available: true },
        ],
      },
      {
        id: traId,
        categoryId: catId,
        name: 'Trà đá',
        description: 'Trà đá giải khát',
        priceMode: 'single',
        priceVnd: 5000,
        imageUrl: null,
        available: true,
        updatedAt: '2026-10-31T00:00:00Z',
        options: [],
      },
    ],
  };

  it('1. Editing an item with variants preserves variantId and does not drop the item from cart', () => {
    const store = createCartStore({
      qrCode,
      storage: null,
      loadResolution: async () => resolution,
      loadMenu: async () => mockMenu,
    });
    const menuCheck = publicMenuResponse.safeParse(mockMenu);
    if (!menuCheck.success) {
      console.error('MENU CHECK ERROR:', menuCheck.error.issues);
    }
    expect(menuCheck.success).toBe(true);

    store.applyResolution(resolution);
    store.reconcileWithMenu(mockMenu);

    // 1. Khách thêm Phở Đặc Biệt (varDacBietId) + Quẩy (optQuayId) vào giỏ
    const addResult = store.addLine({
      menuItemId: phoId,
      variantId: varDacBietId,
      quantity: 1,
      optionIds: [optQuayId],
      note: 'Ít hành',
    });
    expect(addResult.ok).toBe(true);

    const initialLines = store.getState().lines;
    expect(initialLines).toHaveLength(1);
    const lineKey = initialLines[0].lineKey;
    expect(initialLines[0].variantId).toBe(varDacBietId);
    expect(initialLines[0].optionIds).toEqual([optQuayId]);
    expect(initialLines[0].note).toBe('Ít hành');

    // 2. Mô phỏng luồng editLine trong usePresentationCart:
    // Khách click Sửa: thêm Thịt thêm (optThitId), giữ nguyên Quẩy (optQuayId), đổi ghi chú thành "Nhiều hành"
    const existing = store.getState().lines.find((l) => l.lineKey === lineKey)!;
    expect(existing).toBeDefined();

    const existingVariantId = existing.variantId ?? existing.snapshot?.variantId ?? null;
    expect(existingVariantId).toBe(varDacBietId);

    // Xóa dòng cũ
    const removeRes = store.removeLine(lineKey);
    expect(removeRes.ok).toBe(true);

    // Thêm lại dòng mới có variantId được bảo toàn
    const newOptions = [optQuayId, optThitId].sort();
    const newNote = 'Nhiều hành';
    const newQuantity = 2;

    const addUpdated = store.addLine({
      menuItemId: existing.menuItemId,
      variantId: existingVariantId,
      optionIds: newOptions,
      note: newNote,
      quantity: newQuantity,
    });

    expect(addUpdated.ok).toBe(true);

    // Kiểm tra dòng món trong giỏ: Món VẪN CÒN trong giỏ với đầy đủ tùy chọn mới
    const finalLines = store.getState().lines;
    expect(finalLines).toHaveLength(1);
    expect(finalLines[0].menuItemId).toBe(phoId);
    expect(finalLines[0].variantId).toBe(varDacBietId);
    expect(finalLines[0].optionIds).toEqual(newOptions);
    expect(finalLines[0].note).toBe('Nhiều hành');
    expect(finalLines[0].quantity).toBe(2);

    // Kiểm tra tính toán thành tiền:
    // Phở Đặc biệt 45.000 + Quẩy 5.000 + Thịt 20.000 = 70.000 * 2 = 140.000 đ
    const view = store.getView();
    expect(view.lines[0].estimatedLineTotalVnd).toBe(140000);
    expect(view.itemCount).toBe(2);
  });

  it('2. Demonstrates the root cause: Omitting variantId causes addLine to fail on variant items', () => {
    const store = createCartStore({
      qrCode,
      storage: null,
      loadResolution: async () => resolution,
      loadMenu: async () => mockMenu,
    });
    const menuCheck = publicMenuResponse.safeParse(mockMenu);
    if (!menuCheck.success) {
      console.error('MENU CHECK ERROR:', menuCheck.error.issues);
    }
    expect(menuCheck.success).toBe(true);

    store.applyResolution(resolution);
    store.reconcileWithMenu(mockMenu);

    // Thử thêm món có priceMode="variants" mà không truyền variantId (lỗi cũ trước khi sửa)
    const brokenAdd = store.addLine({
      menuItemId: phoId,
      // variantId is omitted or undefined
      quantity: 1,
      optionIds: [],
      note: null,
    });

    // Domain của cart từ chối INVALID_INPUT vì món có variants bắt buộc phải có variantId
    expect(brokenAdd.ok).toBe(false);
    if (!brokenAdd.ok) {
      expect(brokenAdd.issue.code).toBe('INVALID_INPUT');
    }
  });

  it('3. Editing single-price items continues to function cleanly with variantId null', () => {
    const store = createCartStore({
      qrCode,
      storage: null,
      loadResolution: async () => resolution,
      loadMenu: async () => mockMenu,
    });
    const menuCheck = publicMenuResponse.safeParse(mockMenu);
    if (!menuCheck.success) {
      console.error('MENU CHECK ERROR:', menuCheck.error.issues);
    }
    expect(menuCheck.success).toBe(true);

    store.applyResolution(resolution);
    store.reconcileWithMenu(mockMenu);

    // Thêm trà đá (single price)
    const addTra = store.addLine({
      menuItemId: traId,
      variantId: null,
      quantity: 1,
      optionIds: [],
      note: null,
    });
    expect(addTra.ok).toBe(true);

    const lines = store.getState().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].variantId).toBeNull();
  });

  it('4. EditCartItemDialog renders variant badge and displays formatted pricing', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { EditCartItemDialog } = await import('../../../src/components/customer/cart/EditCartItemDialog');
    type CustomerCartItemType = import('../../../src/components/customer/cart/types').CustomerCartItem;

    const dummyItem = {
      lineId: 'line-pho-01',
      menuItemId: phoId,
      name: 'Phở bò',
      variantId: varDacBietId,
      variantName: 'Đặc biệt',
      basePriceVnd: 45000,
      quantity: 1,
      selectedOptions: [
        { id: optQuayId, name: 'Quẩy giòn', priceDeltaVnd: 5000 },
      ],
      note: 'Ít hành',
      imageUrl: null,
      available: true,
    };

    const html = renderToStaticMarkup(
      React.createElement(EditCartItemDialog, {
        item: dummyItem as unknown as CustomerCartItemType,
        menuItem: mockMenu.items[0],
        isOpen: true,
        onClose: () => {},
        onSave: () => ({ ok: true, value: undefined }),
      })
    );

    expect(html).toContain('Sửa tùy chọn món');
    expect(html).toContain('Phở bò');
    expect(html).toContain('Đặc biệt');
    expect(html).toContain('Quẩy giòn');
    // Base 45k + Quẩy 5k = 50k
    expect(html).toContain('50.000');
  });
});
