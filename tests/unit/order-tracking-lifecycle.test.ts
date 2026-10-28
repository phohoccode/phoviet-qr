import React, { type ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OrderDetail } from "../../docs/contracts/types";

// TEST ONLY hook host: exercise the real component's requests, timer callbacks,
// cleanup and child props without adding a browser/DOM runtime dependency.
const host = vi.hoisted(() => ({
  slots: [] as { value?: unknown; deps?: unknown[]; cleanup?: () => void }[],
  index: 0,
  effects: [] as (() => void)[],
  privateGet: vi.fn(), publicGet: vi.fn(), paymentGet: vi.fn(), paymentRenew: vi.fn(),
}));
vi.mock("react", async original => {
  const actual = await original<typeof import("react")>();
  const slot = () => host.slots[host.index++] ?? (host.slots[host.index - 1] = {});
  const changed = (a?: unknown[], b?: unknown[]) => !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
  return {
    ...actual,
    useState: (initial: unknown) => {
      const s = slot();
      if (!("value" in s)) s.value = typeof initial === "function" ? initial() : initial;
      return [s.value, (value: unknown) => { s.value = typeof value === "function" ? value(s.value) : value; }];
    },
    useRef: (initial: unknown) => { const s = slot(); s.value ??= { current: initial }; return s.value; },
    useCallback: (fn: unknown, deps: unknown[]) => { const s = slot(); if (changed(s.deps, deps)) { s.value = fn; s.deps = deps; } return s.value; },
    useMemo: (fn: () => unknown) => fn(),
    useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown, getServerSnapshot?: () => unknown) => getSnapshot?.() ?? getServerSnapshot?.(),
    useEffect: (effect: () => (() => void) | void, deps?: unknown[]) => {
      const s = slot();
      if (changed(s.deps, deps)) {
        s.deps = deps;
        host.effects.push(() => { s.cleanup?.(); s.cleanup = effect() || undefined; });
      }
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../src/features/orders/api-client", async original => ({
  ...await original<typeof import("../../src/features/orders/api-client")>(),
  getPrivateOrderTracking: host.privateGet, getCustomerOrderTracking: host.publicGet, getCustomerPayment: host.paymentGet,
  renewCustomerPayment: host.paymentRenew,
}));
vi.mock("../../src/components/customer/order/active-order-storage", () => ({ saveActiveOrderSummary: vi.fn() }));
import { OrderTrackingView } from "../../src/components/customer/order/OrderTrackingView";
import { TakeawayPickupCard } from "../../src/components/customer/order/TakeawayPickupCard";
import { OrderApiError } from "../../src/features/orders/api-client";
import { TakeawayPaymentView } from "../../src/components/customer/payment/TakeawayPaymentView";
import { PaymentQrPanel } from "../../src/components/customer/payment/PaymentQrPanel";
import { PaymentStatusPanel } from "../../src/components/customer/payment/PaymentStatusPanel";

const order = {
  id: "00000000-0000-4000-8000-000000000006", type: "takeaway", status: "ready", ticketNo: 6,
  paymentStatus: "paid", paymentReviewRequired: false, payment: { kind: "takeaway", status: "paid" },
  totalVnd: 3000, itemCount: 1, lines: [], updatedAt: "2026-10-24T00:00:00Z",
} as unknown as OrderDetail;
function render() {
  host.index = 0;
  const tree = OrderTrackingView({ orderId: order.id, initialOrder: order }) as ReactElement;
  host.effects.splice(0).forEach(effect => effect());
  return tree;
}
function find(tree: unknown, predicate: (el: ReactElement<Record<string, unknown>>) => boolean): ReactElement<Record<string, unknown>> | undefined {
  if (Array.isArray(tree)) {
    for (const child of tree) { const found = find(child, predicate); if (found) return found; }
  } else if (React.isValidElement<Record<string, unknown>>(tree)) {
    if (predicate(tree)) return tree;
    return find(tree.props.children, predicate);
  }
}
const card = () => find(render(), el => el.type === TakeawayPickupCard)!.props;
const refresh = async () => {
  const button = find(render(), el => el.props["aria-label"] === "Làm mới trạng thái đơn" ||
    (el.type === "button" && Boolean(find(el.props.children, child => child.props.children === "Thử lại"))))!;
  (button.props.onClick as () => void)();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
};
beforeEach(() => {
  host.slots = []; host.effects = []; host.index = 0;
  host.privateGet.mockReset(); host.publicGet.mockReset(); host.paymentGet.mockReset();
  host.paymentRenew.mockReset();
  vi.useFakeTimers();
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => {
  host.slots.forEach(s => s.cleanup?.());
  vi.useRealTimers(); vi.unstubAllGlobals();
});
it("does not hide private ORDER_NOT_FOUND behind a successful order as endless loading; caps private retries and allows manual recovery", async () => {
  host.privateGet.mockRejectedValue(new OrderApiError(404, { code: "ORDER_NOT_FOUND", message: "Not found" }));
  host.publicGet.mockResolvedValue(order);
  render(); await vi.advanceTimersByTimeAsync(0);
  expect(card()).toMatchObject({ isLoadingPickup: false, pickupCode: null, pickupMessage: expect.stringContaining("Bấm Làm mới") });
  await vi.advanceTimersByTimeAsync(60000);
  expect(host.privateGet).toHaveBeenCalledTimes(5);
  expect(host.publicGet.mock.calls.length).toBeGreaterThan(5); // Order progress still polls.
  host.privateGet.mockResolvedValue({ order, pickup: { code: "000042", expiresAt: "2026-10-25T00:00:00Z" } });
  await refresh();
  expect(card()).toMatchObject({ isLoadingPickup: false, pickupCode: "000042", pickupMessage: null });
});
it("missing credential is explicit pending and later recovery displays a stable code; an auth failure clears it", async () => {
  host.privateGet.mockResolvedValue({ order, pickup: null });
  render(); await vi.advanceTimersByTimeAsync(0);
  expect(card().pickupMessage).toContain("chưa sẵn sàng");
  host.privateGet.mockResolvedValue({ order, pickup: { code: "012345" } });
  await vi.advanceTimersByTimeAsync(6000);
  expect(card().pickupCode).toBe("012345");
  await vi.advanceTimersByTimeAsync(6000);
  expect(card().pickupCode).toBe("012345");
  host.privateGet.mockRejectedValue(new Error("TEST ONLY private outage")); host.publicGet.mockResolvedValue(order);
  await vi.advanceTimersByTimeAsync(6000);
  expect(card().pickupCode).toBeNull();
  expect(card().pickupMessage).toContain("Bấm Làm mới");
});
it("network/5xx failures exit loading, stop after three attempts and retry manually", async () => {
  host.privateGet.mockRejectedValue(new Error("TEST ONLY offline")); host.publicGet.mockRejectedValue(new Error("TEST ONLY offline"));
  render(); await vi.advanceTimersByTimeAsync(0);
  expect(find(render(), el => typeof el.props.children === "string" && el.props.children.includes("Mất kết nối mạng"))).toBeDefined();
  await vi.advanceTimersByTimeAsync(120000);
  expect(host.privateGet).toHaveBeenCalledTimes(3);
  expect(host.publicGet).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
  host.privateGet.mockResolvedValue({ order, pickup: { code: "000042" } });
  await refresh();
  expect(card().pickupCode).toBe("000042");
});
it("deduplicates concurrent loads and ignores results after unmount", async () => {
  let resolve!: (value: unknown) => void;
  host.privateGet.mockImplementation(() => new Promise(done => { resolve = done; }));
  render(); await vi.advanceTimersByTimeAsync(0);
  await refresh(); await refresh();
  expect(host.privateGet).toHaveBeenCalledTimes(1);
  const cleanup = host.slots.filter(s => s.cleanup).map(s => s.cleanup!);
  cleanup.forEach(fn => fn());
  resolve({ order, pickup: { code: "000042" } });
  await Promise.resolve(); await Promise.resolve();
  expect(card().pickupCode).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});
it("denied scope stops automatic requests, but the explicit retry button can recheck restored access", async () => {
  const denied = new OrderApiError(404, { code: "ORDER_NOT_FOUND", message: "Not found" });
  host.privateGet.mockRejectedValue(denied); host.publicGet.mockRejectedValue(denied);
  render(); await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(60000);
  expect(host.privateGet).toHaveBeenCalledTimes(1);
  host.privateGet.mockResolvedValue({ order, pickup: { code: "000042" } });
  await refresh();
  expect(card().pickupCode).toBe("000042");
});
it("reconnect resets exhausted pickup retries while keeping the existing order scope", async () => {
  host.privateGet.mockResolvedValue({ order, pickup: null });
  render(); await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(30000);
  expect(host.privateGet).toHaveBeenCalledTimes(5);
  host.privateGet.mockResolvedValue({ order, pickup: { code: "000042" } });
  const reconnect = vi.mocked(window.addEventListener).mock.calls.find(([name]) => name === "online")![1] as () => void;
  reconnect();
  await vi.advanceTimersByTimeAsync(200); // Shared recovery debounce coalesces focus/online.
  expect(card().pickupCode).toBe("000042");
  expect(host.privateGet.mock.calls.every(([id]) => id === order.id)).toBe(true);
});
it.each([429, 503])("HTTP %s retries are bounded and leave loading with a working retry action", async status => {
  const error = new OrderApiError(status, { code: status === 429 ? "RATE_LIMITED" : "INTERNAL_ERROR", message: "TEST ONLY retry required" }, 10);
  host.privateGet.mockRejectedValue(error); host.publicGet.mockRejectedValue(error);
  render(); await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(120000);
  expect(host.privateGet).toHaveBeenCalledTimes(3);
  expect(vi.getTimerCount()).toBe(0);
  host.privateGet.mockResolvedValue({ order, pickup: { code: "000042" } });
  await refresh();
  expect(card()).toMatchObject({ isLoadingPickup: false, pickupCode: "000042" });
});
const pendingOrder = (id = order.id, qrPayload = 'TEST_QR_A') => ({
  ...order, id, version: 1, ticketNo: null, status: 'pending_payment',
  payment: { kind: 'takeaway', status: 'pending', intentId: 'TEST_INTENT', amountVnd: 3000, qrPayload, checkoutUrl: qrPayload ? 'https://test.invalid/' + qrPayload : null },
}) as unknown as OrderDetail;
function renderPayment(current: OrderDetail, embedded = false) {
  host.index = 0;
  const tree = TakeawayPaymentView({ order: current, ...(embedded ? { onCheckStatus: async () => { } } : {}) });
  host.effects.splice(0).forEach(effect => effect()); return tree;
}
it('embedded payment uses each authoritative parent snapshot without another polling loop', async () => {
  const first = pendingOrder(); renderPayment(first, true); await vi.advanceTimersByTimeAsync(0);
  const fresh = pendingOrder(order.id, 'TEST_QR_B'), tree = renderPayment(fresh, true);
  expect(find(tree, element => element.type === PaymentQrPanel)?.props.qrPayload).toBe('TEST_QR_B');
  expect(host.publicGet).not.toHaveBeenCalled();
});
it('polls the payment projection until delayed QR instructions arrive', async () => {
  const first = pendingOrder(order.id, null);
  host.paymentGet
    .mockResolvedValueOnce({ ...first.payment, qrPayload: null, checkoutUrl: null })
    .mockResolvedValueOnce({ ...first.payment, qrPayload: 'DELAYED_QR', checkoutUrl: 'https://test.invalid/DELAYED_QR' });
  renderPayment(first, true);
  await vi.advanceTimersByTimeAsync(0);
  expect(host.paymentGet).toHaveBeenCalledWith('TEST_INTENT', expect.any(AbortSignal), true);
  expect(find(renderPayment(first, true), element => element.type === PaymentQrPanel)?.props.qrPayload).toBeNull();
  await vi.advanceTimersByTimeAsync(2500);
  expect(host.paymentGet).toHaveBeenCalledTimes(2);
  expect(find(renderPayment(first, true), element => element.type === PaymentQrPanel)?.props.qrPayload).toBe('DELAYED_QR');
});
it('turns an expired QR into a refreshable state even when the parent still says pending', async () => {
  const first = pendingOrder(order.id, null);
  host.paymentGet.mockResolvedValue({ ...first.payment, status: 'expired', intentStatus: 'expired', qrPayload: null, checkoutUrl: null });
  const tree = renderPayment(first, true);
  await vi.advanceTimersByTimeAsync(0);
  const refreshed = renderPayment(first, true);
  expect(find(refreshed, element => element.type === PaymentStatusPanel)?.props.status).toBe('expired');
  expect(find(refreshed, element => element.type === PaymentStatusPanel)?.props.retryLabel).toBe('Làm mới mã thanh toán');
  expect(find(refreshed, element => element.type === 'button' && element.props['aria-label'] === 'Làm mới mã thanh toán')).toBeDefined();
  expect(tree).toBeDefined();
});
it('standalone payment denial hides the old order and checkout instructions', async () => {
  host.publicGet.mockRejectedValue(new OrderApiError(403, { code: 'FORBIDDEN', message: 'Denied' }));
  const first = pendingOrder(); renderPayment(first); await vi.advanceTimersByTimeAsync(0);
  const tree = renderPayment(first);
  expect(find(tree, element => element.props.role === 'alert')).toBeDefined();
  expect(find(tree, element => element.type === PaymentQrPanel)).toBeUndefined();
  await vi.advanceTimersByTimeAsync(120000); expect(host.publicGet).toHaveBeenCalledTimes(1);
});
it('payment scope switch cannot show the previous order QR before the new GET', () => {
  renderPayment(pendingOrder());
  const tree = renderPayment(pendingOrder('00000000-0000-4000-8000-000000000007', 'TEST_QR_B'));
  expect(find(tree, element => element.type === PaymentQrPanel)?.props.qrPayload).toBe('TEST_QR_B');
});
it('a raw succeeded/paid intent on review hold cannot override the review UI', () => {
  const held = { ...order, paymentReviewRequired: true, payment: { kind: 'takeaway', status: 'paid', reconciliationRequired: true } } as unknown as OrderDetail;
  const tree = renderPayment(held, true);
  expect(find(tree, element => element.type === PaymentStatusPanel)?.props.status).toBe('review_required');
});

it('refresh creates one replacement payment despite concurrent clicks and passes it to navigation', async () => {
  const first = pendingOrder();
  const replacement = pendingOrder('00000000-0000-4000-8000-000000000007', 'NEW_QR');
  const done = Promise.withResolvers<OrderDetail>();
  host.paymentRenew.mockReturnValue(done.promise);
  const renewed = vi.fn();
  host.index = 0;
  const tree = TakeawayPaymentView({ order: first, onCheckStatus: vi.fn(), onPaymentRenewed: renewed });
  host.effects.splice(0).forEach(effect => effect());
  const refresh = find(tree, el => el.type === PaymentStatusPanel)!.props.onRetry as () => Promise<void>;
  const request = refresh();
  await refresh();
  expect(host.paymentRenew).toHaveBeenCalledExactlyOnceWith('TEST_INTENT', expect.any(AbortSignal));
  done.resolve(replacement); await request;
  expect(renewed).toHaveBeenCalledExactlyOnceWith(replacement);
  expect(host.publicGet).not.toHaveBeenCalled();
});

it('a new deadline and payload replace the expired instruction snapshot for the same intent', async () => {
  const first = pendingOrder(order.id, null);
  const deadline = new Date(Date.now() - 1000).toISOString();
  first.payment = { ...first.payment, expiresAt: deadline } as typeof first.payment;
  host.paymentGet.mockResolvedValue({ ...first.payment, status: 'expired' });
  renderPayment(first, true); await vi.advanceTimersByTimeAsync(0);
  expect(find(renderPayment(first, true), el => el.type === PaymentQrPanel)!.props.isExpired).toBe(true);
  const fresh = pendingOrder(order.id, 'NEW_QR');
  fresh.payment = { ...fresh.payment, expiresAt: new Date(Date.now() + 600000).toISOString() } as typeof fresh.payment;
  const tree = renderPayment(fresh, true);
  expect(find(tree, el => el.type === PaymentQrPanel)!.props).toMatchObject({ qrPayload: 'NEW_QR', isExpired: false });
  expect(find(tree, el => el.type === PaymentStatusPanel)!.props.status).toBe('pending_payment');
});

it('renewal errors stay visible and review-required prevents another payment prompt', async () => {
  host.paymentRenew.mockRejectedValue(new OrderApiError(409, { code: 'PAYMENT_REVIEW_REQUIRED', message: 'Không chuyển tiền thêm.' }));
  const first = pendingOrder();
  const refresh = find(renderPayment(first, true), el => el.type === PaymentStatusPanel)!.props.onRetry as () => Promise<void>;
  await refresh();
  const tree = renderPayment(first, true);
  expect(find(tree, el => el.type === PaymentStatusPanel)!.props.status).toBe('review_required');
  expect(find(tree, el => el.props.role === 'alert')!.props.children).toBe('Không chuyển tiền thêm.');
});

it('cancels renewal navigation when the payment view unmounts before the response', async () => {
  const done = Promise.withResolvers<OrderDetail>();
  host.paymentRenew.mockReturnValue(done.promise);
  const renewed = vi.fn();
  host.index = 0;
  const tree = TakeawayPaymentView({ order: pendingOrder(), onCheckStatus: vi.fn(), onPaymentRenewed: renewed });
  host.effects.splice(0).forEach(effect => effect());
  const request = (find(tree, el => el.type === PaymentStatusPanel)!.props.onRetry as () => Promise<void>)();
  const signal = host.paymentRenew.mock.calls[0][1] as AbortSignal;
  host.slots.forEach(slot => slot.cleanup?.());
  expect(signal.aborted).toBe(true);
  done.resolve(pendingOrder('00000000-0000-4000-8000-000000000007', 'NEW_QR'));
  await request;
  expect(renewed).not.toHaveBeenCalled();
});
