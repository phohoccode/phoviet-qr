import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AddEditTableDialog } from '../../../src/components/owner/tables/AddEditTableDialog';
import { TableManagementView } from '../../../src/components/owner/tables/TableManagementView';
import type { OwnerTable, OwnerQrCode } from '../../../src/types/contracts/table-qr';

describe('AddEditTableDialog State Reset on Re-open', () => {
  const dummyTables: OwnerTable[] = [
    {
      id: 'tbl-01',
      label: 'Bàn 01',
      status: 'empty',
      isActive: true,
      createdAt: '2026-10-26T00:00:00Z',
      updatedAt: '2026-10-26T00:00:00Z',
    },
  ];

  const dummyQrs: OwnerQrCode[] = [];

  it('1. Renders clean table label input form when opened in create mode', () => {
    const html = renderToStaticMarkup(
      React.createElement(AddEditTableDialog, {
        isOpen: true,
        mode: 'create',
        onClose: () => {},
        onSuccess: () => {},
      })
    );

    expect(html).toContain('Thêm bàn mới');
    expect(html).toContain('Tên / Nhãn bàn');
    expect(html).toContain('table-label-input');
    expect(html).toContain('Tạo bàn');
    expect(html).not.toContain('Đã tạo thành công');
  });

  it('2. Does not render any dialog markup when isOpen is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(AddEditTableDialog, {
        isOpen: false,
        mode: 'create',
        onClose: () => {},
        onSuccess: () => {},
      })
    );

    expect(html).toBe('');
  });

  it('3. Renders prefilled input when opened in edit mode with tableToEdit', () => {
    const html = renderToStaticMarkup(
      React.createElement(AddEditTableDialog, {
        isOpen: true,
        mode: 'edit',
        tableToEdit: dummyTables[0],
        onClose: () => {},
        onSuccess: () => {},
      })
    );

    expect(html).toContain('Chỉnh sửa nhãn bàn');
    expect(html).toContain('value="Bàn 01"');
    expect(html).toContain('Lưu thay đổi');
  });

  it('4. TableManagementView unmounts AddEditTableDialog when isAddOpen is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableManagementView, {
        tables: dummyTables,
        qrCodes: dummyQrs,
        isLoading: false,
      })
    );

    // Initial state: isAddOpen is false, dialog should not be rendered
    expect(html).not.toContain('table-label-input');
    expect(html).not.toContain('Đã tạo thành công');
  });
});
