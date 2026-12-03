"use client";

import React, { useCallback, useState } from "react";
import { useTakeawayQr } from "./use-takeaway-qr";
import { useQrOutput } from "../qr/use-qr-output";
import {
  Download,
  Printer,
  Copy,
  Check,
  CreditCard,
  RefreshCw,
  Plus,
  Loader2,
  ChevronDown,
  QrCode,
} from "lucide-react";
import type { AdminStorePayosConfigSummary } from "@/types/contracts/admin";
import type { OwnerQrCode } from "@/types/contracts/table-qr";
import { fetchOwnerPayosStatus } from "@/features/owner/api-client";
import { QrCodeView } from "../qr/QrCodeView";
import { PrintQrVoucher } from "../qr/PrintQrVoucher";
import { TakeawayQrSkeleton } from "../OwnerTabSkeletons";
import { publicQrUrl } from "../qr/qr-view-model";
import { SettingsSection } from "./SettingsFlatLayout";
import { Badge } from "@/components/ui";

export interface TakeawayQrCardProps {
  storeName?: string;
  qrCode: OwnerQrCode | null;
  loadState: "loading" | "ready" | "error";
  payosStatus?: AdminStorePayosConfigSummary | null;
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
  storeName = "ĐẶT MÓN QR",
  qrCode: currentQr,
  loadState,
  payosStatus: initialPayosStatus,
  onReloadQr,
  onQrUpdated,
  className = "",
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [livePayosStatus, setLivePayosStatus] = useState<
    AdminStorePayosConfigSummary | null | undefined
  >(initialPayosStatus);
  const [isCheckingPayos, setIsCheckingPayos] = useState(false);
  const {
    isCreating,
    isRotating,
    showRotateConfirm,
    setShowRotateConfirm,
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

  const handleRefreshPayos = useCallback(async () => {
    if (isCheckingPayos) return;
    setIsCheckingPayos(true);
    try {
      const latest = await fetchOwnerPayosStatus();
      setLivePayosStatus(latest);
    } catch {
      // keep existing status silently
    } finally {
      setIsCheckingPayos(false);
    }
  }, [isCheckingPayos]);

  const payosNeedsAttention =
    livePayosStatus !== undefined && !livePayosStatus?.configured;

  const semanticBorderClass =
    loadState === "error" ||
    (loadState === "ready" && (!currentQr || !currentQr.active)) ||
    payosNeedsAttention
      ? "xl:!border-amber-300"
      : "";

  return (
    <SettingsSection
      id="takeaway-qr-section"
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <QrCode
            className="w-4 h-4 text-[#1D725E] shrink-0"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-slate-900 tracking-tight">
            Mã QR mua mang đi tại quầy
          </h3>
        </div>
      }
      description="Khách quét mã này tại quầy để mở thực đơn và đặt món mang về không cần mã phiên bàn."
      className={`${className} ${semanticBorderClass}`.trim()}
      headerAction={
        currentQr && (
          <Badge
            variant={currentQr.active ? "brand" : "neutral"}
            size="md"
          >
            {currentQr.active ? "Đang hoạt động" : "Đã vô hiệu"}
          </Badge>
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
        {!fullPublicUrl && loadState === "loading" ? (
          <TakeawayQrSkeleton />
        ) : !fullPublicUrl && loadState === "error" ? (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex flex-wrap items-center justify-between gap-2"
          >
            <span>Không thể tải thông tin mã QR mang đi từ hệ thống.</span>
            <button
              type="button"
              onClick={() => void onReloadQr()}
              className="font-semibold hover:underline"
            >
              Thử lại
            </button>
          </div>
        ) : !currentQr ? (
          <div className="p-6 bg-slate-50 rounded-xl text-center space-y-3">
            <p className="text-xs text-slate-500">
              Quán chưa tạo mã QR dùng chung cho khách đặt mang đi tại quầy.
            </p>
            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateTakeawayQr}
              className="h-9 px-4 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-none"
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
          <div className="p-6 bg-rose-50 rounded-xl text-center space-y-3">
            <p className="text-xs font-semibold text-rose-700">
              Mã QR mang đi hiện tại đã ngừng hoạt động hoặc bị thu hồi.
            </p>
            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateTakeawayQr}
              className="h-9 px-4 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-none"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tạo lại mã QR mang đi</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* THÔNG TIN & PREVIEW PHẲNG */}
            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-slate-50">
              <QrCodeView
                value={fullPublicUrl}
                size={140}
                margin={3}
                fgColor="#0F172A"
                bgColor="#FFFFFF"
                className="shrink-0 bg-white p-2 rounded-xl border border-slate-200"
              />

              <div className="flex-1 w-full min-w-0 space-y-2.5">
                <div>
                  <span className="text-[11px] font-bold text-[#35977D] uppercase tracking-wider block">
                    {storeName}
                  </span>
                  <p className="text-sm font-semibold text-slate-900">
                    Điểm quét đặt món Mang đi (Tại quầy)
                  </p>
                </div>

                <div className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 text-xs min-w-0 overflow-hidden">
                  <span className="font-mono text-slate-700 truncate select-all flex-1 min-w-0">
                    {fullPublicUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="shrink-0 min-h-9 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 text-[#35977D] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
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

                <p className="text-xs font-normal text-slate-500">
                  Mã này dẫn trực tiếp vào chế độ Mang đi. Khách không cần mã phiên
                  bàn.
                </p>
              </div>
            </div>

            {/* BỘ NÚT TẢI & IN PHẲNG */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="min-w-0 h-10 px-2 sm:px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                <span className="truncate">Tải SVG</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="min-w-0 h-10 px-2 sm:px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                <span className="truncate">Tải PNG</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="min-w-0 h-10 px-2 sm:px-3 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer shadow-none"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{isPrinting ? "Đang mở in..." : "In phiếu"}</span>
              </button>
            </div>

            {/* TÙY CHỌN NÂNG CAO ĐỔI MÃ QR */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="min-h-9 py-2 flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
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
                <div className="mt-2.5 p-3 bg-rose-50/50 border border-rose-200 rounded-xl space-y-2">
                  <p className="text-[11px] text-rose-600">
                    Đổi mã QR sẽ làm mất hiệu lực của toàn bộ phiếu in quầy trước
                    đó.
                  </p>

                  {!showRotateConfirm ? (
                    <button
                      type="button"
                      onClick={() => setShowRotateConfirm(true)}
                      className="h-9 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Đổi mã QR mang đi</span>
                    </button>
                  ) : (
                    <div className="p-3 bg-white rounded-lg border border-rose-300 space-y-2">
                      <p className="text-xs font-bold text-rose-700">
                        Bạn chắc chắn muốn đổi mã QR quầy?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRotateConfirm(false)}
                          disabled={isRotating}
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={handleRotateTakeawayQr}
                          disabled={isRotating}
                          className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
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

        {/* TRẠNG THÁI CỔNG VIETQR MANG ĐI (PAYOS) GỌN NHẸ */}
        {livePayosStatus !== undefined && (
          <div
            data-testid="takeaway-payos-status"
            className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2.5 flex-wrap"
          >
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <CreditCard
                className="w-4 h-4 text-[#1D725E] shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-slate-800">
                Cổng VietQR Mang đi (PayOS)
              </span>
              <Badge
                variant={livePayosStatus?.configured ? "brand" : "neutral"}
                size="sm"
              >
                {livePayosStatus?.configured
                  ? "Đang hoạt động"
                  : livePayosStatus?.hasDbRecord && !livePayosStatus.enabled
                    ? "Đang tạm tắt"
                    : "Chưa cấu hình"}
              </Badge>
              <span className="text-[11px] text-slate-500">
                {livePayosStatus?.accountNumberMasked
                  ? `TK ${livePayosStatus.accountNumberMasked}`
                  : "Liên hệ quản trị viên để cấu hình"}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRefreshPayos}
              disabled={isCheckingPayos}
              aria-label="Kiểm tra trạng thái cổng PayOS"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-semibold bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 transition-colors disabled:opacity-60 cursor-pointer shrink-0"
            >
              <RefreshCw
                className={`w-3 h-3 text-[#35977D] ${
                  isCheckingPayos ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              <span>{isCheckingPayos ? "Đang kiểm tra..." : "Kiểm tra"}</span>
            </button>
          </div>
        )}
      </SettingsSection>
  );
};
