import { describe, expect, it } from 'vitest';
import type { TableBillView } from '@/components/customer/bill/types';
import {
  aggregateBillLines,
  buildPrintableReceiptData,
} from '@/components/owner/tables/receipt-view-model';

const baseLine = {
  id: 'line-1',
  menuItemId: 'item-pho',
  name: 'Phở Bò',
  variantName: 'Tô lớn',
  baseUnitPriceVnd: 55000,
  unitPriceVnd: 60000,
  quantity: 1,
  lineTotalVnd: 60000,
  options: [{ id: 'opt-1', name: 'Thêm trứng', priceDeltaVnd: 5000 }],
  note: null,
};

const makeMultiTurnBill = (): TableBillView => ({
  table: { id: '301dd5ea-0000-4000-8000-000000000001', label: 'Bàn 02' },
  session: {
    id: '21826340-0000-4000-8000-000000000002',
    status: 'closed',
    openedAt: '2026-11-25T13:15:00Z',
    closedAt: '2026-11-25T13:45:00Z',
    orderCount: 3,
    totalVnd: 155000,
    paymentStatus: 'paid',
    version: 3,
    pinState: 'closed',
  },
  orders: [
    {
      id: 'ord-1',
      storeId: 'store-1',
      type: 'dine_in',
      tableSessionId: '21826340-0000-4000-8000-000000000002',
      table: { id: '301dd5ea-0000-4000-8000-000000000001', label: 'Bàn 02' },
      paymentStatus: 'paid',
      ticketNo: 1,
      serviceDate: '2026-11-25',
      acceptedAt: '2026-11-25T13:16:00Z',
      createdAt: '2026-11-25T13:16:00Z',
      updatedAt: '2026-11-25T13:20:00Z',
      version: 2,
      status: 'completed',
      statusLabel: 'Đã giao',
      fulfillmentStatus: 'served',
      itemCount: 1,
      totalVnd: 60000,
      note: null,
      lines: [baseLine],
      payment: {
        kind: 'table_session',
        tableSessionId: '21826340-0000-4000-8000-000000000002',
        intentId: null,
        intentStatus: null,
        reconciliationRequired: false,
        amountVnd: 155000,
        currency: 'VND',
        updatedAt: '2026-11-25T13:45:00Z',
        status: 'paid',
        statusLabel: 'Đã thanh toán',
      },
    },
    {
      id: 'ord-2',
      storeId: 'store-1',
      type: 'dine_in',
      tableSessionId: '21826340-0000-4000-8000-000000000002',
      table: { id: '301dd5ea-0000-4000-8000-000000000001', label: 'Bàn 02' },
      paymentStatus: 'paid',
      ticketNo: 2,
      serviceDate: '2026-11-25',
      acceptedAt: '2026-11-25T13:25:00Z',
      createdAt: '2026-11-25T13:25:00Z',
      updatedAt: '2026-11-25T13:30:00Z',
      version: 2,
      status: 'completed',
      statusLabel: 'Đã giao',
      fulfillmentStatus: 'served',
      itemCount: 3,
      totalVnd: 95000,
      note: null,
      lines: [
        { ...baseLine, id: 'line-2', quantity: 1, lineTotalVnd: 60000 },
        {
          id: 'line-coffee',
          menuItemId: 'item-cafe',
          name: 'Cà phê muối',
          variantName: null,
          baseUnitPriceVnd: 35000,
          unitPriceVnd: 35000,
          quantity: 1,
          lineTotalVnd: 35000,
          options: [],
          note: null,
        },
      ],
      payment: {
        kind: 'table_session',
        tableSessionId: '21826340-0000-4000-8000-000000000002',
        intentId: null,
        intentStatus: null,
        reconciliationRequired: false,
        amountVnd: 155000,
        currency: 'VND',
        updatedAt: '2026-11-25T13:45:00Z',
        status: 'paid',
        statusLabel: 'Đã thanh toán',
      },
    },
    {
      id: 'ord-cancelled',
      storeId: 'store-1',
      type: 'dine_in',
      tableSessionId: '21826340-0000-4000-8000-000000000002',
      table: { id: '301dd5ea-0000-4000-8000-000000000001', label: 'Bàn 02' },
      paymentStatus: 'unpaid',
      ticketNo: 3,
      serviceDate: '2026-11-25',
      acceptedAt: null,
      createdAt: '2026-11-25T13:27:00Z',
      updatedAt: '2026-11-25T13:28:00Z',
      version: 2,
      status: 'cancelled',
      statusLabel: 'Đã hủy',
      fulfillmentStatus: 'cancelled',
      itemCount: 1,
      totalVnd: 30000,
      note: null,
      lines: [
        {
          id: 'line-cancel',
          menuItemId: 'item-tea',
          name: 'Trà đá',
          variantName: null,
          baseUnitPriceVnd: 5000,
          unitPriceVnd: 5000,
          quantity: 6,
          lineTotalVnd: 30000,
          options: [],
          note: null,
        },
      ],
      payment: {
        kind: 'table_session',
        tableSessionId: '21826340-0000-4000-8000-000000000002',
        intentId: null,
        intentStatus: null,
        reconciliationRequired: false,
        amountVnd: 30000,
        currency: 'VND',
        updatedAt: '2026-11-25T13:28:00Z',
        status: 'unpaid',
        statusLabel: 'Chưa thanh toán',
      },
    },
  ],
  totalVnd: 155000,
  billVersion: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  outstandingOrders: 0,
  canAcceptMoreOrders: false,
  canSettle: false,
  settledAt: '2026-11-25T13:45:00Z',
  paymentMethod: 'bank_transfer',
});

describe('Receipt Aggregation & Printable Receipt Builder', () => {
  it('merges identical items across turns and excludes cancelled orders', () => {
    const bill = makeMultiTurnBill();
    const lines = aggregateBillLines(bill.orders);

    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      name: 'Phở Bò',
      variantName: 'Tô lớn',
      optionsSummary: 'Thêm trứng',
      quantity: 2,
      lineTotalVnd: 120000,
    });
    expect(lines[1]).toMatchObject({
      name: 'Cà phê muối',
      quantity: 1,
      lineTotalVnd: 35000,
    });
  });

  it('builds provisional and final receipt views accurately', () => {
    const bill = makeMultiTurnBill();

    const provisional = buildPrintableReceiptData({
      bill,
      kind: 'provisional',
      printedAtIso: '2026-11-25T13:40:00Z',
    });
    expect(provisional.kind).toBe('provisional');
    expect(provisional.sessionCode).toBe('21826340');
    expect(provisional.paymentMethod).toBeNull();
    expect(provisional.totalItemCount).toBe(3);

    const final = buildPrintableReceiptData({
      bill,
      kind: 'final',
      printedAtIso: '2026-11-25T13:45:00Z',
    });
    expect(final.kind).toBe('final');
    expect(final.paymentMethod).toBe('bank_transfer');
    expect(final.totalVnd).toBe(155000);
  });
});
