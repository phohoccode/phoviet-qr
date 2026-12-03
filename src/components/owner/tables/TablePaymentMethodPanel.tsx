'use client';

import React, { useMemo, useState } from 'react';
import { Banknote, Building2, Check, Copy, QrCode, Settings } from 'lucide-react';
import type { TablePaymentMethod } from '../../customer/bill/types';
import type { StoreBankTransferSettingsView } from '@/lib/validations/bank-transfer-settings';
import { QrCodeView } from '../qr/QrCodeView';
import { Input } from '@/components/ui';
import {
  buildTableTransferReference,
  buildVietQrPayload,
} from '@/lib/qr/vietqr';
import {
  computeCashChange,
  getCashDenominationSuggestions,
  parseCashInputVnd,
} from './table-cash-suggestions';

export interface TablePaymentMethodPanelProps {
  selectedMethod: TablePaymentMethod;
  onSelectMethod: (method: TablePaymentMethod) => void;
  totalVnd: number;
  formattedTotal: string;
  tableLabel: string;
  sessionId: string;
  bankTransferSettings?: StoreBankTransferSettingsView | null;
  onNavigateToSettings?: () => void;
  onCloseSheet?: () => void;
}

/**
 * Hiển thị bộ chọn phương thức Tiền mặt / Chuyển khoản với công cụ hỗ trợ riêng cho từng tab:
 * - Tiền mặt: chip gợi ý nhanh + tự tính tiền thối lại (tùy chọn).
 * - Chuyển khoản: tự sinh mã VietQR chuẩn EMVCo theo hóa đơn bàn + thông tin đối chiếu số dư.
 */
export const TablePaymentMethodPanel: React.FC<TablePaymentMethodPanelProps> = ({
  selectedMethod,
  onSelectMethod,
  totalVnd,
  formattedTotal,
  tableLabel,
  sessionId,
  bankTransferSettings,
  onNavigateToSettings,
  onCloseSheet,
}) => {
  const [cashTenderedInput, setCashTenderedInput] = useState('');
  const [copiedField, setCopiedField] = useState<'account' | 'note' | null>(null);

  const cashSuggestions = useMemo(
    () => getCashDenominationSuggestions(totalVnd),
    [totalVnd],
  );
  const tenderedVnd = useMemo(
    () => parseCashInputVnd(cashTenderedInput),
    [cashTenderedInput],
  );
  const cashSummary = useMemo(
    () => computeCashChange(totalVnd, tenderedVnd),
    [totalVnd, tenderedVnd],
  );

  const transferReference = useMemo(
    () => buildTableTransferReference(tableLabel, sessionId),
    [tableLabel, sessionId],
  );

  const vietQrPayload = useMemo(() => {
    if (
      !bankTransferSettings?.configured ||
      !bankTransferSettings.bankBin ||
      !bankTransferSettings.accountNumber
    ) {
      return null;
    }
    try {
      return buildVietQrPayload({
        bankBin: bankTransferSettings.bankBin,
        accountNumber: bankTransferSettings.accountNumber,
        amountVnd: totalVnd,
        description: transferReference,
      });
    } catch {
      return null;
    }
  }, [bankTransferSettings, totalVnd, transferReference]);

  const handleCopy = async (field: 'account' | 'note', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // ignore clipboard errors in unsupported contexts
    }
  };

  return (
    <div className="pt-3 border-t border-slate-200/70 space-y-3">
      <span className="text-xs font-semibold text-slate-900 block">
        Phương thức thanh toán đã nhận:
      </span>

      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Phương thức thanh toán">
        <button
          type="button"
          role="tab"
          aria-selected={selectedMethod === 'cash'}
          onClick={() => onSelectMethod('cash')}
          className={`h-11 rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
            selectedMethod === 'cash'
              ? 'bg-[#E8F4F0]/60 border-[#35977D] text-[#35977D] shadow-none'
              : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
          }`}
        >
          <Banknote className="w-4 h-4" aria-hidden="true" />
          <span>Tiền mặt</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={selectedMethod === 'bank_transfer'}
          onClick={() => onSelectMethod('bank_transfer')}
          className={`h-11 rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
            selectedMethod === 'bank_transfer'
              ? 'bg-[#E8F4F0]/60 border-[#35977D] text-[#35977D] shadow-none'
              : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
          }`}
        >
          <Building2 className="w-4 h-4" aria-hidden="true" />
          <span>Chuyển khoản</span>
        </button>
      </div>

      {selectedMethod === 'cash' ? (
        <div
          role="tabpanel"
          aria-label="Tính nhanh tiền mặt"
          className="space-y-2.5 pt-3 border-t border-slate-200/70"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700">
              Tiền khách đưa (tùy chọn tính tiền thối)
            </span>
            {cashTenderedInput && (
              <button
                type="button"
                onClick={() => setCashTenderedInput('')}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
              >
                Xóa
              </button>
            )}
          </div>

          {cashSuggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {cashSuggestions.map((chip) => {
                const isSelected = tenderedVnd === chip.amountVnd;
                return (
                  <button
                    key={chip.label + chip.amountVnd}
                    type="button"
                    onClick={() => setCashTenderedInput(String(chip.amountVnd))}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                      isSelected
                        ? 'bg-[#35977D] border-[#35977D] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#35977D]/50 hover:text-[#35977D]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1 min-w-0">
              <label
                htmlFor="cash-tendered-input"
                className="text-[11px] font-medium text-slate-500 block"
              >
                Khách đưa
              </label>
              <Input
                id="cash-tendered-input"
                controlSize="lg"
                type="text"
                inputMode="numeric"
                value={tenderedVnd !== null ? tenderedVnd.toLocaleString('vi-VN') : ''}
                onChange={(e) => setCashTenderedInput(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="0"
                aria-label="Tiền khách đưa"
                rightIcon={<span className="text-xs font-semibold text-slate-400">đ</span>}
                className="font-bold tabular-nums bg-white"
              />
            </div>

            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-medium text-slate-500 block">
                {cashSummary && !cashSummary.isSufficient ? 'Còn thiếu' : 'Tiền thối lại'}
              </span>
              <div
                aria-live="polite"
                className={`h-11 px-4 rounded-xl border flex items-center justify-between text-base font-bold tabular-nums transition-colors ${
                  !cashSummary
                    ? 'bg-white border-slate-200 text-slate-400'
                    : cashSummary.isSufficient
                      ? 'bg-[#E8F4F0] border-[#C6E7DC] text-[#1D725E]'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <span className="truncate">
                  {cashSummary
                    ? (cashSummary.isSufficient
                        ? cashSummary.changeVnd
                        : cashSummary.shortageVnd
                      ).toLocaleString('vi-VN')
                    : '0'}
                </span>
                <span className="text-xs font-semibold ml-1.5 shrink-0 opacity-75">đ</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-snug">
            * Không bắt buộc nhập. Kiểm tra đã nhận đủ tiền mặt trước khi bấm xác nhận.
          </p>
        </div>
      ) : (
        <div
          role="tabpanel"
          aria-label="Thông tin chuyển khoản VietQR"
          className="space-y-2.5 pt-3 border-t border-slate-200/70"
        >
          {vietQrPayload && bankTransferSettings ? (
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-3">
              <div className="shrink-0">
                <QrCodeView
                  value={vietQrPayload}
                  size={140}
                  margin={2}
                  alt={`Mã VietQR chuyển khoản ${formattedTotal} cho ${tableLabel}`}
                />
              </div>

              <div className="flex-1 w-full min-w-0 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Ngân hàng</span>
                  <span className="font-semibold text-slate-900 text-right truncate">
                    {bankTransferSettings.bankName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Số tài khoản</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('account', bankTransferSettings.accountNumber ?? '')
                    }
                    className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 hover:text-[#35977D]"
                    title="Sao chép số tài khoản"
                  >
                    <span>{bankTransferSettings.accountNumber}</span>
                    {copiedField === 'account' ? (
                      <Check className="w-3.5 h-3.5 text-[#35977D]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {bankTransferSettings.accountName && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Chủ tài khoản</span>
                    <span className="font-semibold text-slate-900 text-right truncate">
                      {bankTransferSettings.accountName}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Số tiền</span>
                  <span className="font-bold text-[#35977D] tabular-nums">
                    {formattedTotal}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                  <span className="text-slate-500 shrink-0">Nội dung chuyển khoản</span>
                  <button
                    type="button"
                    onClick={() => handleCopy('note', transferReference)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-800 hover:text-[#35977D] truncate"
                    title="Sao chép nội dung chuyển khoản"
                  >
                    <span className="truncate">{transferReference}</span>
                    {copiedField === 'note' ? (
                      <Check className="w-3.5 h-3.5 text-[#35977D] shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-[#35977D] flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-slate-900">
                    Chưa cấu hình tài khoản ngân hàng nhận VietQR
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                    Số tiền cần chuyển:{' '}
                    <strong className="text-slate-900 tabular-nums">{formattedTotal}</strong> ·
                    Nội dung: <span className="font-mono">{transferReference}</span>
                  </p>
                </div>
              </div>

              {onNavigateToSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onCloseSheet?.();
                    onNavigateToSettings();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#35977D] hover:underline"
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Nhập số tài khoản trong Cài đặt để tạo mã QR tự động</span>
                </button>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-snug">
            * Kiểm tra kỹ giao dịch đúng {formattedTotal} trên ứng dụng ngân hàng trước khi xác nhận.
          </p>
        </div>
      )}
    </div>
  );
};
