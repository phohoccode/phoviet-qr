'use client';

import React, { useState } from 'react';
import { Building2, Check, Loader2, Trash2 } from 'lucide-react';
import { Badge, Input, Select } from '@/components/ui';
import { iosToast } from '@/components/ui/Toast';
import { SettingsSection } from './SettingsFlatLayout';
import { BankLogo } from '@/components/shared/payment/BankLogo';
import { findVietQrBankByBin, VIETQR_BANKS } from '@/lib/qr/vietqr';
import {
  MenuApiError,
  patchStoreBankTransferSettings,
} from '@/features/owner/api-client';
import type { StoreBankTransferSettingsView } from '@/lib/validations/bank-transfer-settings';

export interface StoreBankTransferCardProps {
  settings: StoreBankTransferSettingsView | null;
  onSaved?: (next: StoreBankTransferSettingsView) => void;
  className?: string;
}

/**
 * Cấu hình 1 lần tài khoản ngân hàng nhận chuyển khoản tại bàn để hệ thống
 * tự sinh mã VietQR chuẩn EMVCo theo từng hóa đơn.
 */
export const StoreBankTransferCard: React.FC<StoreBankTransferCardProps> = ({
  settings,
  onSaved,
  className = '',
}) => {
  const [prevSettingsRef, setPrevSettingsRef] = useState(settings);
  const [bankBin, setBankBin] = useState(settings?.bankBin ?? '');
  const [accountNumber, setAccountNumber] = useState(settings?.accountNumber ?? '');
  const [accountName, setAccountName] = useState(settings?.accountName ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  if (settings !== prevSettingsRef) {
    setPrevSettingsRef(settings);
    setBankBin(settings?.bankBin ?? '');
    setAccountNumber(settings?.accountNumber ?? '');
    setAccountName(settings?.accountName ?? '');
    setFieldError(null);
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanBin = bankBin.trim();
    const cleanAccount = accountNumber.replace(/\s+/g, '');
    const cleanName = accountName.trim();

    if (!/^[0-9]{6}$/.test(cleanBin)) {
      setFieldError('Vui lòng chọn ngân hàng nhận chuyển khoản.');
      return;
    }
    if (!/^[A-Za-z0-9]{4,32}$/.test(cleanAccount)) {
      setFieldError('Số tài khoản phải gồm 4 đến 32 ký tự chữ hoặc số.');
      return;
    }

    setFieldError(null);
    setIsSaving(true);
    try {
      const updated = await patchStoreBankTransferSettings({
        bankBin: cleanBin,
        accountNumber: cleanAccount,
        accountName: cleanName ? cleanName.toUpperCase() : null,
      });
      onSaved?.(updated);
      iosToast.success(
        'Đã lưu tài khoản ngân hàng',
        'Tab Chuyển khoản tại bàn sẽ tự động tạo mã VietQR theo từng hóa đơn.',
      );
    } catch (err: unknown) {
      const message =
        err instanceof MenuApiError
          ? err.error.message
          : 'Không thể lưu thông tin tài khoản ngân hàng. Vui lòng thử lại.';
      setFieldError(message);
      iosToast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async () => {
    if (isSaving) return;
    setFieldError(null);
    setIsSaving(true);
    try {
      const updated = await patchStoreBankTransferSettings({
        bankBin: null,
        accountNumber: null,
        accountName: null,
      });
      setBankBin('');
      setAccountNumber('');
      setAccountName('');
      onSaved?.(updated);
      iosToast.info('Đã gỡ cấu hình tài khoản ngân hàng nhận chuyển khoản.');
    } catch (err: unknown) {
      const message =
        err instanceof MenuApiError
          ? err.error.message
          : 'Không thể xóa cấu hình lúc này. Vui lòng thử lại.';
      iosToast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const isConfigured = Boolean(settings?.configured);
  const selectedBank = findVietQrBankByBin(bankBin);

  return (
    <SettingsSection
      id="store-bank-transfer-section"
      className={className}
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <Building2
            className="w-4 h-4 text-[#1D725E] shrink-0"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-slate-900 tracking-tight">
            Tài khoản ngân hàng (VietQR tại bàn)
          </h3>
          <Badge variant={isConfigured ? 'brand' : 'neutral'} size="sm">
            {isConfigured ? 'Đã cấu hình' : 'Chưa cấu hình'}
          </Badge>
        </div>
      }
      description="Nhập tài khoản ngân hàng của quán để tự động tạo mã VietQR khi thu tiền tại bàn."
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="store-bank-bin"
              className="text-xs font-semibold text-slate-800 block mb-1.5"
            >
              Ngân hàng <span className="text-rose-600">*</span>
            </label>
            <Select
              id="store-bank-bin"
              value={bankBin}
              onChange={(e) => {
                setBankBin(e.target.value);
                setFieldError(null);
              }}
              aria-label="Ngân hàng nhận chuyển khoản"
            >
              <option value="">-- Chọn ngân hàng --</option>
              {VIETQR_BANKS.map((bank) => (
                <option key={bank.bin} value={bank.bin}>
                  {bank.shortName}
                </option>
              ))}
            </Select>
            {selectedBank && (
              <div className="mt-1.5 flex items-center gap-2 min-w-0">
                <BankLogo bank={selectedBank} size="sm" />
                <span className="text-[11px] text-slate-500 truncate">
                  {selectedBank.name}
                </span>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="store-bank-account-number"
              className="text-xs font-semibold text-slate-800 block mb-1.5"
            >
              Số tài khoản <span className="text-rose-600">*</span>
            </label>
            <Input
              id="store-bank-account-number"
              type="text"
              inputMode="text"
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value);
                setFieldError(null);
              }}
              placeholder="Ví dụ: 190368889999"
              leftIcon={<Building2 className="w-4 h-4" aria-hidden="true" />}
              maxLength={32}
            />
          </div>

          <div>
            <label
              htmlFor="store-bank-account-name"
              className="text-xs font-semibold text-slate-800 block mb-1.5"
            >
              Tên chủ tài khoản
            </label>
            <Input
              id="store-bank-account-name"
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Ví dụ: NGUYEN VAN A"
              maxLength={120}
            />
          </div>
        </div>

        {fieldError && (
          <p role="alert" className="text-xs text-rose-600 font-medium">
            {fieldError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isSaving}
              className="h-10 px-4 rounded-xl text-xs font-bold bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lưu tài khoản</span>
                </>
              )}
            </button>

            {isConfigured && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleClear}
                className="h-10 px-3 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-slate-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa cấu hình</span>
              </button>
            )}
          </div>

          {isConfigured && settings && (
            <span className="text-xs text-slate-500">
              Đang dùng:{' '}
              <strong className="text-slate-800">
                {settings.bankName} · {settings.accountNumber}
              </strong>
              {settings.accountName ? ` (${settings.accountName})` : ''}
            </span>
          )}
        </div>
      </form>
    </SettingsSection>
  );
};
