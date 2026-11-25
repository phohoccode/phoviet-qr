'use client';

/**
 * USE PRESENTATION CART HOOK — QR Ordering Minimal MVP
 * Mã công việc: P2-G03
 *
 * Tích hợp chính thức với Cart Domain Facade (src/features/cart/** do Codex bàn giao):
 * - Quản lý giỏ hàng chuẩn hoá theo QR store (createCartStore + useCart).
 * - Kết nối trực tiếp view.lines (CartLineView) thành danh sách CustomerCartItem cho UI.
 * - Hỗ trợ tràn số an toàn: subtotalVnd === null khi tổng tiền vượt số nguyên an toàn.
 * - Tôn trọng quyền riêng tư: Ghi chú chỉ lưu trong RAM, đánh dấu noteNeedsReview khi tải lại.
 * - Tuân thủ gate readiness từ getCheckoutReadiness: empty, menu_refresh_needed, verify_table_session, cart_invalid, ready_to_review.
 * - Disabled gửi đơn thật ở Phase 2 (chỉ preview nháp đơn qua prepareOrderDraft).
 */

import { useState, useMemo, useCallback } from 'react';
import type { MenuItem } from '../../../../docs/contracts/types';
import {
  createCartStore,
  useCart,
  type CartStore,
  type CartResult,
  type AddCartLineInput,
  type EditCartLineInput,
} from '@/features/cart';
import type {
  CustomerCartItem,
  CustomerCartState,
  CustomerCartActions,
  CartReadiness,
} from './types';

export interface UsePresentationCartProps {
  qrCode?: string;
  store?: CartStore;
  isTableVerified?: boolean;
  isTakeaway?: boolean;
  menuItems?: MenuItem[];
}

export function usePresentationCart({
  qrCode = 'DEFAULT_QR',
  store,
  menuItems = [],
}: UsePresentationCartProps = {}) {
  // Store ổn định per QR code nếu không được truyền từ container
  const [internalStore] = useState(() => store ?? createCartStore({ qrCode }));
  const activeStore = store ?? internalStore;

  // Sử dụng hook chính thức từ Codex cart facade
  const cart = useCart(activeStore);
  const displayMenuItems = cart.state.menu?.items ?? menuItems;

  const menuItemById = useMemo(
    () => new Map(displayMenuItems.map((m) => [m.id, m])),
    [displayMenuItems],
  );

  // 1. Chuyển đổi CartLineView[] thành CustomerCartItem[] cho giao diện
  const items: CustomerCartItem[] = useMemo(() => {
    return cart.view.lines.map((line) => {
      const menuItem = menuItemById.get(line.menuItemId);

      // Lấy danh sách options từ snapshot và menuItem
      const selectedOptions = line.snapshot.options.map((optSnapshot, idx) => {
        const optionDef = menuItem?.options?.find((o) => o.id === optSnapshot.id);
        const optionName =
          line.optionNames[idx] || optionDef?.name || optSnapshot.id;
        return {
          id: optSnapshot.id,
          name: optionName,
          priceDeltaVnd: optSnapshot.priceDeltaVnd,
        };
      });

      const isUnavailable = line.issues.some(
        (i) => i.code === 'ITEM_UNAVAILABLE' || i.code === 'ITEM_NOT_FOUND'
      );
      const snapshotUnitPriceVnd =
        line.snapshot.basePriceVnd +
        selectedOptions.reduce((sum, opt) => sum + (Number(opt.priceDeltaVnd) || 0), 0);
      const priceChanged =
        line.issues.some((i) => i.code === 'PRICE_CHANGED') &&
        line.proposedUnitPriceVnd !== null &&
        line.proposedUnitPriceVnd !== undefined &&
        line.proposedUnitPriceVnd !== snapshotUnitPriceVnd;
      const invalidOptionIds = line.issues
        .filter((i) => i.code === 'INVALID_OPTION')
        .map((i) => i.lineKey || '');

      return {
        lineId: line.lineKey,
        menuItemId: line.menuItemId,
        name: line.name || menuItem?.name || 'Món ăn',
        variantId: line.snapshot.variantId ?? null,
        variantName: line.snapshot.variantName ?? null,
        basePriceVnd: line.snapshot.basePriceVnd,
        quantity: line.quantity,
        selectedOptions,
        note: line.note,
        imageUrl: menuItem?.imageUrl || null,
        available: !isUnavailable,
        priceChanged,
        invalidOptionIds,
        noteNeedsReview: line.noteNeedsReview,
        proposedUnitPriceVnd: priceChanged ? line.proposedUnitPriceVnd : null,
        estimatedLineTotalVnd: line.estimatedLineTotalVnd,
        issues: line.issues,
      };
    });
  }, [cart.view.lines, menuItemById]);

  // 2. Trạng thái tổng quát của giỏ hàng
  const cartState: CustomerCartState = useMemo(() => {
    const isStorageAvailable = !cart.view.issues.some(
      (i) => i.code === 'STORAGE_UNAVAILABLE'
    );
    const isStale = cart.view.issues.some(
      (i) => i.code === 'MENU_REFRESH_NEEDED' || i.code === 'OFFLINE'
    );

    return {
      items,
      totalQuantity: cart.view.itemCount,
      subtotalVnd: cart.view.estimatedSubtotalVnd, // null nếu tràn số an toàn!
      isStorageAvailable,
      isStale,
      notices: cart.view.issues,
    };
  }, [items, cart.view]);

  // 3. Tính toán tính sẵn sàng (Readiness) theo gate từ domain của Codex
  const readiness: CartReadiness = useMemo(() => {
    const status = cart.checkoutReadiness.status;
    const issues = cart.checkoutReadiness.issues;

    const hasUnavailableItems = items.some((it) => !it.available);
    const hasPriceChanges = items.some((it) => !!it.priceChanged);
    const hasInvalidOptions = items.some(
      (it) => (it.invalidOptionIds?.length || 0) > 0
    );
    const noteReviewRequired = items.some((it) => !!it.noteNeedsReview);
    const contextChanged = cart.state.contextNeedsReview;

    // Chỉ có thể sang bước review khi:
    // - Giỏ không rỗng
    // - Tổng tiền không bị overflow (khác null)
    // - Không có món hết hàng
    const canProceedToReview =
      !cart.view.isEmpty &&
      cart.view.estimatedSubtotalVnd !== null &&
      !hasUnavailableItems;

    return {
      status,
      issues,
      canProceedToReview,
      canSubmitOrder: false, // Phase 2: Luôn disabled
      tableNeedsVerification: status === 'verify_table_session',
      hasUnavailableItems,
      hasPriceChanges,
      hasInvalidOptions,
      noteReviewRequired,
      contextChanged,
      isEmpty: cart.view.isEmpty,
      blockingReasons: issues.map((i) => i.message),
    };
  }, [cart.checkoutReadiness, cart.view, cart.state.contextNeedsReview, items]);

  // 4. Các hành động Cart Facade (neo trực tiếp vào activeStore để giữ reference ổn định 100%)
  const addLine = useCallback(
    (
      payload:
        | {
            menuItem: MenuItem;
            variantId?: string | null;
            variantName?: string | null;
            quantity: number;
            optionIds: string[];
            note?: string | null;
          }
        | AddCartLineInput
    ): CartResult => {
      const menuItemId =
        'menuItemId' in payload ? payload.menuItemId : payload.menuItem.id;
      const variantId =
        'variantId' in payload ? payload.variantId ?? null : null;
      const note = payload.note ? payload.note.trim() : null;

      return activeStore.addLine({
        menuItemId,
        variantId,
        quantity: payload.quantity,
        optionIds: payload.optionIds,
        note,
      });
    },
    [activeStore]
  );

  const updateQuantity = useCallback(
    (lineId: string, quantityOrDelta: number): CartResult => {
      const line = activeStore.getView().lines.find((l) => l.lineKey === lineId);
      if (!line) {
        return {
          ok: false,
          issue: {
            code: 'ITEM_NOT_FOUND',
            message: 'Món không tồn tại trong giỏ hàng.',
          },
        };
      }

      // Hỗ trợ cả số lượng tuyệt đối lẫn delta (+1 / -1)
      let targetQuantity: number;
      if (quantityOrDelta === 1) {
        targetQuantity = line.quantity + 1;
      } else if (quantityOrDelta === -1) {
        targetQuantity = line.quantity - 1;
      } else {
        targetQuantity = quantityOrDelta;
      }

      if (targetQuantity <= 0) {
        return activeStore.removeLine(lineId);
      }
      return activeStore.updateQuantity(lineId, targetQuantity);
    },
    [activeStore]
  );

  const setQuantity = useCallback(
    (lineId: string, quantity: number): CartResult => {
      if (quantity <= 0) {
        return activeStore.removeLine(lineId);
      }
      return activeStore.updateQuantity(lineId, quantity);
    },
    [activeStore]
  );

  const removeLine = useCallback(
    (lineId: string): CartResult => {
      return activeStore.removeLine(lineId);
    },
    [activeStore]
  );

  const clearCart = useCallback((): CartResult => {
    return activeStore.clear();
  }, [activeStore]);

  const editLine = useCallback(
    (lineId: string, updates: EditCartLineInput): CartResult => {
      return activeStore.editLine(lineId, updates);
    },
    [activeStore]
  );

  const cartActions: CustomerCartActions = useMemo(
    () => ({
      addLine,
      updateQuantity,
      setQuantity,
      removeLine,
      editLine,
      clearCart,
      refresh: activeStore.refresh,
      confirmReview: activeStore.confirmReview,
      confirmContextChange: activeStore.confirmContextChange,
      prepareOrderDraft: activeStore.prepareOrderDraft,
    }),
    [
      addLine,
      updateQuantity,
      setQuantity,
      removeLine,
      editLine,
      clearCart,
      activeStore,
    ]
  );

  return {
    cartStore: activeStore,
    cart,
    cartState,
    cartActions,
    readiness,
  };
}
