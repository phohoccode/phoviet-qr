'use client';

import React from 'react';
import { formatVndPrice } from '@/lib/format/currency';
import type {
  PrintableReceiptData,
  ReceiptPaperSize,
} from './receipt-view-model';

export interface TableReceiptPrintViewProps {
  receipt: PrintableReceiptData | null;
  storeName?: string;
  receiptFooter?: string | null;
  paperSize?: ReceiptPaperSize;
}

function formatReceiptDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Mẫu hóa đơn / phiếu tạm tính tối ưu cho máy in nhiệt K80 (80mm) và K58 (58mm).
 * Ẩn trên màn hình, chỉ hiển thị cô lập trong #receipt-printable-area khi gọi window.print().
 */
export const TableReceiptPrintView: React.FC<TableReceiptPrintViewProps> = ({
  receipt,
  storeName = 'PHỞ VIỆT',
  receiptFooter,
  paperSize = 'k80',
}) => {
  if (!receipt) return null;

  const isK58 = paperSize === 'k58';
  const formattedTime = formatReceiptDateTime(receipt.printedAtIso);
  const paymentMethodLabel =
    receipt.kind === 'provisional'
      ? 'Chưa thanh toán (Tạm tính)'
      : receipt.paymentMethod === 'bank_transfer'
        ? 'Chuyển khoản'
        : 'Tiền mặt';

  return (
    <section
      id="receipt-printable-area"
      data-paper-size={paperSize}
      aria-label={
        receipt.kind === 'provisional'
          ? 'Mẫu in phiếu tạm tính'
          : 'Mẫu in hóa đơn thanh toán'
      }
      className={`hidden bg-white text-black font-sans ${
        isK58 ? 'text-[10px] leading-snug' : 'text-[11px] leading-snug'
      }`}
    >
      {/* 1. Header tên quán & tiêu đề phiếu */}
      <div className="text-center pb-1.5 border-b border-dashed border-black">
        <p
          className={`font-bold uppercase tracking-wide ${
            isK58 ? 'text-[11px]' : 'text-xs'
          }`}
        >
          {storeName}
        </p>
        <h2
          className={`mt-0.5 font-extrabold uppercase ${
            isK58 ? 'text-xs' : 'text-sm'
          }`}
        >
          {receipt.kind === 'provisional'
            ? 'PHIẾU TẠM TÍNH'
            : 'HÓA ĐƠN THANH TOÁN'}
        </h2>
      </div>

      {/* 2. Thông tin bàn, mã phiên & thời gian */}
      <div className="py-1.5 border-b border-dashed border-black space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <span>Bàn:</span>
          <span className="font-bold">{receipt.tableLabel}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Mã phiên:</span>
          <span className="font-mono font-semibold">{receipt.sessionCode}</span>
        </div>
        {formattedTime && (
          <div className="flex items-center justify-between gap-2">
            <span>Thời gian:</span>
            <span className="tabular-nums">{formattedTime}</span>
          </div>
        )}
      </div>

      {/* 3. Danh sách món đã gộp số lượng */}
      <div className="py-1.5 border-b border-dashed border-black">
        <div className="flex items-center justify-between font-bold pb-1 mb-1 border-b border-black/30">
          <span className="flex-1">Món</span>
          <span className="w-7 text-center">SL</span>
          <span className="w-16 text-right">T.Tiền</span>
        </div>

        <div className="space-y-1">
          {receipt.lines.map((line) => (
            <div key={line.key}>
              <div className="flex items-start justify-between gap-1">
                <span className="flex-1 font-semibold break-words">
                  {line.name}
                  {line.variantName ? ` (${line.variantName})` : ''}
                </span>
                <span className="w-7 text-center font-bold tabular-nums shrink-0">
                  {line.quantity}
                </span>
                <span className="w-16 text-right font-semibold tabular-nums shrink-0">
                  {formatVndPrice(line.lineTotalVnd)}
                </span>
              </div>
              {(line.optionsSummary || line.quantity > 1) && (
                <div className="text-[9.5px] text-black/80 pl-1">
                  {line.optionsSummary && <span>{line.optionsSummary}</span>}
                  {line.optionsSummary && line.quantity > 1 && <span> · </span>}
                  {line.quantity > 1 && (
                    <span className="tabular-nums">
                      Đơn giá: {formatVndPrice(line.unitPriceVnd)}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 4. Tổng tiền & phương thức thanh toán */}
      <div className="py-1.5 border-b border-dashed border-black space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span>Tổng số món:</span>
          <span className="font-semibold tabular-nums">
            {receipt.totalItemCount}
          </span>
        </div>
        <div
          className={`flex items-center justify-between font-extrabold ${
            isK58 ? 'text-xs' : 'text-sm'
          }`}
        >
          <span>TỔNG TIỀN:</span>
          <span className="tabular-nums">{formatVndPrice(receipt.totalVnd)}</span>
        </div>
        <div className="flex items-center justify-between pt-0.5">
          <span>Thanh toán:</span>
          <span className="font-bold">{paymentMethodLabel}</span>
        </div>
      </div>

      {/* 5. Footer cảm ơn */}
      <div className="pt-1.5 text-center text-[10px] space-y-0.5">
        {receipt.kind === 'provisional' ? (
          <p className="font-semibold">
            Vui lòng kiểm tra món trước khi thanh toán.
          </p>
        ) : (
          <p className="font-semibold">
            {receiptFooter || 'Cảm ơn quý khách & hẹn gặp lại!'}
          </p>
        )}
      </div>
    </section>
  );
};
