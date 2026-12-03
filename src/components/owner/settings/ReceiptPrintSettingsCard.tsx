'use client';

import React from 'react';
import { Printer } from 'lucide-react';
import { Badge } from '@/components/ui';
import { iosToast } from '@/components/ui/Toast';
import { SettingsRow, SettingsSection } from './SettingsFlatLayout';
import { useReceiptPrintSettings } from '../tables/use-receipt-print-settings';
import type { ReceiptPaperSize } from '../tables/receipt-view-model';

/**
 * Thiết lập in hóa đơn nhiệt (khổ K80 / K58 và tùy chọn tự động in sau khi thu tiền).
 */
export const ReceiptPrintSettingsCard: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  const { settings, setAutoPrintAfterSettle, setPaperSize } =
    useReceiptPrintSettings();

  const handleToggleAutoPrint = () => {
    const next = !settings.autoPrintAfterSettle;
    setAutoPrintAfterSettle(next);
    iosToast.info(
      next
        ? 'Đã bật tự động in hóa đơn sau khi xác nhận thu tiền'
        : 'Đã tắt tự động in sau thu tiền (vẫn in thủ công được khi cần)',
    );
  };

  const handleSelectPaper = (size: ReceiptPaperSize) => {
    if (settings.paperSize === size) return;
    setPaperSize(size);
    iosToast.info(`Đã chuyển khổ giấy in hóa đơn sang ${size.toUpperCase()}`);
  };

  return (
    <SettingsSection
      id="receipt-print-settings-section"
      className={`hidden md:block ${className}`.trim()}
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <Printer
            className="w-4 h-4 text-[#1D725E] shrink-0"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-slate-900 tracking-tight">
            In hóa đơn nhiệt (K80 / K58)
          </h3>
          <Badge variant="brand" size="sm">
            {settings.paperSize.toUpperCase()}
          </Badge>
        </div>
      }
      description="Tùy chỉnh khổ giấy máy in nhiệt và thao tác in hóa đơn tự động ngay khi xác nhận thu tiền bàn."
    >
      <div className="divide-y divide-slate-100">
        <SettingsRow
          label="Khổ giấy máy in nhiệt"
          description="Chọn 80mm (K80) hoặc 58mm (K58) khớp với máy in hóa đơn tại quầy."
          control={
            <div
              className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/70 gap-1"
              role="group"
              aria-label="Khổ giấy máy in"
            >
              {(['k80', 'k58'] as const).map((size) => {
                const active = settings.paperSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectPaper(size)}
                    className={`h-9 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#35977D] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {size === 'k80' ? 'K80 (80mm)' : 'K58 (58mm)'}
                  </button>
                );
              })}
            </div>
          }
        />

        <SettingsRow
          label={
            <span className="inline-flex items-center gap-1.5">
              <Printer className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Tự động mở in hóa đơn sau khi xác nhận thu tiền</span>
            </span>
          }
          description="Khi tắt, hệ thống chỉ in khi bạn bấm nút In tạm tính hoặc In lại hóa đơn."
          control={
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoPrintAfterSettle}
              onClick={handleToggleAutoPrint}
              className="min-w-12 min-h-9 inline-flex items-center justify-center shrink-0 cursor-pointer rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
            >
              <span
                className={`relative inline-flex h-7 w-12 items-center rounded-full border-2 border-transparent transition-colors ${
                  settings.autoPrintAfterSettle ? 'bg-[#35977D]' : 'bg-slate-200'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-xs transform transition-transform ${
                    settings.autoPrintAfterSettle ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          }
        />
      </div>
    </SettingsSection>
  );
};
