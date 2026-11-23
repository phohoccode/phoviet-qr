"use client";

import React, { useState } from "react";
import { useTakeawayQr } from "./use-takeaway-qr";
import { useQrOutput } from "../qr/use-qr-output";
import {
  Download,
  Printer,
  Copy,
  Check,
  RefreshCw,
  Plus,
  AlertTriangle,
  Loader2,
  ChevronDown,
} from "lucide-react";
import type { OwnerQrCode } from "@/types/contracts/table-qr";
import { QrCodeView } from "../qr/QrCodeView";
import { PrintQrVoucher } from "../qr/PrintQrVoucher";
import { TakeawayQrSkeleton } from "../OwnerTabSkeletons";
import { publicQrUrl } from "../qr/qr-view-model";
import { SettingsSection } from "./SettingsFlatLayout";

export interface TakeawayQrCardProps {
  storeName?: string;
  qrCode: OwnerQrCode | null;
  loadState: "loading" | "ready" | "error";
  onReloadQr: () => Promise<void>;
  onQrUpdated: (qr: OwnerQrCode) => void;
  className?: string;
}

/**
 * TakeawayQrCard — Quản lý mã QR Mua mang đi tại quầy trong tab Cài đặt (Modern Flat UI).
 * - Flat layout: loại bỏ card bao quanh, card lồng card.
 * - Render QR từ publicUrl thật do server trả về (/q/[code]).
 * - Hỗ trợ Tải SVG/PNG, In phiếu A6/A7, Sao chép link, và Đổi mã an toàn.
 */
export const TakeawayQrCard: React.FC<TakeawayQrCardProps> = ({
  storeName = "PHỞ VIỆT QR",
  qrCode: currentQr,
  loadState,
  onReloadQr,
  onQrUpdated,
  className = "",
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const {
    isCreating,
    isRotating,
    errorMessage,
    showRotateConfirm,
    setShowRotateConfirm,
    justRotated,
    handleCreateTakeawayQr,
    handleRotateTakeawayQr,
  } = useTakeawayQr({ qrCode: currentQr, onReloadQr, onQrUpdated });
  const fullPublicUrl = publicQrUrl(currentQr);
  const {
    copiedLink,
    isPrinting,
    handleCopyLink,
    handleDownloadSvg,
    handleDownloadPng,
    handlePrint,
  } = useQrOutput(fullPublicUrl, "QR_Mang_Di_Tai_Quay");

  return (
    <SettingsSection
      id="takeaway-qr-section"
      title="Mã QR mua mang đi tại quầy"
      description="Khách quét mã này tại quầy để mở menu và đặt món mang về không cần mã phiên bàn."
      className={className}
      headerAction={
        currentQr && (
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
              currentQr.active
                ? "bg-[#E8F4F0] text-[#1D725E]"
                : "bg-[#F1F3F2] text-[#727B77]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                currentQr.active ? "bg-[#1D725E] animate-pulse" : "bg-[#727B77]"
              }`}
            />
            <span>{currentQr.active ? "Đang hoạt động" : "Đã vô hiệu"}</span>
          </span>
        )
      }
    >
      {/* VÙNG IN RIÊNG BIỆT CỦA QUẦY MANG ĐI (@media print) */}
      <div className="hidden print:block">
        <PrintQrVoucher
          type="takeaway"
          storeName={storeName}
          title="MUA MANG ĐI"
          publicUrl={fullPublicUrl}
          subtitle="Đặt món mang đi nhanh tại quầy thu ngân"
        />
      </div>
        {errorMessage && (
          <div
            role="alert"
            className="mb-4 p-3 bg-[#FEF3F2] border border-[#FECDCA] rounded-xl text-xs text-[#912018] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {justRotated && (
          <div
            role="alert"
            className="mb-4 p-3 bg-[#E8F4F0] border border-[#C6E7DC] rounded-xl text-xs text-[#165B4B] flex items-start gap-2"
          >
            <RefreshCw className="w-4 h-4 shrink-0 text-[#1D725E] mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Đã đổi mã QR quầy mới!</p>
              <p className="text-[11px] text-[#165B4B]/80 mt-0.5">
                Hãy in lại phiếu dán tại quầy để khách quét đúng địa chỉ mới nhất.
              </p>
            </div>
          </div>
        )}

        {!fullPublicUrl && loadState === "loading" ? (
          <TakeawayQrSkeleton />
        ) : !fullPublicUrl && loadState === "error" ? (
          <div
            role="alert"
            className="p-3 bg-[#FEF3F2] border border-[#FECDCA] rounded-xl text-xs text-[#912018] flex flex-wrap items-center justify-between gap-2"
          >
            <span>Không thể tải thông tin mã QR mang đi từ máy chủ.</span>
            <button
              type="button"
              onClick={() => void onReloadQr()}
              className="font-semibold hover:underline"
            >
              Thử lại
            </button>
          </div>
        ) : !currentQr ? (
          <div className="p-6 bg-[#F7F8F7] rounded-xl text-center space-y-3">
            <p className="text-xs text-[#727B77]">
              Quán chưa tạo mã QR dùng chung cho khách đặt mang đi tại quầy.
            </p>
            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateTakeawayQr}
              className="h-9 px-4 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isCreating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang tạo QR...</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tạo mã QR mang đi</span>
                </>
              )}
            </button>
          </div>
        ) : !fullPublicUrl ? (
          <div className="p-6 bg-[#FEF3F2] rounded-xl text-center space-y-3">
            <p className="text-xs font-semibold text-[#912018]">
              Mã QR mang đi hiện tại đã ngừng hoạt động hoặc bị thu hồi.
            </p>
            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateTakeawayQr}
              className="h-9 px-4 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tạo lại mã QR mang đi</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* THÔNG TIN & PREVIEW PHẲNG */}
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-[#F7F8F7]">
              <QrCodeView
                value={fullPublicUrl}
                size={130}
                margin={3}
                fgColor="#1D2522"
                bgColor="#FFFFFF"
                className="shrink-0 bg-white p-2 rounded-xl border border-[#E9ECEA]"
              />

              <div className="flex-1 w-full min-w-0 space-y-2.5">
                <div>
                  <span className="text-[11px] font-bold text-[#1D725E] uppercase tracking-wider block">
                    {storeName}
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-[#1D2522]">
                    Điểm quét đặt món Mang đi (Tại quầy)
                  </p>
                </div>

                <div className="flex items-center gap-2 p-2 bg-white rounded-lg border border-[#E9ECEA] text-xs min-w-0 overflow-hidden">
                  <span className="font-mono text-[#55605C] truncate select-all flex-1 min-w-0">
                    {fullPublicUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="shrink-0 px-2 py-1 rounded hover:bg-[#F7F8F7] text-[#1D725E] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="text-[11px]">Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="text-[11px]">Chép</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] text-[#727B77]">
                  Mã này dẫn trực tiếp vào chế độ Mang đi. Khách không cần mã phiên
                  bàn.
                </p>
              </div>
            </div>

            {/* BỘ NÚT TẢI & IN PHẲNG */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="h-9 px-3 rounded-lg border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-[#1D2522] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#35977D]" aria-hidden="true" />
                <span>Tải SVG</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="h-9 px-3 rounded-lg border border-[#E9ECEA] bg-white hover:bg-[#F7F8F7] text-[#1D2522] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#35977D]" aria-hidden="true" />
                <span>Tải PNG</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="h-9 px-3 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isPrinting ? "Đang mở in..." : "In phiếu"}</span>
              </button>
            </div>

            {/* TÙY CHỌN NÂNG CAO ĐỔI MÃ QR */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="py-1 flex items-center gap-1 text-xs font-semibold text-[#727B77] hover:text-[#1D2522] transition-colors cursor-pointer"
              >
                <span>Tùy chọn nâng cao (Đổi mã QR mang đi)</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    showAdvanced ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showAdvanced && (
                <div className="mt-2.5 p-3 bg-[#FEF3F2]/50 border border-[#FECDCA] rounded-xl space-y-2">
                  <p className="text-[11px] text-[#B42318]">
                    Đổi mã QR sẽ làm mất hiệu lực của toàn bộ phiếu in quầy trước
                    đó.
                  </p>

                  {!showRotateConfirm ? (
                    <button
                      type="button"
                      onClick={() => setShowRotateConfirm(true)}
                      className="h-8 px-3 rounded-lg border border-[#FECDCA] bg-white hover:bg-[#FEF3F2] text-[#B42318] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Đổi mã QR mang đi</span>
                    </button>
                  ) : (
                    <div className="p-3 bg-white rounded-lg border border-[#FDA29B] space-y-2">
                      <p className="text-xs font-bold text-[#912018]">
                        Bạn chắc chắn muốn đổi mã QR quầy?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRotateConfirm(false)}
                          disabled={isRotating}
                          className="h-7 px-3 rounded border border-[#E9ECEA] bg-[#F7F8F7] text-xs font-semibold text-[#1D2522] cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={handleRotateTakeawayQr}
                          disabled={isRotating}
                          className="h-7 px-3 rounded bg-[#B42318] hover:bg-[#912018] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {isRotating ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                              <span>Đang đổi...</span>
                            </>
                          ) : (
                            <span>Xác nhận</span>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </SettingsSection>
  );
};
