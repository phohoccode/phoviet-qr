import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TableBillView } from '@/components/customer/bill/types';
import type { OwnerTable } from '@/types/contracts/table-qr';
import { TableBillSettlementSheet } from '@/components/owner/tables/TableBillSettlementSheet';
import { TableSettlementDialog } from '@/components/owner/tables/TableBillDialogs';
import { TablePaymentMethodPanel } from '@/components/owner/tables/TablePaymentMethodPanel';
import { StoreBankTransferCard } from '@/components/owner/settings/StoreBankTransferCard';
import { TableReceiptPrintView } from '@/components/owner/tables/TableReceiptPrintView';
import { ReceiptPrintSettingsCard } from '@/components/owner/settings/ReceiptPrintSettingsCard';
import { buildPrintableReceiptData } from '@/components/owner/tables/receipt-view-model';
import {
  HIGH_VALUE_BILL_THRESHOLD_VND,
  describeExternalBillUpdate,
  getBillSnapshotSignature,
  getSettlementCautionReasons,
} from '@/components/owner/tables/table-settlement-caution';

const makeBill = (overrides: Partial<TableBillView> = {}): TableBillView => ({
  table: { id: '301dd5ea-0000-4000-8000-000000000001', label: 'Bàn 02' },
  session: {
    id: '8bdede11-0000-4000-8000-000000000002',
    status: 'checkout_pending',
    openedAt: '2026-11-25T08:54:00Z',
    closedAt: null,
    orderCount: 1,
    totalVnd: 30000,
    paymentStatus: 'unpaid',
    version: 2,
    pinState: 'active',
  },
  orders: [
    {
      id: 'ord-1',
      storeId: 'store-1',
      type: 'dine_in',
      tableSessionId: '8bdede11-0000-4000-8000-000000000002',
      table: { id: '301dd5ea-0000-4000-8000-000000000001', label: 'Bàn 02' },
      paymentStatus: 'unpaid',
      ticketNo: 11,
      serviceDate: '2026-11-25',
      acceptedAt: '2026-11-25T11:50:00Z',
      createdAt: '2026-11-25T11:50:00Z',
      updatedAt: '2026-11-25T11:55:00Z',
      version: 2,
      status: 'completed',
      statusLabel: 'Đã giao',
      fulfillmentStatus: 'served',
      itemCount: 1,
      totalVnd: 30000,
      note: null,
      lines: [
        {
          id: 'line-1',
          menuItemId: 'item-1',
          name: 'Mì (Nước phở)',
          variantName: 'Thường',
          baseUnitPriceVnd: 30000,
          unitPriceVnd: 30000,
          quantity: 1,
          lineTotalVnd: 30000,
          options: [{ id: 'opt-1', name: 'Tái, Nạm', priceDeltaVnd: 0 }],
          note: null,
        },
      ],
      payment: {
        kind: 'table_session',
        tableSessionId: '8bdede11-0000-4000-8000-000000000002',
        intentId: null,
        intentStatus: null,
        reconciliationRequired: false,
        amountVnd: 30000,
        currency: 'VND',
        updatedAt: '2026-11-25T11:50:00Z',
        status: 'unpaid',
        statusLabel: 'Chưa thanh toán',
      },
    },
  ],
  totalVnd: 30000,
  billVersion: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  outstandingOrders: 0,
  canAcceptMoreOrders: false,
  canSettle: true,
  settledAt: null,
  paymentMethod: null,
  ...overrides,
});

describe('Table Settlement Optimization (Quick Checkout & Caution Rules)', () => {
  it('1. Đơn bình thường (đủ món, không hủy/sửa, dưới ngưỡng cao) -> không yêu cầu modal xác nhận phụ', () => {
    const normalBill = makeBill();
    const reasons = getSettlementCautionReasons(normalBill, {
      checkoutBillVersion: normalBill.billVersion,
    });
    expect(reasons).toEqual([]);
  });

  it('2. Bắt đúng các tình huống cần lưu ý để bật modal cảnh báo', () => {
    const outstandingBill = makeBill({ outstandingOrders: 1, canSettle: false });
    expect(getSettlementCautionReasons(outstandingBill).map((r) => r.code)).toContain(
      'outstanding_orders',
    );

    const cancelledBill = makeBill({
      orders: [{ ...makeBill().orders[0], status: 'cancelled', statusLabel: 'Đã hủy', fulfillmentStatus: 'cancelled' }],
    });
    expect(getSettlementCautionReasons(cancelledBill).map((r) => r.code)).toContain(
      'cancelled_orders',
    );

    const changedAfterCheckout = makeBill({ billVersion: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' });
    expect(
      getSettlementCautionReasons(changedAfterCheckout, {
        checkoutBillVersion: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      }).map((r) => r.code),
    ).toContain('bill_changed_after_checkout');

    const highBill = makeBill({ totalVnd: HIGH_VALUE_BILL_THRESHOLD_VND });
    expect(getSettlementCautionReasons(highBill).map((r) => r.code)).toContain(
      'high_bill_amount',
    );
  });

  it('3. Phát hiện chính xác cập nhật từ khách hoặc bếp để thông báo ngắn gọn', () => {
    const base = makeBill();
    const prevSig = getBillSnapshotSignature(base);

    expect(describeExternalBillUpdate(prevSig, base)).toBeNull();

    const withNewOrder = makeBill({
      orders: [...base.orders, { ...base.orders[0], id: 'ord-2', ticketNo: 12 }],
      totalVnd: 60000,
      billVersion: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    });
    expect(describeExternalBillUpdate(prevSig, withNewOrder)).toBe(
      'Khách vừa gọi thêm món — hóa đơn đã được cập nhật.',
    );

    const kitchenUpdated = makeBill({
      orders: [{ ...base.orders[0], status: 'ready', statusLabel: 'Sẵn sàng', fulfillmentStatus: 'ready' }],
      outstandingOrders: 1,
    });
    const kitchenSig = getBillSnapshotSignature(kitchenUpdated);
    expect(describeExternalBillUpdate(kitchenSig, base)).toBe(
      'Bếp vừa cập nhật trạng thái món — dữ liệu đã được làm mới.',
    );

    const cancelled = makeBill({
      orders: [{ ...base.orders[0], status: 'cancelled', statusLabel: 'Đã hủy', fulfillmentStatus: 'cancelled' }],
      totalVnd: 0,
      billVersion: 'cccccccccccccccccccccccccccccccc',
    });
    expect(describeExternalBillUpdate(prevSig, cancelled)).toBe(
      'Đơn món vừa được điều chỉnh — vui lòng kiểm tra lại tổng tiền.',
    );
  });

  it('4. Phiếu thanh toán hiển thị nút chính gộp thu tiền & giải phóng bàn, tùy chọn giữ bàn và nút mở lại gọi món', () => {
    const bill = makeBill();
    const table: OwnerTable = {
      id: bill.table.id,
      label: bill.table.label,
      active: true,
      updatedAt: '2026-11-25T11:50:00Z',
      qr: null,
      session: bill.session,
    };

    const html = renderToStaticMarkup(
      React.createElement(TableBillSettlementSheet, {
        table,
        bill,
        isOpen: true,
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain('Bàn 02');
    expect(html).toContain('Mã phiên: 8bdede11');
    expect(html).toContain('Tiền mặt');
    expect(html).toContain('Chuyển khoản');
    expect(html).toContain('Đủ tiền');
    expect(html).toContain('50k');
    expect(html).toContain('Khách đưa');
    expect(html).toContain('Tiền thối lại');
    expect(html).toContain('In tạm tính');
    expect(html).toContain('In hóa đơn sau khi xác nhận');
    expect(html).toContain('K80');
    expect(html).toContain('K58');
    expect(html).toContain('aria-label="In tạm tính" class="hidden md:flex');
    expect(html).toContain('class="hidden md:flex items-center justify-between gap-2 px-0.5"');
    expect(html).toContain('Xác nhận đã thu tiền mặt &amp; Giải phóng bàn');
    expect(html).toContain('Thu tiền nhưng giữ bàn');
    expect(html).toContain('Hủy chốt / Mở lại gọi món');
  });

  it('5. Khi chọn giữ bàn sau thu tiền, sheet hiển thị trạng thái Đang giữ bàn và nút Hoàn tất & Giải phóng bàn', () => {
    const paidBill = makeBill({
      session: {
        ...makeBill().session,
        paymentStatus: 'paid',
      },
      settledAt: '2026-11-25T11:56:00Z',
      paymentMethod: 'cash',
      canSettle: false,
    });
    const table: OwnerTable = {
      id: paidBill.table.id,
      label: paidBill.table.label,
      active: true,
      updatedAt: '2026-11-25T11:56:00Z',
      qr: null,
      session: paidBill.session,
    };

    const html = renderToStaticMarkup(
      React.createElement(TableBillSettlementSheet, {
        table,
        bill: paidBill,
        isOpen: true,
        onClose: vi.fn(),
      }),
    );

    expect(html).toContain('Đã thu tiền (30.000 đ) · Đang giữ bàn');
    expect(html).toContain('Hoàn tất &amp; Giải phóng bàn');
    expect(html).toContain('class="hidden md:flex w-full h-9');
  });

  it('6. Modal cảnh báo hiển thị đầy đủ lý do cần lưu ý và nhãn nút tương ứng ý định thao tác', () => {
    const reasons = getSettlementCautionReasons(
      makeBill({ outstandingOrders: 2, totalVnd: 650000 }),
    );

    const htmlRelease = renderToStaticMarkup(
      React.createElement(TableSettlementDialog, {
        tableLabel: 'Bàn 02',
        isSubmittingSettle: false,
        formattedTotal: '650.000 đ',
        selectedMethod: 'bank_transfer',
        isAcknowledged: false,
        setIsAcknowledged: vi.fn(),
        cautionReasons: reasons,
        settlementIntent: 'confirm_and_release',
        onClose: vi.fn(),
        handleConfirmSettlement: vi.fn(),
      }),
    );

    expect(htmlRelease).toContain('Xác nhận thu tiền &amp; giải phóng Bàn 02?');
    expect(htmlRelease).toContain('Lưu ý cần kiểm tra trước khi xác nhận:');
    expect(htmlRelease).toContain('Còn 2 lượt gọi chưa giao xong');
    expect(htmlRelease).toContain('Hóa đơn giá trị cao (650.000 đ)');
    expect(htmlRelease).toContain('Xác nhận đã chuyển khoản &amp; Giải phóng bàn');

    const htmlHold = renderToStaticMarkup(
      React.createElement(TableSettlementDialog, {
        tableLabel: 'Bàn 02',
        isSubmittingSettle: false,
        formattedTotal: '650.000 đ',
        selectedMethod: 'cash',
        isAcknowledged: false,
        setIsAcknowledged: vi.fn(),
        cautionReasons: reasons,
        settlementIntent: 'confirm_only',
        onClose: vi.fn(),
        handleConfirmSettlement: vi.fn(),
      }),
    );

    expect(htmlHold).toContain('Xác nhận thu tiền &amp; giữ Bàn 02?');
    expect(htmlHold).toContain('Xác nhận thu tiền mặt &amp; Giữ bàn');
  });

  it('7. Tab Chuyển khoản tự sinh mã VietQR khi đã cấu hình STK và hiển thị gợi ý Cài đặt khi chưa cấu hình', () => {
    const htmlWithBank = renderToStaticMarkup(
      React.createElement(TablePaymentMethodPanel, {
        selectedMethod: 'bank_transfer',
        onSelectMethod: vi.fn(),
        totalVnd: 35000,
        formattedTotal: '35.000 đ',
        tableLabel: 'Bàn 02',
        sessionId: '8bdede11-0000-4000-8000-000000000002',
        bankTransferSettings: {
          configured: true,
          bankBin: '970407',
          bankName: 'Techcombank',
          accountNumber: '190368889999',
          accountName: 'NGUYEN VAN A',
          updatedAt: '2026-11-25T12:00:00Z',
        },
      }),
    );

    expect(htmlWithBank).toContain('<svg');
    expect(htmlWithBank).toContain('Techcombank');
    expect(htmlWithBank).toContain('/banks/970407.png');
    expect(htmlWithBank).toContain('190368889999');
    expect(htmlWithBank).toContain('NGUYEN VAN A');
    expect(htmlWithBank).toContain('BAN 02 8BDEDE11');
    expect(htmlWithBank).toContain('Chép tiền');
    expect(htmlWithBank).toContain('Lưu QR');
    expect(htmlWithBank).toContain('Phóng to');
    expect(htmlWithBank).toContain('aria-label="Phóng to mã QR toàn màn hình"');
    expect(htmlWithBank).toContain('aria-label="Sao chép số tài khoản"');
    expect(htmlWithBank).toContain('aria-label="Sao chép nội dung chuyển khoản"');
    expect(htmlWithBank).toContain('Kiểm tra kỹ giao dịch đúng 35.000 đ');

    const htmlWithoutBank = renderToStaticMarkup(
      React.createElement(TablePaymentMethodPanel, {
        selectedMethod: 'bank_transfer',
        onSelectMethod: vi.fn(),
        totalVnd: 35000,
        formattedTotal: '35.000 đ',
        tableLabel: 'Bàn 02',
        sessionId: '8bdede11-0000-4000-8000-000000000002',
        bankTransferSettings: null,
        onNavigateToSettings: vi.fn(),
      }),
    );

    expect(htmlWithoutBank).toContain('Chưa cấu hình tài khoản ngân hàng nhận VietQR');
    expect(htmlWithoutBank).toContain('Nhập số tài khoản trong Cài đặt để tạo mã QR tự động');
  });

  it('8. Thẻ Cài đặt tài khoản ngân hàng hiển thị form cấu hình 1 lần', () => {
    const html = renderToStaticMarkup(
      React.createElement(StoreBankTransferCard, {
        settings: {
          configured: true,
          bankBin: '970436',
          bankName: 'Vietcombank',
          accountNumber: '001100123456',
          accountName: 'PHO VIET',
          updatedAt: null,
        },
      }),
    );

    expect(html).toContain('Tài khoản ngân hàng (VietQR tại bàn)');
    expect(html).toContain('Đã cấu hình');
    expect(html).toContain('/banks/970436.png');
    expect(html).toContain('001100123456');
    expect(html).toContain('Lưu tài khoản');
  });

  it('9. Hỗ trợ In tạm tính, In lại hóa đơn và template khổ nhiệt K80/K58', () => {
    const bill = makeBill();
    const provisionalReceipt = buildPrintableReceiptData({
      bill,
      kind: 'provisional',
      printedAtIso: '2026-11-25T12:00:00Z',
    });

    const htmlProvisional = renderToStaticMarkup(
      React.createElement(TableReceiptPrintView, {
        receipt: provisionalReceipt,
        storeName: 'Phở Việt',
        paperSize: 'k58',
      }),
    );

    expect(htmlProvisional).toContain('data-paper-size="k58"');
    expect(htmlProvisional).toContain('Phở Việt');
    expect(htmlProvisional).toContain('PHIẾU TẠM TÍNH');
    expect(htmlProvisional).toContain('Bàn 02');
    expect(htmlProvisional).toContain('8bdede11');
    expect(htmlProvisional).toContain('Chưa thanh toán (Tạm tính)');

    const closedBill = makeBill({
      session: {
        ...bill.session,
        status: 'closed',
        paymentStatus: 'paid',
      },
      settledAt: '2026-11-25T12:05:00Z',
      paymentMethod: 'bank_transfer',
      canSettle: false,
    });
    const closedHtml = renderToStaticMarkup(
      React.createElement(TableBillSettlementSheet, {
        table: {
          id: closedBill.table.id,
          label: closedBill.table.label,
          active: true,
          updatedAt: '2026-11-25T12:05:00Z',
          qr: null,
          session: closedBill.session,
        },
        bill: closedBill,
        isOpen: true,
        onClose: vi.fn(),
      }),
    );
    expect(closedHtml).toContain('In lại hóa đơn');
    expect(closedHtml).toContain('class="hidden md:flex h-11 px-4');

    const finalReceipt = buildPrintableReceiptData({
      bill: closedBill,
      kind: 'final',
      printedAtIso: '2026-11-25T12:05:00Z',
    });
    const htmlFinal = renderToStaticMarkup(
      React.createElement(TableReceiptPrintView, {
        receipt: finalReceipt,
        storeName: 'Phở Việt',
        paperSize: 'k80',
      }),
    );
    expect(htmlFinal).toContain('data-paper-size="k80"');
    expect(htmlFinal).toContain('HÓA ĐƠN THANH TOÁN');
    expect(htmlFinal).toContain('Chuyển khoản');

    const settingsHtml = renderToStaticMarkup(
      React.createElement(ReceiptPrintSettingsCard),
    );
    expect(settingsHtml).toContain('In hóa đơn nhiệt (K80 / K58)');
    expect(settingsHtml).toContain('K80 (80mm)');
    expect(settingsHtml).toContain('K58 (58mm)');
    expect(settingsHtml).toMatch(/id="receipt-print-settings-section"[^>]*class="[^"]*hidden md:block/);
  });

  it('10. Bàn mở phiên trống (orderCount = 0) không render số 0 lạc trên header', () => {
    const emptyBill = makeBill({
      session: {
        ...makeBill().session,
        status: 'open',
        orderCount: 0,
        totalVnd: 0,
      },
      orders: [],
      totalVnd: 0,
      canSettle: false,
    });
    const html = renderToStaticMarkup(
      React.createElement(TableBillSettlementSheet, {
        table: {
          id: emptyBill.table.id,
          label: 'Bàn 01',
          active: true,
          updatedAt: '2026-11-25T12:00:00Z',
          qr: null,
          session: emptyBill.session,
        },
        bill: emptyBill,
        isOpen: true,
        onClose: vi.fn(),
        onRefreshBill: vi.fn(),
      }),
    );

    expect(html).toContain('Bàn chưa có đơn hàng');
    expect(html).not.toContain('>0<');
  });
});
