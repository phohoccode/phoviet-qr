import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ChangeEvent } from 'react';
import type { OwnerMenuItem, TableBillView } from '@contracts';
import type { OwnerTable } from '@/types/contracts/table-qr';

// TEST ONLY deterministic hook host. Adapters are mocked only in this unit
// suite; real browser/DB acceptance is reported separately.
const host = vi.hoisted(() => ({
  index: 0,
  dirty: false,
  slots: [] as { value?: unknown; deps?: unknown[]; cleanup?: () => void }[],
  effects: [] as (() => void)[],
  trackingGet: vi.fn(),
  saveSummary: vi.fn(),
  unsubscribe: vi.fn(),
  paymentGet: vi.fn(),
  snapshot: vi.fn(),
}));
vi.mock('react', async original => {
  const actual = await original<typeof import('react')>();
  const slot = () => host.slots[host.index++] ?? (host.slots[host.index - 1] = {});
  const changed = (before?: unknown[], after?: unknown[]) => !before || !after ||
    before.length !== after.length || before.some((value, index) => !Object.is(value, after[index]));
  return {
    ...actual,
    useState: (initial: unknown) => {
      const state = slot();
      if (!('value' in state)) state.value = typeof initial === 'function' ? initial() : initial;
      return [state.value, (value: unknown) => {
        const next = typeof value === 'function' ? value(state.value) : value;
        if (!Object.is(next, state.value)) host.dirty = true;
        state.value = next;
      }];
    },
    useRef: (initial: unknown) => {
      const state = slot();
      state.value ??= { current: initial };
      return state.value;
    },
    useCallback: (callback: unknown, deps: unknown[]) => {
      const state = slot();
      if (changed(state.deps, deps)) { state.value = callback; state.deps = deps; }
      return state.value;
    },
    useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
      const state = slot();
      if (changed(state.deps, deps)) {
        state.deps = deps;
        host.effects.push(() => { state.cleanup?.(); state.cleanup = effect() || undefined; });
      }
    },
  };
});

vi.mock('@/features/orders/api-client', async original => ({
  ...await original<typeof import('@/features/orders/api-client')>(),
  getCustomerOrderTracking: host.trackingGet,
  getCustomerPayment: host.paymentGet,
}));
vi.mock('@/features/realtime/use-authorized-snapshot', () => ({ useAuthorizedSnapshot: host.snapshot }));
vi.mock('@/components/customer/order/active-order-storage', async original => ({
  ...await original<typeof import('@/components/customer/order/active-order-storage')>(),
  saveActiveOrderSummary: host.saveSummary,
  subscribeActiveOrder: () => host.unsubscribe,
}));

import { useOwnerMenuItemImage } from '@/components/owner/menu/use-owner-menu-item-image';
import { useOwnerMenuItemDraft } from '@/components/owner/menu/use-owner-menu-item-draft';
import { useTableCheckoutActions } from '@/components/owner/tables/use-table-checkout-actions';
import { MenuApiError } from '@/features/owner/api-client';
import { useActiveOrderSync } from '@/components/customer/order/use-active-order-sync';
import { useStoreAdmission } from '@/components/owner/settings/use-store-admission';
import { useTableOrderingMode } from '@/components/owner/settings/use-table-ordering-mode';
import { useTableQr } from '@/components/owner/tables/use-table-qr';
import { useQrOutput } from '@/components/owner/qr/use-qr-output';
import { useAnimatedDialogClose } from '@/components/owner/use-animated-dialog-close';
import { useTakeawayPayment } from '@/components/customer/payment/use-takeaway-payment';
import * as ownerApi from '@/features/owner/api-client';
import type { OrderDetail, OrderingSettingsView } from '@contracts';
import type { OwnerQrCode } from '@/types/contracts/table-qr';
import { usePaymentQrPresentation } from '@/components/customer/payment/use-payment-qr-presentation';
import { useOwnerSessionPin } from '@/components/owner/tables/use-owner-session-pin';
import { useOwnerDashboardData } from '@/components/owner/use-owner-dashboard-data';
import { selectOwnerBill } from '@/components/owner/tables/owner-bill-selector';
import { useOwnerTableBill } from '@/components/owner/tables/use-owner-table-bill';
import { useOwnerMenuData } from '@/components/owner/menu/use-owner-menu-data';
import { iosToast } from '@/components/ui/Toast';

function render<T>(hook: () => T): T {
  let result: T;
  let passes = 0;
  do {
    host.index = 0; host.dirty = false;
    result = hook();
    if (++passes > 20) throw new Error('Render loop');
  } while (host.dirty);
  host.effects.splice(0).forEach(effect => effect());
  return result;
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
const item = (id: string): OwnerMenuItem => ({
  id, categoryId: 'category', name: `Item ${id}`, description: null,
  priceVnd: 45000, priceMode: 'single', variants: [], imageUrl: null,
  available: true, active: true, options: [], updatedAt: '2026-10-28T03:00:00Z',
});
function fileEvent(file: File): ChangeEvent<HTMLInputElement> {
  return { target: { files: [file] } } as ChangeEvent<HTMLInputElement>;
}
beforeEach(() => {
  host.index = 0; host.slots = []; host.effects = []; host.dirty = false;
  host.trackingGet.mockReset(); host.saveSummary.mockReset(); host.unsubscribe.mockReset();
  host.paymentGet.mockReset(); host.snapshot.mockReset().mockReturnValue({ retry: vi.fn() });
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => {
  host.slots.forEach(slot => slot.cleanup?.());
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('ignores a completed upload after the owner switched the edited item', async () => {
  const pending = Promise.withResolvers<{ url: string }>();
  const upload = vi.fn(() => pending.promise);
  let selected = item('A');
  const Harness = () => useOwnerMenuItemImage(selected, upload);
  render(Harness).handleFileChange(fileEvent(new File(['image'], 'test.png', { type: 'image/png' })));
  expect(render(Harness).uploadStatus).toBe('uploading');
  selected = { ...item('B'), imageUrl: 'https://example.invalid/B.png' };
  expect(render(Harness).imageUrl).toBe(selected.imageUrl);
  pending.resolve({ url: 'https://example.invalid/A-late.png' });
  await flush();
  expect(render(Harness)).toMatchObject({ imageUrl: selected.imageUrl, uploadStatus: 'idle' });
});

it('removing an image invalidates its pending upload and revokes the preview', async () => {
  const pending = Promise.withResolvers<{ url: string }>();
  const selected = item('A');
  const upload = vi.fn(() => pending.promise);
  const Harness = () => useOwnerMenuItemImage(selected, upload);
  render(Harness).handleFileChange(fileEvent(new File(['image'], 'test.png', { type: 'image/png' })));
  render(Harness).handleRemoveImage();
  pending.resolve({ url: 'https://example.invalid/removed.png' });
  await flush();
  expect(render(Harness)).toMatchObject({ imageUrl: '', previewUrl: null, uploadStatus: 'idle' });
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
});

it('rejects unsupported image files before making an upload request', () => {
  const upload = vi.fn();
  const selected = item('A');
  const Harness = () => useOwnerMenuItemImage(selected, upload);
  render(Harness).handleFileChange(fileEvent(new File(['bad'], 'test.svg', { type: 'image/svg+xml' })));
  expect(render(Harness).uploadStatus).toBe('failed');
  expect(upload).not.toHaveBeenCalled();
});

it('preserves mode-switch confirmation and resets the draft when another item is selected', () => {
  let selected = item('A');
  const errors = {};
  const setErrors = vi.fn();
  const Harness = () => useOwnerMenuItemDraft(selected, 'category', errors, setErrors);
  render(Harness).handleSelectPriceMode('variants');
  render(Harness).handleSelectPriceMode('single');
  expect(render(Harness)).toMatchObject({ priceMode: 'variants', showModeSwitchConfirm: true });
  render(Harness).handleConfirmSwitchToSingle();
  expect(render(Harness).priceMode).toBe('single');
  selected = item('B');
  expect(render(Harness)).toMatchObject({ name: 'Item B', variants: [], showModeSwitchConfirm: false });
});

const table: OwnerTable = {
  id: 'table', label: 'Table 1', active: true, qr: null,
  updatedAt: '2026-10-28T03:00:00Z',
  session: {
    id: 'session', version: 2, status: 'checkout_pending', openedAt: '2026-10-28T03:00:00Z',
    closedAt: null, orderCount: 1, totalVnd: 45000, paymentStatus: 'unpaid',
  },
};
const bill: TableBillView = {
  table: { id: table.id, label: table.label }, session: table.session!, orders: [],
  totalVnd: 45000, billVersion: 'snapshot-2', outstandingOrders: 0,
  canAcceptMoreOrders: false, canSettle: true, settledAt: null, paymentMethod: null,
};

it('reuses the settlement intent after ambiguous failure and creates a new intent for changed payment payload', async () => {
  const confirm = vi.fn().mockRejectedValue(new Error('TEST offline'));
  const refresh = vi.fn();
  const setActionBill = vi.fn();
  const Harness = () => useTableCheckoutActions({ table, localBill: bill, setActionBill, onConfirmSettlement: confirm, onRefreshBill: refresh });
  render(Harness).setIsAcknowledged(true);
  await render(Harness).handleConfirmSettlement();
  const firstRequestId = confirm.mock.calls[0][4];
  await render(Harness).handleConfirmSettlement();
  expect(confirm.mock.calls[1][4]).toBe(firstRequestId);
  render(Harness).setSelectedMethod('bank_transfer');
  await render(Harness).handleConfirmSettlement();
  expect(confirm.mock.calls[2][4]).not.toBe(firstRequestId);
  expect(setActionBill).not.toHaveBeenCalled();
  expect(refresh).toHaveBeenCalledTimes(3);
});

it('refetches on a stale bill and never projects payment success after 409', async () => {
  const confirm = vi.fn().mockRejectedValue(new MenuApiError(409, { code: 'BILL_CHANGED', message: 'changed' }));
  const refresh = vi.fn();
  const setActionBill = vi.fn();
  const Harness = () => useTableCheckoutActions({ table, localBill: bill, setActionBill, onConfirmSettlement: confirm, onRefreshBill: refresh });
  render(Harness).setIsAcknowledged(true);
  await render(Harness).handleConfirmSettlement();
  expect(refresh).toHaveBeenCalledOnce();
  expect(setActionBill).not.toHaveBeenCalled();
  expect(render(Harness).actionError).toContain('Hóa đơn đã thay đổi');
});

it('settles and releases directly without modal on a normal bill, and supports hold-only option', async () => {
  const paidBill: TableBillView = {
    ...bill,
    session: { ...bill.session, version: 3, paymentStatus: 'paid' },
    settledAt: '2026-10-28T03:05:00Z',
    paymentMethod: 'cash',
    canSettle: false,
  };
  const closedBill: TableBillView = {
    ...paidBill,
    session: { ...paidBill.session, status: 'closed', version: 4, closedAt: '2026-10-28T03:05:01Z' },
  };
  const confirm = vi.fn().mockResolvedValue(paidBill);
  const close = vi.fn().mockResolvedValue(closedBill);
  const onClosed = vi.fn();
  const onNotify = vi.fn();
  const onAnimatedClose = vi.fn();
  const refresh = vi.fn();
  const setActionBill = vi.fn();

  const ReleaseHarness = () =>
    useTableCheckoutActions({
      table,
      localBill: bill,
      setActionBill,
      onConfirmSettlement: confirm,
      onCloseSession: close,
      onTableSessionClosed: onClosed,
      onRefreshBill: refresh,
      onNotify,
      handleAnimatedClose: onAnimatedClose,
    });

  expect(render(ReleaseHarness).requiresCautionModal).toBe(false);
  await render(ReleaseHarness).handleRequestConfirm('confirm_and_release');
  expect(render(ReleaseHarness).showConfirmSettlement).toBe(false);
  expect(confirm).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledWith('session', 3, expect.any(String));
  expect(onClosed).toHaveBeenCalledWith('table');
  expect(onAnimatedClose).toHaveBeenCalledOnce();
  expect(onNotify).toHaveBeenCalledWith('success', expect.stringContaining('giải phóng Table 1'));

  confirm.mockClear();
  close.mockClear();
  onClosed.mockClear();
  onNotify.mockClear();
  onAnimatedClose.mockClear();

  await render(ReleaseHarness).handleRequestConfirm('confirm_only');
  expect(confirm).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
  expect(onClosed).not.toHaveBeenCalled();
  expect(onAnimatedClose).not.toHaveBeenCalled();
  expect(onNotify).toHaveBeenCalledWith('success', expect.stringContaining('45.000'), expect.stringContaining('giữ cho khách'));
});

it('opens caution modal when bill has outstanding orders or high amount, and preserves paid state if close fails', async () => {
  const highBill: TableBillView = {
    ...bill,
    totalVnd: 650000,
    outstandingOrders: 1,
  };
  const paidHighBill: TableBillView = {
    ...highBill,
    session: { ...highBill.session, version: 3, paymentStatus: 'paid' },
    settledAt: '2026-10-28T03:05:00Z',
    paymentMethod: 'cash',
    canSettle: false,
  };
  const confirm = vi.fn().mockResolvedValue(paidHighBill);
  const close = vi.fn().mockRejectedValue(new Error('Network close failed'));
  const refresh = vi.fn();
  const setActionBill = vi.fn();
  const onAnimatedClose = vi.fn();

  const CautionHarness = () =>
    useTableCheckoutActions({
      table,
      localBill: highBill,
      setActionBill,
      onConfirmSettlement: confirm,
      onCloseSession: close,
      onRefreshBill: refresh,
      handleAnimatedClose: onAnimatedClose,
    });

  expect(render(CautionHarness).requiresCautionModal).toBe(true);
  await render(CautionHarness).handleRequestConfirm('confirm_and_release');
  expect(render(CautionHarness).showConfirmSettlement).toBe(true);
  expect(confirm).not.toHaveBeenCalled();

  render(CautionHarness).setIsAcknowledged(true);
  await render(CautionHarness).handleConfirmSettlement();
  expect(confirm).toHaveBeenCalledOnce();
  expect(setActionBill).toHaveBeenCalledWith(paidHighBill);
  expect(close).toHaveBeenCalledOnce();
  expect(onAnimatedClose).not.toHaveBeenCalled();
  expect(render(CautionHarness).actionError).toContain('Hoàn tất & Giải phóng bàn');
});

it('coalesces focus/visibility polling and aborts a pending read when the customer leaves', async () => {
  vi.useFakeTimers();
  const browser = Object.assign(new EventTarget(), {
    setInterval, clearInterval,
  });
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('window', browser);
  vi.stubGlobal('document', document);
  vi.stubGlobal('navigator', { onLine: true });
  const pending = Promise.withResolvers<unknown>();
  host.trackingGet.mockReturnValue(pending.promise);
  const setActiveOrder = vi.fn();
  const activeOrder = { id: 'order', ticketNo: 1, status: 'preparing', itemCount: 2, totalVnd: 45000 };
  const Harness = () => useActiveOrderSync({ qrCode: 'QR', activeOrder, resolution: null, setActiveOrder });
  render(Harness);
  await vi.advanceTimersByTimeAsync(6000);
  browser.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(host.trackingGet).toHaveBeenCalledTimes(1);
  const signal: AbortSignal = host.trackingGet.mock.calls[0][1];
  host.slots.forEach(slot => { slot.cleanup?.(); slot.cleanup = undefined; });
  expect(signal.aborted).toBe(true);
  expect(host.unsubscribe).toHaveBeenCalledOnce();
  pending.resolve({ id: 'order', status: 'ready' });
  await flush();
  expect(setActiveOrder).not.toHaveBeenCalled();
  expect(host.saveSummary).not.toHaveBeenCalled();
  browser.dispatchEvent(new Event('focus'));
  await vi.advanceTimersByTimeAsync(6000);
  expect(host.trackingGet).toHaveBeenCalledTimes(1);
});

const settings: OrderingSettingsView = {
  storeId: 'store', version: 7, acceptingOrders: true, acceptDineIn: true,
  acceptTakeaway: true, pausedAt: null, availability: [], tableEntryMode: 'PIN_REQUIRED',
  locationPolicy: null, policyAppliesTo: 'new_sessions',
};

it('reads ordering settings once when entering settings and again on a later visit', async () => {
  vi.useFakeTimers();
  const read = vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(settings);
  const Harness = () => {
    const dashboard = useOwnerDashboardData({});
    const admission = useStoreAdmission({
      ordering: dashboard.orderingSettings, onSettingsUpdated: dashboard.setOrderingSettings,
    });
    const mode = useTableOrderingMode({
      ordering: dashboard.orderingSettings, onModeUpdated: dashboard.setOrderingSettings,
    });
    return { dashboard, admission, mode };
  };
  render(Harness);
  expect(read).not.toHaveBeenCalled();
  render(Harness).dashboard.handleTabChange('settings');
  render(Harness);
  await vi.advanceTimersByTimeAsync(300);
  render(Harness);
  expect(render(Harness).dashboard.orderingSettings).toEqual(settings);
  expect(read).toHaveBeenCalledOnce();

  render(Harness).dashboard.handleTabChange('orders');
  render(Harness);
  render(Harness).dashboard.handleTabChange('settings');
  render(Harness);
  await vi.advanceTimersByTimeAsync(300);
  render(Harness);
  expect(read).toHaveBeenCalledTimes(2);
});

it('does not let cards repeat a failed dashboard ordering read', async () => {
  vi.useFakeTimers();
  const read = vi.spyOn(ownerApi, 'fetchOrderingSettings').mockRejectedValue(new TypeError('offline'));
  const Harness = () => {
    const dashboard = useOwnerDashboardData({ initialTab: 'settings' });
    useStoreAdmission({ ordering: dashboard.orderingSettings });
    useTableOrderingMode({ ordering: dashboard.orderingSettings });
    return dashboard;
  };
  render(Harness);
  await vi.advanceTimersByTimeAsync(300);
  expect(render(Harness)).toMatchObject({ orderingSettings: null, isSettingsLoading: false });
  expect(read).toHaveBeenCalledOnce();
});

it('shares an in-flight ordering read across effect cleanup and replay', async () => {
  vi.useFakeTimers();
  const pending = Promise.withResolvers<OrderingSettingsView>();
  const read = vi.spyOn(ownerApi, 'fetchOrderingSettings').mockReturnValue(pending.promise);
  const Harness = () => useOwnerDashboardData({ initialTab: 'settings' });
  render(Harness);
  // Re-run effects with the same state/refs, as Strict Mode does on mount.
  host.slots.forEach(slot => { if (slot.deps) slot.deps = undefined; });
  render(Harness);
  expect(read).toHaveBeenCalledOnce();
  pending.resolve(settings);
  await vi.advanceTimersByTimeAsync(300);
  expect(render(Harness).orderingSettings).toEqual(settings);
});

it('shares confirmed settings and CAS versions between admission and ordering mode', async () => {
  const read = vi.spyOn(ownerApi, 'fetchOrderingSettings');
  let shared = { ...settings, tableEntryMode: 'QR_QUICK' as const } as OrderingSettingsView;
  const patch = vi.spyOn(ownerApi, 'patchOrderingSettings')
    .mockResolvedValueOnce({ ...shared, version: 8, acceptDineIn: false })
    .mockResolvedValueOnce({ ...shared, version: 9, acceptDineIn: false, tableEntryMode: 'PIN_REQUIRED' })
    .mockResolvedValueOnce({ ...settings, version: 10, acceptDineIn: false, acceptingOrders: false });
  const publish = (updated: OrderingSettingsView) => { shared = updated; };
  const Harness = () => ({
    admission: useStoreAdmission({ ordering: shared, onSettingsUpdated: publish }),
    mode: useTableOrderingMode({ ordering: shared, onModeUpdated: publish }),
  });
  render(Harness);
  await render(Harness).admission.handleToggleChannel('dine_in', false);
  render(Harness);
  await flush();
  render(Harness);
  await render(Harness).mode.handleSelectMode('PIN_REQUIRED');
  expect(patch.mock.calls[1][0]).toMatchObject({ expectedVersion: 8, tableEntryMode: 'PIN_REQUIRED' });
  render(Harness);
  await flush();
  render(Harness);
  await render(Harness).admission.handleToggleMaster(false);
  expect(patch.mock.calls[2][0]).toMatchObject({ expectedVersion: 9, acceptingOrders: false });
  expect(shared.version).toBe(10);
  expect(read).not.toHaveBeenCalled();
});

it('shares a fresh snapshot after an ordering mode version conflict', async () => {
  const fresh = { ...settings, version: 8, tableEntryMode: 'QR_QUICK' as const, acceptTakeaway: false };
  const read = vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(fresh);
  vi.spyOn(ownerApi, 'patchOrderingSettings').mockRejectedValue(new MenuApiError(409, {
    code: 'INVALID_STATE_TRANSITION', message: 'stale',
  }));
  const publish = vi.fn();
  const Harness = () => useTableOrderingMode({ ordering: settings, onModeUpdated: publish });
  render(Harness);
  render(Harness).handleSelectMode('QR_QUICK');
  render(Harness).setRiskAcknowledged(true);
  await render(Harness).handleConfirmRiskModal({ preventDefault: vi.fn() } as never);
  expect(read).toHaveBeenCalledOnce();
  expect(publish).toHaveBeenCalledExactlyOnceWith(fresh);
  expect(render(Harness).currentMode).toBe('QR_QUICK');
});

it('replays the exact admission payload after an ambiguous channel update', async () => {
  vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(settings);
  const patch = vi.spyOn(ownerApi, 'patchOrderingSettings')
    .mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValue({ ...settings, version: 8, acceptTakeaway: false });
  const Harness = () => useStoreAdmission({});
  render(Harness);
  await flush();
  await render(Harness).handleToggleChannel('takeaway', false);
  expect(render(Harness)).toMatchObject({ rawTakeaway: true, statusFeedback: { canRetry: true } });
  await render(Harness).handleToggleChannel('takeaway', false, true);
  expect(patch.mock.calls[1][0]).toEqual(patch.mock.calls[0][0]);
  expect(render(Harness)).toMatchObject({ rawTakeaway: false, uncertainCommand: null });
});

it('refetches settings after a conflict without inventing an accepted channel update', async () => {
  const fetchSettings = vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(settings);
  vi.spyOn(ownerApi, 'patchOrderingSettings').mockRejectedValue(new MenuApiError(409, { code: 'INVALID_STATE_TRANSITION', message: 'stale' }));
  const Harness = () => useStoreAdmission({});
  render(Harness);
  await flush();
  await render(Harness).handleToggleChannel('dine_in', false);
  expect(fetchSettings).toHaveBeenCalledTimes(2);
  expect(render(Harness)).toMatchObject({ rawDineIn: true, uncertainCommand: null, statusFeedback: { type: 'error' } });
});

const qr: OwnerQrCode = {
  id: 'qr', type: 'table', active: true, publicCode: 'public', path: '/q/public',
  publicUrl: 'https://example.invalid/q/public', retiredAt: null,
  createdAt: '2026-10-28T03:00:00Z', updatedAt: '2026-10-28T03:00:00Z', table: null,
};

it('ignores a rotation response after the owner switches to another table', async () => {
  const pending = Promise.withResolvers<OwnerQrCode>();
  vi.spyOn(ownerApi, 'rotateOwnerQrCode').mockReturnValue(pending.promise);
  const onQrRotated = vi.fn();
  let selected: OwnerTable = { ...table, session: null, qr };
  const Harness = () => useTableQr({ table: selected, isOpen: true, onClose: vi.fn(), onQrRotated });
  const rotation = render(Harness).handleRotateQr();
  selected = { ...selected, id: 'another-table', qr: { ...qr, id: 'another-qr', publicUrl: 'https://example.invalid/q/other' } };
  render(Harness);
  pending.resolve({ ...qr, id: 'late-old-rotation' });
  await rotation;
  expect(render(Harness).currentQr?.id).toBe('another-qr');
  expect(render(Harness).isRotating).toBe(false);
  expect(onQrRotated).not.toHaveBeenCalled();
});

it('cancels QR printing and clipboard feedback when the dialog is unmounted', async () => {
  vi.useFakeTimers();
  const print = vi.fn();
  vi.stubGlobal('window', { print });
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  const Harness = () => useQrOutput(qr.publicUrl!, 'QR_table');
  await render(Harness).handleCopyLink();
  render(Harness).handlePrint();
  expect(render(Harness)).toMatchObject({ copiedLink: true, isPrinting: true });
  host.slots.forEach(slot => { slot.cleanup?.(); slot.cleanup = undefined; });
  await vi.advanceTimersByTimeAsync(2500);
  expect(print).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it('cancels the delayed dialog callback when its view is unmounted', async () => {
  vi.useFakeTimers();
  const onClose = vi.fn();
  const Harness = () => useAnimatedDialogClose(onClose);
  render(Harness).handleAnimatedClose();
  render(Harness).handleAnimatedClose();
  expect(vi.getTimerCount()).toBe(1);
  host.slots.forEach(slot => { slot.cleanup?.(); slot.cleanup = undefined; });
  await vi.advanceTimersByTimeAsync(200);
  expect(onClose).not.toHaveBeenCalled();
});

const paymentOrder: OrderDetail = {
  id: 'takeaway', ticketNo: 12, type: 'takeaway', status: 'pending_payment',
  version: 1, totalVnd: 45000, itemCount: 1, table: null, sessionId: null,
  createdAt: '2026-10-28T03:00:00Z', updatedAt: '2026-10-28T03:00:00Z', lines: [],
  payment: {
    kind: 'takeaway', intentId: 'intent', amountVnd: 45000, status: 'pending',
    expiresAt: '2030-10-28T03:00:00Z', checkoutUrl: 'https://example.invalid/pay',
    qrPayload: null, reconciliationRequired: false,
  },
};

it('uses the parent scheduler and keeps a status check from marking the order paid', async () => {
  const check = vi.fn().mockResolvedValue(undefined);
  const Harness = () => useTakeawayPayment({ order: paymentOrder, onCheckStatus: check });
  render(Harness);
  expect(host.snapshot.mock.lastCall?.[0].enabled).toBe(false);
  await render(Harness).handleCheckStatus();
  expect(check).toHaveBeenCalledOnce();
  expect(render(Harness).activeStatus).toBe('pending_payment');
});

it('aborts payment-instruction polling and ignores a late result after unmount', async () => {
  vi.useFakeTimers();
  const pending = Promise.withResolvers<unknown>();
  host.paymentGet.mockReturnValue(pending.promise);
  const pendingOrder = { ...paymentOrder, payment: { ...paymentOrder.payment!, checkoutUrl: null } };
  const Harness = () => useTakeawayPayment({ order: pendingOrder });
  render(Harness);
  const signal: AbortSignal = host.paymentGet.mock.calls[0][1];
  host.slots.forEach(slot => { slot.cleanup?.(); slot.cleanup = undefined; });
  expect(signal.aborted).toBe(true);
  host.dirty = false;
  pending.resolve({ ...pendingOrder.payment, checkoutUrl: 'https://example.invalid/late' });
  await flush();
  expect(host.dirty).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});

it('clears cached QR instructions and stops polling when cash payment is requested', async () => {
  vi.useFakeTimers();
  const initialEmpty = {
    ...paymentOrder,
    payment: { ...paymentOrder.payment!, checkoutUrl: null, qrPayload: null },
  };
  host.paymentGet.mockResolvedValueOnce({
    ...initialEmpty.payment!,
    checkoutUrl: 'https://pay.payos.vn/web/cached',
    qrPayload: 'CACHED_QR',
  });
  let current = initialEmpty;
  const Harness = () => useTakeawayPayment({ order: current, onCheckStatus: vi.fn() });
  render(Harness);
  await flush();
  expect(render(Harness).checkoutUrl).toBe('https://pay.payos.vn/web/cached');
  expect(render(Harness).qrPayload).toBe('CACHED_QR');

  host.paymentGet.mockClear();
  current = {
    ...initialEmpty,
    cashPaymentRequested: true,
    payment: { ...initialEmpty.payment!, cashPaymentRequested: true, checkoutUrl: null, qrPayload: null },
  };
  const updated = render(Harness);
  await flush();
  expect(updated.checkoutUrl).toBeNull();
  expect(updated.qrPayload).toBeNull();
  expect(host.paymentGet).not.toHaveBeenCalled();
});

it('checks expiry once per payment deadline even when the parent recreates its callback', async () => {
  vi.useFakeTimers();
  const expired = vi.fn();
  const expiresAt = new Date(Date.now() + 2000).toISOString();
  const Harness = () => usePaymentQrPresentation({
    amountVnd: 45000, expiresAt, onExpired: () => expired(),
  });
  render(Harness);
  await vi.advanceTimersByTimeAsync(2100);
  render(Harness);
  render(Harness);
  await vi.advanceTimersByTimeAsync(5000);
  expect(expired).toHaveBeenCalledOnce();
  expect(render(Harness).remainingSeconds).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('resets the QR countdown immediately when an expired deadline is replaced', async () => {
  vi.useFakeTimers();
  let expiresAt = new Date(Date.now() - 1000).toISOString();
  const Harness = () => usePaymentQrPresentation({ amountVnd: 45000, expiresAt });
  expect(render(Harness).remainingSeconds).toBe(0);
  expiresAt = new Date(Date.now() + 600000).toISOString();
  expect(render(Harness).remainingSeconds).toBe(600);
  await vi.advanceTimersByTimeAsync(1000);
  expect(render(Harness).remainingSeconds).toBe(599);
});

it('does not display an old revealed PIN after the owner selects a different session', async () => {
  const pending = Promise.withResolvers<{ pin: string }>();
  const reveal = vi.fn(() => pending.promise);
  let selected = table;
  const Harness = () => useOwnerSessionPin({ table: selected, onClose: vi.fn(), onRevealPin: reveal });
  const request = render(Harness).handleRevealPin();
  selected = { ...table, session: { ...table.session!, id: 'new-session' } };
  render(Harness);
  pending.resolve({ pin: '012345' });
  await request;
  expect(render(Harness)).toMatchObject({ revealedPin: null, isRevealing: false });
});

it('selects a newer bill or serving snapshot and discards action state belonging to another session', () => {
  const newer = { ...bill, session: { ...bill.session, version: bill.session.version + 1 } };
  expect(selectOwnerBill(bill, newer, bill.session.id)).toBe(newer);
  expect(selectOwnerBill(newer, bill, bill.session.id)).toBe(newer);
  const served = { ...bill, outstandingOrders: 0, canSettle: true, billVersion: 'served' };
  const outstanding = { ...bill, outstandingOrders: 1, canSettle: false };
  expect(selectOwnerBill(outstanding, served, bill.session.id)).toBe(served);
  expect(selectOwnerBill(newer, bill, 'different-session')).toBe(bill);
});

it('loads settings QR once and fetches tables only on the tables tab', async () => {
  vi.useFakeTimers();
  vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(settings);
  const tables = vi.spyOn(ownerApi, 'fetchOwnerTables').mockResolvedValue({ tables: [] });
  const qrs = vi.spyOn(ownerApi, 'fetchOwnerQrCodes').mockResolvedValue([]);
  const Harness = () => useOwnerDashboardData({ initialTab: 'settings' });
  render(Harness);
  await flush();
  expect(tables).not.toHaveBeenCalled();
  expect(qrs).not.toHaveBeenCalled();
  const signal = new AbortController().signal;
  await host.snapshot.mock.lastCall?.[0].fetchSnapshot(signal);
  expect(tables).not.toHaveBeenCalled();
  expect(qrs).toHaveBeenCalledExactlyOnceWith(signal);
  render(Harness).handleTabChange('tables');
  render(Harness);
  await host.snapshot.mock.lastCall?.[0].fetchSnapshot(signal);
  expect(tables).toHaveBeenCalledExactlyOnceWith(undefined, signal);
  expect(qrs).toHaveBeenCalledTimes(2);
});

it('keeps the confirmed takeaway QR until a newer snapshot arrives', async () => {
  vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(settings);
  const oldQr = { ...qr, type: 'takeaway' as const };
  const rotatedQr = { ...oldQr, id: 'rotated-qr' };
  const remoteQr = { ...oldQr, id: 'remote-qr' };
  const pending = Promise.withResolvers<OwnerQrCode[]>();
  vi.spyOn(ownerApi, 'fetchOwnerQrCodes').mockReturnValueOnce(pending.promise).mockResolvedValueOnce([remoteQr]);
  const Harness = () => useOwnerDashboardData({ initialTab: 'settings' });
  render(Harness);
  const snapshot = host.snapshot.mock.lastCall![0];
  const signal = new AbortController().signal;
  const stale = snapshot.fetchSnapshot(signal);
  render(Harness).handleQrUpdated(rotatedQr);
  pending.resolve([oldQr]);
  snapshot.onSnapshot(await stale);
  expect(render(Harness)).toMatchObject({ takeawayQr: rotatedQr, qrLoadState: 'ready' });
  snapshot.onSnapshot(await snapshot.fetchSnapshot(signal));
  expect(render(Harness).takeawayQr).toEqual(remoteQr);
});

it('refreshes the owner bill through its scoped scheduler and preserves a newer financial snapshot', async () => {
  const retry = vi.fn().mockResolvedValue(undefined);
  host.snapshot.mockReturnValue({ retry });
  const read = vi.fn().mockResolvedValue(bill);
  const Harness = () => useOwnerTableBill({ tables: [table], resolveActiveTableQr: () => null, onFetchTableBill: read });
  render(Harness).handleOpenTableDetail(table);
  await render(Harness).refreshBill();
  expect(retry).toHaveBeenCalledOnce();
  expect(read).not.toHaveBeenCalled(); // no second, unscoped GET in refresh
  const options = host.snapshot.mock.lastCall?.[0];
  const newer = { ...bill, session: { ...bill.session, version: bill.session.version + 1 } };
  options.onSnapshot(newer);
  options.onSnapshot(bill);
  expect(render(Harness).tableBill).toBe(newer);
});

it('only shows initial menu skeleton once; subsequent refreshes keep existing items without flashing skeleton', async () => {
  const firstMenu = {
    categories: [{ id: 'cat-1', name: 'Cà phê', sortOrder: 1, active: true, updatedAt: '2026-11-25T10:00:00Z' }],
    items: [{
      id: 'item-1', name: 'Cà phê muối', categoryId: 'cat-1', description: null,
      priceVnd: 35000, priceMode: 'single' as const, variants: [], imageUrl: null,
      available: true, active: true, options: [], updatedAt: '2026-11-25T10:00:00Z',
    }],
    menuRevision: 'rev-1',
    serverTime: '2026-11-25T10:00:00Z',
  };
  const pendingRefresh = Promise.withResolvers<typeof firstMenu>();
  vi.spyOn(ownerApi, 'fetchOwnerMenu')
    .mockResolvedValueOnce(firstMenu)
    .mockReturnValueOnce(pendingRefresh.promise);

  const Harness = () => useOwnerMenuData();
  render(Harness);
  expect(render(Harness).isLoading).toBe(true);

  await flush();
  expect(render(Harness).isLoading).toBe(false);
  expect(render(Harness).items).toHaveLength(1);

  const refreshPromise = render(Harness).loadMenu();
  expect(render(Harness).isLoading).toBe(false);
  expect(render(Harness).isRefreshing).toBe(true);
  expect(render(Harness).items).toHaveLength(1);

  pendingRefresh.reject(new Error('Network blip'));
  await refreshPromise;
  expect(render(Harness).isLoading).toBe(false);
  expect(render(Harness).isRefreshing).toBe(false);
  expect(render(Harness).items).toHaveLength(1);
});

it('dispatches iosToast notifications for store admission updates', async () => {
  const successSpy = vi.spyOn(iosToast, 'success').mockImplementation(() => '');
  vi.spyOn(ownerApi, 'fetchOrderingSettings').mockResolvedValue(settings);
  vi.spyOn(ownerApi, 'patchOrderingSettings').mockResolvedValue({
    ...settings,
    version: 8,
    acceptTakeaway: false,
  });

  const AdmissionHarness = () => useStoreAdmission({});
  render(AdmissionHarness);
  await flush();
  await render(AdmissionHarness).handleToggleChannel('takeaway', false);
  expect(successSpy).toHaveBeenCalledTimes(1);
});

it('dispatches iosToast notifications for table ordering mode updates', async () => {
  const successSpy = vi.spyOn(iosToast, 'success').mockImplementation(() => '');
  vi.spyOn(ownerApi, 'patchOrderingSettings').mockResolvedValue({
    ...settings,
    version: 9,
    tableEntryMode: 'QR_QUICK',
  });

  const ModeHarness = () => useTableOrderingMode({ ordering: settings });
  render(ModeHarness);
  render(ModeHarness).handleSelectMode('QR_QUICK');
  render(ModeHarness).setRiskAcknowledged(true);
  await render(ModeHarness).handleConfirmRiskModal({ preventDefault: vi.fn() } as never);
  expect(successSpy).toHaveBeenCalledTimes(1);
});

it('dispatches iosToast notifications on table QR rotation error', async () => {
  const errorSpy = vi.spyOn(iosToast, 'error').mockImplementation(() => '');
  vi.spyOn(ownerApi, 'rotateOwnerQrCode').mockRejectedValueOnce(new Error('network fail'));

  const QrHarness = () => useTableQr({ table: { ...table, session: null, qr }, isOpen: true, onClose: vi.fn() });
  await render(QrHarness).handleRotateQr();
  expect(errorSpy).toHaveBeenCalledTimes(1);
});
