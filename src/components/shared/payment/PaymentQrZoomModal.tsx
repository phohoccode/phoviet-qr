"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import { X, Download, Loader2 } from "lucide-react";
import { findVietQrBank, type VietQrBankOption } from "@/lib/qr/vietqr";
import { BankLogo } from "./BankLogo";

export interface PaymentQrZoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  qrImageSrc: string;
  formattedAmount: string;
  bank?: VietQrBankOption | null;
  bankName?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  reference?: string | null;
  onDownload?: () => void;
  isDownloading?: boolean;
}

/**
 * PaymentQrZoomModal — Chế độ xem mã QR toàn màn hình với độ tương phản cao,
 * tối ưu cho thiết bị khác quét trực tiếp hoặc chụp màn hình.
 */
export const PaymentQrZoomModal: React.FC<PaymentQrZoomModalProps> = ({
  isOpen,
  onClose,
  qrImageSrc,
  formattedAmount,
  bank,
  bankName,
  accountNumber,
  accountName,
  reference,
  onDownload,
  isDownloading = false,
}) => {
  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const resolvedBank = bank ?? findVietQrBank({ name: bankName });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-white sm:bg-slate-950/75 flex items-center justify-center sm:p-4 animate-dialog-backdrop-in motion-reduce:animate-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vietqr-zoom-title"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-w-md bg-white sm:rounded-3xl sm:border sm:border-[#E9ECEA] sm:shadow-xl flex flex-col justify-between p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] animate-dialog-card-in motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="vietqr-zoom-title"
              className="text-base font-bold text-[#1D2522]"
            >
              Mã VietQR thanh toán
            </h2>
            <p className="text-xs text-[#55605C] mt-0.5">
              Đưa mã vào camera ứng dụng ngân hàng để quét
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] active:scale-[0.97] text-[#1D2522] flex items-center justify-center transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Đóng chế độ phóng to mã QR"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center py-6 text-center space-y-4">
          <div className="space-y-1">
            <span className="text-xs font-medium text-[#55605C] block">
              Số tiền thanh toán
            </span>
            <span className="text-3xl font-extrabold text-[#1D725E] tracking-tight tabular-nums block">
              {formattedAmount}
            </span>
          </div>

          <div className="w-64 h-64 min-[360px]:w-72 min-[360px]:h-72 sm:w-80 sm:h-80 bg-white rounded-2xl flex items-center justify-center">
            <Image
              unoptimized
              src={qrImageSrc}
              alt="Mã VietQR thanh toán phóng to"
              width={320}
              height={320}
              className="w-full h-full object-contain select-none"
            />
          </div>

          {(bankName || accountNumber || accountName || reference) && (
            <div className="w-full max-w-xs rounded-2xl bg-[#F7F8F7] border border-[#E9ECEA] px-3.5 py-2.5 text-xs space-y-1">
              {bankName && (
                <div className="text-[#55605C] flex items-center justify-center gap-1.5 flex-wrap">
                  <span>Ngân hàng:</span>
                  {resolvedBank ? (
                    <BankLogo
                      bank={resolvedBank}
                      bankName={bankName}
                      alt={bankName}
                      size="sm"
                    />
                  ) : (
                    <strong className="text-[#1D2522] font-semibold">
                      {bankName}
                    </strong>
                  )}
                </div>
              )}
              {accountNumber && (
                <p className="text-[#55605C] tabular-nums">
                  STK:{" "}
                  <strong className="text-[#1D2522] font-mono font-bold">
                    {accountNumber}
                  </strong>
                </p>
              )}
              {accountName && (
                <p className="text-[#55605C]">
                  Chủ TK:{" "}
                  <strong className="text-[#1D2522] font-semibold">
                    {accountName}
                  </strong>
                </p>
              )}
              {reference && (
                <p className="text-[#55605C]">
                  Nội dung:{" "}
                  <strong className="text-[#1D2522] font-mono font-bold">
                    {reference}
                  </strong>
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {onDownload && (
            <button
              type="button"
              disabled={isDownloading}
              onClick={onDownload}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#E8F4F0] hover:bg-[#D5ECE4] active:scale-[0.98] border border-[#C6E7DC] text-[#1D725E] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isDownloading ? "Đang lưu..." : "Lưu mã QR"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.98] text-white text-xs sm:text-sm font-bold flex items-center justify-center transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
