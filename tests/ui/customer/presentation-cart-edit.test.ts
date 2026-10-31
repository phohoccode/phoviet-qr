import { expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createCartStore } from '@/features/cart/store';
import { usePresentationCart } from '@/components/customer/cart/usePresentationCart';
import { menu, resolution, id, memoryStorage } from '../../unit/cart/fixtures';

function fixture(variants = true) {
  const currentMenu = menu(), item = currentMenu.items[0];
  item.available = true;
  item.priceMode = variants ? 'variants' : 'single';
  item.priceVnd = 45000;
  item.variants = variants ? [{ id: id(900), name: 'Large', priceVnd: 45000, isActive: true, sortOrder: 1, isDefault: true }] : [];
  const selection = { menuItemId: item.id, variantId: variants ? id(900) : null, optionIds: [] as string[], quantity: 1, note: 'original' };
  const storage = memoryStorage();
  const store = createCartStore({ qrCode: 'CART_EDIT_TEST', storage, loadMenu: async () => currentMenu, loadResolution: async () => resolution() });
  expect(store.applyResolution(resolution()).ok).toBe(true);
  expect(store.reconcileWithMenu(currentMenu).ok).toBe(true);
  expect(store.addLine(selection).ok).toBe(true);
  let result: ReturnType<typeof usePresentationCart> | undefined;
  function Capture() {
    // SSR executes the real hook without browser/network effects. Expose this
    // fixture's current snapshot, as a mounted useSyncExternalStore would do.
    result = usePresentationCart({ store: { ...store, getServerSnapshot: store.getState } });
    return null;
  }
  const capture = () => {
    renderToStaticMarkup(React.createElement(Capture));
    return result!.cartActions;
  };
  return { store, currentMenu, item, selection, storage, capture, key: store.getState().lines[0].lineKey };
}

it.each(['stale', 'offline', 'unavailable', 'removed variant', 'invalid option'])(
  'failed edit keeps the original line and price snapshot intact: %s', (failure) => {
    const f = fixture();
    if (failure === 'stale') f.store.markStale();
    if (failure === 'offline') f.store.setOnline(false);
    if (failure === 'unavailable') f.item.available = false;
    if (failure === 'removed variant') f.item.variants = [];
    if (['unavailable', 'removed variant'].includes(failure)) f.store.reconcileWithMenu(f.currentMenu);
    const before = f.store.getState().lines;
    const result = f.capture().editLine(f.key, { optionIds: failure === 'invalid option' ? [id(999)] : [], note: 'changed' });
    expect(result).toMatchObject({ ok: false, issue: { code: {
      stale: 'MENU_REFRESH_NEEDED', offline: 'MENU_REFRESH_NEEDED', unavailable: 'ITEM_UNAVAILABLE',
      'removed variant': 'INVALID_INPUT', 'invalid option': 'INVALID_OPTION',
    }[failure] } });
    expect(f.store.getState().lines).toBe(before);
  },
);

it.each([true, false])('updates the real hook atomically with correct variant and total (variants=%s)', async (variants) => {
  const f = fixture(variants);
  await f.store.initialize();
  expect(f.store.addLine(f.selection).ok).toBe(true);
  const seen: number[] = [], unsubscribe = f.store.subscribe(() => seen.push(f.store.getState().lines.length));
  const result = f.capture().editLine(f.key, { optionIds: [], note: 'changed', quantity: 2 });
  unsubscribe();
  expect(result.ok).toBe(true);
  expect(seen).toEqual([1]);
  expect(f.store.getState().lines[0]).toMatchObject({ variantId: f.selection.variantId, note: 'changed', quantity: 2 });
  expect(f.store.getView().estimatedSubtotalVnd).toBe(90000);
  const persisted = JSON.parse([...f.storage.values.values()][0]);
  expect(persisted.lines).toHaveLength(1);
  expect(persisted.lines[0].quantity).toBe(2);
});

it('merges into an existing matching line without overwriting its quantity', () => {
  const f = fixture();
  expect(f.store.addLine({ ...f.selection, quantity: 2, note: 'target' }).ok).toBe(true);
  expect(f.capture().editLine(f.key, { optionIds: [], note: 'target', quantity: 3 }).ok).toBe(true);
  expect(f.store.getState().lines).toHaveLength(1);
  expect(f.store.getState().lines[0]).toMatchObject({ quantity: 5, note: 'target', variantId: id(900) });
  expect(f.store.getView().estimatedSubtotalVnd).toBe(225000);
});

it('keeps both lines when a merge would exceed the quantity limit', () => {
  const f = fixture();
  f.store.addLine({ ...f.selection, quantity: 98, note: 'target' });
  const before = f.store.getState().lines;
  expect(f.capture().editLine(f.key, { optionIds: [], note: 'target', quantity: 2 })).toMatchObject({ ok: false, issue: { code: 'QUANTITY_INVALID' } });
  expect(f.store.getState().lines).toBe(before);
});

it.each([null, '', '   '])('clears a note explicitly with %s', (note) => {
  const f = fixture();
  expect(f.capture().editLine(f.key, { optionIds: [], note }).ok).toBe(true);
  expect(f.store.getState().lines[0].note).toBeNull();
});

it('resolves omitted fields from the current store rather than an old render', () => {
  const f = fixture(), actions = f.capture();
  f.store.updateQuantity(f.key, 3);
  expect(actions.editLine(f.key, { optionIds: [] }).ok).toBe(true);
  expect(f.store.getState().lines[0]).toMatchObject({ note: 'original', quantity: 3, variantId: id(900) });
});

it('rejects edits to a removed line without recreating it', () => {
  const f = fixture(), actions = f.capture();
  f.store.removeLine(f.key);
  expect(actions.editLine(f.key, { optionIds: [], note: 'changed' })).toMatchObject({ ok: false, issue: { code: 'ITEM_NOT_FOUND' } });
  expect(f.store.getState().lines).toEqual([]);
});
