import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CloseEmptySessionDialog } from '../../../src/components/owner/tables/CloseEmptySessionDialog';
import { TakeawayCashConfirmDialog } from '../../../src/components/owner/orders/TakeawayCashConfirmDialog';
import { DineInCancelOrderDialog } from '../../../src/components/owner/orders/DineInCancelOrderDialog';
import type { OwnerTable } from '../../../src/types/contracts/table-qr';
import type { OwnerOrder } from '../../../src/types/contracts/order-cancellation';

import type { OrderDetail } from '../../../../docs/contracts/types';

describe('Dialog Backdrop and Animation System Audit', () => {
  const dummyTable: OwnerTable = {
    id: 'tbl-01',
    label: 'Bàn 01',
    status: 'empty',
    isActive: true,
    session: {
      id: 'sess-01',
      pinState: 'active',
      startedAt: '2026-10-31T00:00:00Z',
    },
    createdAt: '2026-10-31T00:00:00Z',
    updatedAt: '2026-10-31T00:00:00Z',
  };

  const dummyOrder: OwnerOrder = {
    id: 'ord-01',
    ticketNo: 1,
    type: 'dine_in',
    status: 'accepted',
    paymentStatus: 'unpaid',
    lines: [
      { id: 'item-1', name: 'Phở bò', quantity: 1, unitPriceVnd: 50000, totalVnd: 50000 },
    ],
    totalVnd: 50000,
    itemCount: 1,
    table: { id: 'tbl-01', label: 'Bàn 01' },
    createdAt: '2026-10-31T00:00:00Z',
    updatedAt: '2026-10-31T00:00:00Z',
  };

  it('1. CloseEmptySessionDialog renders standard animation classes', () => {
    const html = renderToStaticMarkup(
      React.createElement(CloseEmptySessionDialog, {
        isOpen: true,
        table: dummyTable,
        onClose: vi.fn(),
        onConfirm: vi.fn(),
      })
    );

    expect(html).toContain('animate-dialog-backdrop-in');
    expect(html).toContain('animate-dialog-card-in');
  });

  it('2. TakeawayCashConfirmDialog renders standard animation classes', () => {
    const html = renderToStaticMarkup(
      React.createElement(TakeawayCashConfirmDialog, {
        isOpen: true,
        order: {
          id: 'ord-cash',
          tableId: null,
          type: 'takeaway',
          status: 'ready',
          paymentStatus: 'pending',
          paymentMethod: 'cash',
          totalAmount: 60000,
          totalVnd: 60000,
          ticketNo: 2,
          lines: [{ id: '1', name: 'Cà phê', quantity: 1, priceVnd: 60000, note: null }],
          createdAt: '2026-10-31T00:00:00Z',
          updatedAt: '2026-10-31T00:00:00Z',
        } as unknown as OrderDetail,
        onClose: vi.fn(),
        onConfirmCashPayment: vi.fn(),
      })
    );

    expect(html).toContain('animate-dialog-backdrop-in');
    expect(html).toContain('animate-dialog-card-in');
  });

  it('3. DineInCancelOrderDialog renders standard animation classes', () => {
    const html = renderToStaticMarkup(
      React.createElement(DineInCancelOrderDialog, {
        order: dummyOrder,
        isOpen: true,
        onClose: vi.fn(),
        onCancelled: vi.fn(),
      })
    );

    expect(html).toContain('animate-dialog-backdrop-in');
    expect(html).toContain('animate-sheet-slide-up');
    expect(html).toContain('animate-dialog-card-in');
  });
});
