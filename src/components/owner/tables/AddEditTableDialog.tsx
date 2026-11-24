'use client';

import React from 'react';
import { useTableEditor } from './use-table-editor';
import { useScrollLock } from '@/hooks/use-scroll-lock';
import {
  X,
  Plus,
  Edit2,
  Loader2,
  AlertCircle,
  QrCode,
  CheckCircle2,
} from 'lucide-react';
import type { OwnerTable } from '@/types/contracts/table-qr';

export interface AddEditTableDialogProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  tableToEdit?: OwnerTable | null;
  onClose: () => void;
  onSuccess: (table: OwnerTable, createdQrPath?: string | null) => void;
  onViewQr?: (table: OwnerTable) => void;
}

/**
 * AddEditTableDialog — Modal thêm / sửa tên bàn.
 * - Desktop Dialog / Mobile responsive Sheet.
 * - Validation: không rỗng, 1-80 ký tự, hiển thị lỗi trùng nhãn tại field.
 * - Giữ nguyên form state khi lỗi mạng hoặc xung đột.
 * - Giữ nguyên requestId khi retry sau lỗi mạng cùng intent; tạo key mới khi đổi intent.
 * - Tự động reset toàn bộ state (successResult, label, error) khi mở lại hoặc đóng modal.
 */
export const AddEditTableDialog: React.FC<AddEditTableDialogProps> = ({
  isOpen,
  mode,
  tableToEdit,
  onClose,
  onSuccess,
  onViewQr,
}) => {
  useScrollLock(isOpen);

  const {
    label, setLabel, fieldError, formError, isSubmitting, successResult, setSuccessResult, isClosing,
    handleAnimatedClose, handleLabelChange, handleSubmit,
  } = useTableEditor({ isOpen, mode, tableToEdit, onClose, onSuccess });

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs ${
        isClosing ? 'animate-dialog-backdrop-out' : 'animate-dialog-backdrop-in'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-dialog-title"
      onClick={handleAnimatedClose}
    >
      <div
        className={`w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          isClosing
            ? 'animate-sheet-slide-down sm:animate-dialog-card-out'
            : 'animate-sheet-slide-up sm:animate-dialog-card-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F5F0] text-[#1B6B56] flex items-center justify-center shrink-0">
              {mode === 'create' ? (
                <Plus className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Edit2 className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3
                id="table-dialog-title"
                className="text-base font-semibold text-slate-900"
              >
                {mode === 'create' ? 'Thêm bàn mới' : 'Chỉnh sửa nhãn bàn'}
              </h3>
              <p className="text-xs font-normal text-slate-500 mt-0.5">
                {mode === 'create'
                  ? 'Tạo bàn phục vụ mới và tự động kích hoạt mã QR tương ứng'
                  : `Đổi tên cho ${tableToEdit?.label || 'bàn'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Nội dung khi đã tạo thành công */}
        {successResult ? (
          <div className="p-5 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#E8F5F0] text-[#1B6B56] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">
                Đã tạo thành công {successResult.table.label}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                Bàn mới đã được thêm vào hệ thống và sẵn sàng nhận khách.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => {
                  const table = successResult.table;
                  setSuccessResult(null);
                  setLabel('');
                  onClose();
                  onViewQr?.(table);
                }}
                className="flex-1 h-10 px-4 rounded-xl bg-[#1B6B56] hover:bg-[#145343] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-none"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>Xem mã QR</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSuccessResult(null);
                  setLabel('');
                  onClose();
                }}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition-colors"
              >
                Hoàn tất
              </button>
            </div>
          </div>
        ) : (
          /* Form Thêm/Sửa */
          <form onSubmit={handleSubmit} className="p-4 md:p-5 space-y-3.5">
            {formError && (
              <div
                role="alert"
                className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-600 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="table-label-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tên / Nhãn bàn <span className="text-rose-600">*</span>
              </label>
              <input
                id="table-label-input"
                type="text"
                value={label}
                onChange={(e) => handleLabelChange(e.target.value)}
                placeholder="VD: Bàn 01, Bàn 02, Sân thượng 03..."
                maxLength={80}
                disabled={isSubmitting}
                className={`w-full h-10 px-3.5 rounded-xl border text-base md:text-sm font-normal text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none transition-all ${
                  fieldError
                    ? 'border-rose-300 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/40'
                    : 'border-slate-200 focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15'
                }`}
              />
              {fieldError ? (
                <p className="text-xs text-rose-600 font-medium flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldError}</span>
                </p>
              ) : (
                <p className="text-xs font-normal text-slate-500 mt-1">
                  Tên hiển thị để phục vụ và phân biệt vị trí bàn (1–80 ký tự).
                </p>
              )}
            </div>

            <div className="pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-0 flex items-center justify-end gap-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={handleAnimatedClose}
                disabled={isSubmitting}
                className="h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !label.trim()}
                className={`h-11 px-5 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 transition-all shadow-none ${
                  isSubmitting || !label.trim()
                    ? 'bg-slate-300 cursor-not-allowed'
                    : 'bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.99]'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>{mode === 'create' ? 'Tạo bàn' : 'Lưu thay đổi'}</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
