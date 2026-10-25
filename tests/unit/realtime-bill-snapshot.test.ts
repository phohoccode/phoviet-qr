import { beforeEach, expect, it, vi } from 'vitest';
import type { TableBillView } from '@contracts';
import type { AuthorizedSnapshotOptions } from '@/features/realtime/use-authorized-snapshot';
const host = vi.hoisted(() => ({ slots: [] as unknown[], index: 0, options: null as AuthorizedSnapshotOptions<TableBillView> | null, getBill: vi.fn() }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(), useState: (initial: unknown) => {
  const index = host.index++;
  if (!(index in host.slots)) host.slots[index] = typeof initial === 'function' ? initial() : initial;
  return [host.slots[index], (value: unknown) => { host.slots[index] = typeof value === 'function' ? value(host.slots[index]) : value; }];
} }));
vi.mock('@/features/realtime/use-authorized-snapshot', () => ({ useAuthorizedSnapshot: (options: AuthorizedSnapshotOptions<TableBillView>) => {
  host.options = options; return { state: { hasLoadedSnapshot: true }, isStale: false, retry: vi.fn() };
} }));
vi.mock('@/features/customer/api-client', async original => ({ ...await original<typeof import('@/features/customer/api-client')>(), fetchPublicSessionBill: host.getBill }));
import { MenuApiError } from '@/features/customer/api-client';
import { useCustomerTableBill, type UseCustomerTableBillOptions } from '@/components/customer/bill/useCustomerTableBill';
const bill = (id = 'S1', version = 1, paid = false) => ({
  session: { id, version, paymentStatus: paid ? 'paid' : 'unpaid' }, receiptVersion: paid ? 1 : undefined,
  orders: [], totalVnd: 10000,
}) as TableBillView;
// The test renderer intentionally replays the hook with a reset slot cursor.
// eslint-disable-next-line react-hooks/immutability
const BillHarness = (options: UseCustomerTableBillOptions = { qrCode: 'QR1' }) => { host.index = 0; return useCustomerTableBill(options); };
beforeEach(() => { host.slots = []; host.index = 0; host.options = null; host.getBill.mockReset(); });

it('keeps the first authorized session pinned across receipt denial and explicit GET retry', async () => {
  BillHarness(); host.options!.onSnapshot(bill('S1', 2, true)); expect(BillHarness().isPaid).toBe(true);
  host.options!.onError!(new MenuApiError(410, { code: 'RECEIPT_EXPIRED', message: 'Expired' }));
  expect(BillHarness()).toMatchObject({ bill: null, isAccessDenied: true });
  await host.options!.fetchSnapshot(new AbortController().signal);
  expect(host.getBill).toHaveBeenLastCalledWith('QR1', 'S1', expect.any(AbortSignal));
  host.options!.onSnapshot(bill('S2', 1)); expect(BillHarness().bill).toBeNull();
});
it('cannot resurrect an initial paid receipt after capability denial', () => {
  const options = { qrCode: 'QR1', initialBill: bill('S1', 3, true) };
  BillHarness(options); host.options!.onError!(new MenuApiError(403, { code: 'FORBIDDEN', message: 'Denied' }));
  expect(BillHarness(options)).toMatchObject({ bill: null, isPaid: false, isAccessDenied: true });
});
it('rejects stale unpaid/session/receipt snapshots and isolates a new QR scope', () => {
  BillHarness(); host.options!.onSnapshot(bill('S1', 3, true)); BillHarness();
  host.options!.onSnapshot(bill('S1', 2)); expect(BillHarness().bill?.session.paymentStatus).toBe('paid');
  host.options!.onSnapshot({ ...bill('S1', 4, true), receiptVersion: 0 }); expect(BillHarness().bill?.session.version).toBe(3);
  expect(BillHarness({ qrCode: 'QR2' }).bill).toBeNull();
});
