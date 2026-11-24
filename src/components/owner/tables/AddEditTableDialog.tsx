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
        className={`w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl border border-[#E9ECEA] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          isClosing
            ? 'animate-sheet-slide-down sm:animate-dialog-card-out'
            : 'animate-sheet-slide-up sm:animate-dialog-card-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#E9ECEA] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
              {mode === 'create' ? (
                <Plus className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Edit2 className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3
                id="table-dialog-title"
                className="text-base font-bold text-[#1D2522]"
              >
                {mode === 'create' ? 'Thêm bàn mới' : 'Chỉnh sửa nhãn bàn'}
              </h3>
              <p className="text-xs text-[#727B77]">
                {mode === 'create'
                  ? 'Tạo bàn phục vụ mới và tự động kích hoạt mã QR tương ứng'
                  : `Đổi tên cho ${tableToEdit?.label || 'bàn'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="p-2 rounded-xl text-[#727B77] hover:bg-[#F7F8F7] hover:text-[#1D2522] transition-colors"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Nội dung khi đã tạo thành công */}
        {successResult ? (
          <div className="p-5 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
            </div>
            <div>
              <h4 className="text-base font-bold text-[#1D2522]">
                Đã tạo thành công {successResult.table.label}
              </h4>
              <p className="text-xs text-[#727B77] mt-1">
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
                className="flex-1 h-9 px-4 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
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
                className="h-9 px-4 rounded-lg border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D2522] transition-colors"
              >
                Hoàn tất
              </button>
            </div>
          </div>
        ) : (
          /* Form Thêm/Sửa */
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {formError && (
              <div
                role="alert"
                className="p-3 bg-[#FEF3F2] border border-[#FECDCA] rounded-xl text-xs text-[#912018] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="table-label-input"
                className="block text-xs font-bold text-[#1D2522]"
              >
                Tên / Nhãn bàn <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="table-label-input"
                type="text"
                value={label}
                onChange={(e) => handleLabelChange(e.target.value)}
                placeholder="VD: Bàn 01, Bàn 02, Sân thượng 03..."
                maxLength={80}
                disabled={isSubmitting}
                className={`w-full h-9 px-3 rounded-lg border text-sm text-[#1D2522] placeholder:text-[#A0A8A5] bg-[#F7F8F7] focus:bg-white focus:outline-none focus:ring-2 transition-all ${
                  fieldError
                    ? 'border-[#FDA29B] focus:ring-[#FDA29B] bg-[#FEF3F2]/40'
                    : 'border-[#E9ECEA] focus:ring-[#35977D]'
                }`}
              />
              {fieldError ? (
                <p className="text-xs text-[#B42318] font-medium flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldError}</span>
                </p>
              ) : (
                <p className="text-[11px] text-[#727B77]">
                  Tên hiển thị để phục vụ và phân biệt vị trí bàn (1–80 ký tự).
                </p>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E9ECEA]">
              <button
                type="button"
                onClick={handleAnimatedClose}
                disabled={isSubmitting}
                className="h-9 px-3.5 rounded-lg border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D2522] transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !label.trim()}
                className={`h-9 px-4 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all shadow-sm ${
                  isSubmitting || !label.trim()
                    ? 'bg-[#A0A8A5] cursor-not-allowed'
                    : 'bg-[#1D725E] hover:bg-[#165B4B] active:scale-95'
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
