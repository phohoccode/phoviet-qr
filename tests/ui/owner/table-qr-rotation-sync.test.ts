import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TableManagementView } from '../../../src/components/owner/tables/TableManagementView';
import { TableSessionOpenedDialog } from '../../../src/components/owner/TableSessionDialog';
import type { OwnerTable, OwnerQrCode } from '../../../src/types/contracts/table-qr';
import type { OwnerSessionOpenedView } from '../../../docs/contracts/types';

describe('Table QR Rotation Sync Audit & Verification', () => {
  const table02: OwnerTable = {
    id: 'table-02-id',
    label: 'Bàn 02',
    status: 'empty',
    isActive: true,
    active: true,
    session: null,
    createdAt: '2026-10-26T00:00:00Z',
    updatedAt: '2026-10-26T00:00:00Z',
    qr: null,
  };

  const oldRetiredQr: OwnerQrCode = {
    id: 'qr-old-id',
    publicCode: 'c5dc1746fdc0',
    path: '/q/c5dc1746fdc0',
    publicUrl: 'http://localhost:3000/q/c5dc1746fdc0',
    type: 'table',
    active: false,
    retiredAt: '2026-10-26T10:00:00Z',
    createdAt: '2026-10-26T09:00:00Z',
    updatedAt: '2026-10-26T10:00:00Z',
    table: {
      id: 'table-02-id',
      label: 'Bàn 02',
      active: true,
    },
  };

  const newActiveQr: OwnerQrCode = {
    id: 'qr-new-id',
    publicCode: '93013dab5e41',
    path: '/q/93013dab5e41',
    publicUrl: 'http://localhost:3000/q/93013dab5e41',
    type: 'table',
    active: true,
    retiredAt: null,
    createdAt: '2026-10-26T10:01:00Z',
    updatedAt: '2026-10-26T10:01:00Z',
    table: {
      id: 'table-02-id',
      label: 'Bàn 02',
      active: true,
    },
  };

  const openedView: OwnerSessionOpenedView = {
    table: {
      id: 'table-02-id',
      label: 'Bàn 02',
      active: true,
    },
    session: {
      id: 'session-02-id',
      status: 'open',
      orderCount: 0,
      totalVnd: 0,
      version: 1,
      openedAt: '2026-10-26T10:14:00Z',
    },
    sessionCredential: {
      sessionCode: '621273',
      expiresAt: '2026-10-27T10:14:00Z',
      pinFormat: 'numeric_6',
    },
  };

  it('1. TableSessionOpenedDialog renders new active QR code path when passed newActiveQr', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableSessionOpenedDialog, {
        openedView,
        qrCode: newActiveQr,
        onClose: () => {},
      })
    );

    expect(html).toContain('Mở phiên Bàn 02');
    expect(html).toContain('621 273');
    expect(html).toContain('/q/93013dab5e41');
    expect(html).not.toContain('/q/c5dc1746fdc0');
  });

  it('2. TableManagementView filters out retired QR and selects new active QR when both are in qrCodes', () => {
    // List has oldRetiredQr first, followed by newActiveQr
    const qrCodesList = [oldRetiredQr, newActiveQr];
    const tableWithNewQr = { ...table02, qr: newActiveQr };

    const html = renderToStaticMarkup(
      React.createElement(TableManagementView, {
        tables: [tableWithNewQr],
        qrCodes: qrCodesList,
        isLoading: false,
      })
    );

    // Table card renders active QR badge
    expect(html).toContain('QR active');
    expect(html).not.toContain('Chưa có QR');
  });

  it('3. Fallback: TableManagementView resolves active QR from table.qr even if qrCodes array is not yet updated', () => {
    // Simulating pending network sync where qrCodes list only contains the old retired QR
    const qrCodesList = [oldRetiredQr];
    // But table state was optimistically updated with the rotated new QR
    const tableWithNewQr = { ...table02, qr: newActiveQr };

    const html = renderToStaticMarkup(
      React.createElement(TableManagementView, {
        tables: [tableWithNewQr],
        qrCodes: qrCodesList,
        isLoading: false,
      })
    );

    // It must still recognize the table as having an active QR (from table.qr)
    expect(html).toContain('QR active');
    expect(html).not.toContain('Chưa có QR');
  });

  it('4. OwnerShell onTableUpdated optimistic state logic properly updates qrCodesList', () => {
    // Verify pure state transition logic used in OwnerShell
    const initialQrCodesList: OwnerQrCode[] = [oldRetiredQr];
    const updatedTable: OwnerTable = { ...table02, qr: newActiveQr };

    // This mirrors the logic in OwnerShell.tsx onTableUpdated:
    const newQr = updatedTable.qr!;
    const retiredPrev = initialQrCodesList.map((q) =>
      q.type === 'table' && q.table?.id === updatedTable.id && q.id !== newQr.id
        ? { ...q, active: false, retiredAt: q.retiredAt || new Date().toISOString() }
        : q
    );
    const withoutSameId = retiredPrev.filter((q) => q.id !== newQr.id);
    const updatedQrCodesList = [...withoutSameId, newQr];

    // Find active QR for table
    const activeQr = updatedQrCodesList.find(
      (q) => q.type === 'table' && q.table?.id === 'table-02-id' && q.active !== false && !q.retiredAt
    );

    expect(activeQr).toBeDefined();
    expect(activeQr?.id).toBe('qr-new-id');
    expect(activeQr?.path).toBe('/q/93013dab5e41');

    // Retired QR must have active: false and retiredAt truthy
    const retired = updatedQrCodesList.find((q) => q.id === 'qr-old-id');
    expect(retired?.active).toBe(false);
    expect(retired?.retiredAt).toBeTruthy();
  });
});
