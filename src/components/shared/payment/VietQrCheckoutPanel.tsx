"use client";

/**
 * VIETQR CHECKOUT PANEL — Component dùng chung cho thanh toán VietQR (Customer Takeaway & Owner Table Settlement)
 *
 * Thiết kế Flat UI theo chuẩn Mobile-first:
 * 1. Số tiền cần thanh toán nổi bật ngay phía trên (tabular-nums) + sao chép 1 chạm.
 * 2. Bộ đếm ngược cô lập trong <PaymentCountdown> (React.memo) khi có expiresAt.
 * 3. Mã QR lớn, sắc nét, giữ nguyên Quiet Zone chuẩn ISO (margin = 4), không bọc card lồng nhau.
 * 4. Thao tác nhanh: Phóng to toàn màn hình, Lưu ảnh QR (PNG), Chia sẻ (khi thiết bị hỗ trợ),
 *    và Mở trang thanh toán / app ngân hàng nếu có checkoutUrl.
 * 5. Thông tin ngân hàng, số tài khoản, chủ tài khoản và nội dung chuyển khoản dạng dải phẳng divide-y.
 */

import React, { useMemo, useState } from "react";
import Image from "next/image";
import {
  Copy,
  Check,
  Clock,
  QrCode as QrCodeIcon,
  ExternalLink,
  Download,
  Share2,
  Maximize2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { formatVndPrice } from "@/lib/format/currency";
import { findVietQrBank, parseVietQrPayload } from "@/lib/qr/vietqr";
import { BankLogo } from "./BankLogo";
import { PaymentCountdown } from "./PaymentCountdown";
import { PaymentQrZoomModal } from "./PaymentQrZoomModal";
import { paymentQrSvg } from "./payment-qr-view-model";
import { usePaymentQrActions } from "./use-payment-qr-presentation";

export interface VietQrCheckoutPanelProps {
  amountVnd: number;
  reference?: string | null;
  bankBin?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  qrPayload?: string | null;
  checkoutUrl?: string | null;
  expiresAt?: string | null;
  isExpired?: boolean;
  isOffline?: boolean;
  onExpired?: () => void;
  amountLabel?: string;
  noticeContent?: React.ReactNode;
  className?: string;
}

export const VietQrCheckoutPanel: React.FC<VietQrCheckoutPanelProps> = ({
  amountVnd,
  reference,
  bankBin,
  bankName,
  accountNumber,
  accountName,
  qrPayload,
  checkoutUrl,
  expiresAt,
  isExpired = false,
  isOffline = false,
  onExpired,
  amountLabel = "Số tiền thanh toán",
  noticeContent,
  className = "",
}) => {
  const [expiredForAt, setExpiredForAt] = useState<string | null>(null);
  const [isZoomOpen, setIsZoomOpen] = useState(false);

  const formattedAmount = useMemo(() => formatVndPrice(amountVnd), [amountVnd]);

  const parsedVietQr = useMemo(
    () => parseVietQrPayload(qrPayload),
    [qrPayload],
  );

  const resolvedBank = useMemo(
    () =>
      findVietQrBank({
        bin: bankBin || parsedVietQr?.bankBin,
        name: bankName || parsedVietQr?.bank?.shortName,
      }),
    [bankBin, bankName, parsedVietQr],
  );
  const resolvedBankName =
    bankName || resolvedBank?.shortName || parsedVietQr?.bank?.shortName || null;
  const resolvedAccountNumber =
    accountNumber || parsedVietQr?.accountNumber || null;
  const resolvedAccountName = accountName || null;
  const resolvedReference = reference || parsedVietQr?.description || null;

  const qrSvgDataUri = useMemo(() => paymentQrSvg(qrPayload), [qrPayload]);
  const checkoutQrSvgDataUri = useMemo(
    () => (!qrPayload ? paymentQrSvg(checkoutUrl, true) : null),
    [checkoutUrl, qrPayload],
  );
  const imageQrSrc =
    qrPayload &&
    (qrPayload.startsWith("http://") ||
      qrPayload.startsWith("https://") ||
      qrPayload.startsWith("data:image"))
      ? qrPayload
      : null;

  const activeQrImageSrc = qrSvgDataUri || checkoutQrSvgDataUri || imageQrSrc;

  const isTimeOver =
    isExpired || (Boolean(expiresAt) && expiredForAt === expiresAt);
  const isGeneratingQr = !isTimeOver && !qrPayload && !checkoutUrl;

  const handleCountdownExpired = () => {
    if (expiresAt) {
      setExpiredForAt(expiresAt);
    }
    onExpired?.();
  };

  const {
    copiedAmount,
    copiedRef,
    copiedAccount,
    isDownloadingQr,
    isSharingQr,
    canShare,
    bankAppOpenError,
    handleCopyAmount,
    handleCopyAccount,
    handleCopyReference,
    handleDownloadQr,
    handleShareQr,
    handleOpenCheckout,
    dismissBankAppError,
  } = usePaymentQrActions({
    amountVnd,
    reference: resolvedReference,
    accountNumber: resolvedAccountNumber,
    qrPayload,
    checkoutUrl,
    formattedAmount,
  });

  const showZoomModal =
    isZoomOpen && !isTimeOver && Boolean(activeQrImageSrc);
  const hasTransferDetails = Boolean(
    resolvedBankName ||
      resolvedAccountNumber ||
      resolvedAccountName ||
      resolvedReference,
  );

  return (
    <div className={`divide-y divide-[#E9ECEA] ${className}`}>
      {/* =====================================================================
          1. KHỐI THANH TOÁN CHÍNH: Số tiền + Countdown + Mã QR + Thao tác nhanh (Flat UI)
         ===================================================================== */}
      <section
        aria-label="Mã thanh toán VietQR"
        className="bg-white px-4 py-3.5 space-y-3"
      >
        {/* Hàng 1: Số tiền cần thanh toán + sao chép 1 chạm */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E9ECEA]">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold text-[#55605C] uppercase tracking-wider block">
              {amountLabel}
            </span>
            <div className="flex items-baseline gap-2 flex-wrap mt-0.5">
              <span className="text-2xl sm:text-[26px] font-extrabold text-[#1D725E] tracking-tight tabular-nums leading-none">
                {formattedAmount}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyAmount}
            disabled={isTimeOver}
            className="min-h-[44px] px-3 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] active:scale-[0.97] text-xs font-bold text-[#1D725E] inline-flex items-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Sao chép số tiền thanh toán"
          >
            {copiedAmount ? (
              <>
                <Check className="w-4 h-4 text-[#027A48]" aria-hidden="true" />
                <span className="text-[#027A48]">Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Chép tiền</span>
              </>
            )}
          </button>
        </div>

        {/* Hàng 2: Thời gian hiệu lực cô lập (chỉ hiển thị khi có expiresAt và chưa hết hạn) */}
        {!isTimeOver && expiresAt && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <PaymentCountdown
              expiresAt={expiresAt}
              isExpired={isExpired}
              onExpired={handleCountdownExpired}
            />
            {!isGeneratingQr && (
              <span className="text-[11px] font-medium text-[#55605C]">
                {isOffline ? "Đang ngoại tuyến" : "Quét hoặc lưu mã để trả"}
              </span>
            )}
          </div>
        )}

        {/* Hàng 3: Mã QR (không lồng card, giữ Quiet Zone) */}
        <div className="flex flex-col items-center text-center">
          {isTimeOver ? (
            <div className="w-48 h-48 min-[360px]:w-56 min-[360px]:h-56 rounded-2xl bg-[#FEF3F2]/70 border border-[#FECDCA] flex flex-col items-center justify-center p-4 text-center space-y-2">
              <div className="w-11 h-11 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] flex items-center justify-center">
                <Clock className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-xs font-bold text-[#B42318]">
                Mã QR đã hết hạn
              </p>
              <p className="text-[11px] text-[#55605C] leading-relaxed">
                Vui lòng làm mới mã thanh toán để tiếp tục
              </p>
            </div>
          ) : isGeneratingQr ? (
            <div
              role="status"
              aria-busy="true"
              aria-label="Đang tạo mã VietQR..."
              className="w-full flex flex-col items-center space-y-3 py-2"
            >
              <div className="w-48 h-48 min-[360px]:w-56 min-[360px]:h-56 rounded-2xl bg-[#F7F8F7] p-5 flex flex-col items-center justify-center gap-3 animate-pulse motion-reduce:animate-none">
                <div className="w-12 h-12 rounded-xl bg-[#E9ECEA] flex items-center justify-center text-[#55605C]">
                  <QrCodeIcon className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-xs font-semibold text-[#55605C]">
                  Đang tạo mã VietQR...
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 w-full">
                <div className="h-11 rounded-xl bg-[#F7F8F7] animate-pulse motion-reduce:animate-none" />
                <div className="h-11 rounded-xl bg-[#F7F8F7] animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="h-11 w-full rounded-xl bg-[#E8F4F0]/60 animate-pulse motion-reduce:animate-none" />
            </div>
          ) : activeQrImageSrc ? (
            <>
              <button
                type="button"
                onClick={() => setIsZoomOpen(true)}
                className="group relative w-48 h-48 min-[360px]:w-56 min-[360px]:h-56 sm:w-60 sm:h-60 rounded-xl bg-white p-0 flex items-center justify-center transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Phóng to mã QR toàn màn hình"
              >
                <Image
                  unoptimized
                  src={activeQrImageSrc}
                  alt="Mã VietQR thanh toán"
                  className="w-full h-full object-contain select-none pointer-events-none"
                  width={280}
                  height={280}
                />
              </button>
              <p className="text-[11px] text-[#55605C] mt-1">
                {qrPayload
                  ? "Nhấn vào mã QR để phóng to · Dùng app ngân hàng hoặc ví điện tử"
                  : "Quét hoặc mở trang thanh toán để hoàn tất"}
              </p>
            </>
          ) : (
            <div className="w-48 h-48 min-[360px]:w-56 min-[360px]:h-56 rounded-2xl bg-[#F7F8F7] border border-[#E9ECEA] flex flex-col items-center justify-center p-4 text-center space-y-2">
              <QrCodeIcon
                className="w-8 h-8 text-[#1D725E]"
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-[#1D2522]">
                Quét mã VietQR trên ứng dụng ngân hàng
              </p>
            </div>
          )}
        </div>

        {/* Hàng 4: Thao tác thanh toán nhanh */}
        {!isTimeOver && !isGeneratingQr && (
          <div className="space-y-2 pt-0.5">
            {activeQrImageSrc && (
              <div
                className={`grid gap-2 ${
                  canShare ? "grid-cols-3" : "grid-cols-2"
                }`}
              >
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={isDownloadingQr}
                  className="min-h-[44px] px-2.5 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] active:scale-[0.97] text-xs font-semibold text-[#1D2522] hover:text-[#1D725E] flex items-center justify-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                  aria-label="Lưu mã QR về thiết bị"
                >
                  {isDownloadingQr ? (
                    <Loader2
                      className="w-4 h-4 animate-spin shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Download
                      className="w-4 h-4 shrink-0 text-[#1D725E]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">
                    {isDownloadingQr ? "Đang lưu" : "Lưu QR"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsZoomOpen(true)}
                  className="min-h-[44px] px-2.5 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] active:scale-[0.97] text-xs font-semibold text-[#1D2522] hover:text-[#1D725E] flex items-center justify-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                  aria-label="Phóng to mã QR toàn màn hình"
                >
                  <Maximize2
                    className="w-4 h-4 shrink-0 text-[#1D725E]"
                    aria-hidden="true"
                  />
                  <span className="truncate">Phóng to</span>
                </button>

                {canShare && (
                  <button
                    type="button"
                    onClick={handleShareQr}
                    disabled={isSharingQr}
                    className="min-h-[44px] px-2.5 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] active:scale-[0.97] text-xs font-semibold text-[#1D2522] hover:text-[#1D725E] flex items-center justify-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                    aria-label="Chia sẻ mã QR"
                  >
                    {isSharingQr ? (
                      <Loader2
                        className="w-4 h-4 animate-spin shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <Share2
                        className="w-4 h-4 shrink-0 text-[#1D725E]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">Chia sẻ</span>
                  </button>
                )}
              </div>
            )}

            {/* Mở trang thanh toán / app ngân hàng */}
            {checkoutUrl && (
              <button
                type="button"
                onClick={handleOpenCheckout}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#E8F4F0] hover:bg-[#D5ECE4] active:scale-[0.98] border border-[#C6E7DC] text-[#1D725E] text-xs font-bold flex items-center justify-center gap-2 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              >
                <span>
                  {qrPayload
                    ? "Mở trang thanh toán / app ngân hàng"
                    : "Mở trang thanh toán"}
                </span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            )}

            {bankAppOpenError && checkoutUrl && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FFFAEB] border border-[#FEDF89] text-xs text-[#8A4D00] space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-[#B54708]">
                      Không thể tự động mở trang thanh toán
                    </p>
                    <p className="text-[11px] leading-relaxed mt-0.5">
                      Trình duyệt có thể đang chặn cửa sổ mới. Bạn hãy bấm liên
                      kết trực tiếp bên dưới hoặc lưu mã QR để quét trong app
                      ngân hàng.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pl-6">
                  <a
                    href={checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={dismissBankAppError}
                    className="min-h-[36px] px-3 rounded-lg bg-[#B54708] hover:bg-[#93370D] text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Mở liên kết trực tiếp</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={dismissBankAppError}
                    className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold text-[#8A4D00] hover:bg-[#FEF0C7]/70"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          2. THÔNG TIN CHUYỂN KHOẢN BỔ SUNG (Flat UI — không lồng card)
         ===================================================================== */}
      {(hasTransferDetails || (qrPayload && !isTimeOver)) && (
        <section
          aria-label="Thông tin chuyển khoản"
          className="bg-white"
        >
          {hasTransferDetails && (
            <div className="divide-y divide-[#E9ECEA]">
              {resolvedBankName && (
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#55605C] shrink-0">Ngân hàng</span>
                  {resolvedBank ? (
                    <BankLogo
                      bank={resolvedBank}
                      bankBin={bankBin || parsedVietQr?.bankBin}
                      bankName={resolvedBankName}
                      alt={resolvedBankName}
                      size="md"
                      framed={false}
                    />
                  ) : (
                    <div className="flex items-center justify-end gap-2 min-w-0">
                      <BankLogo bankName={resolvedBankName} size="sm" />
                      <span className="text-xs sm:text-sm font-bold text-[#1D2522] text-right truncate">
                        {resolvedBankName}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {resolvedAccountNumber && (
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] text-[#55605C] block">
                      Số tài khoản
                    </span>
                    <span className="text-sm font-bold font-mono text-[#1D2522] tabular-nums block truncate">
                      {resolvedAccountNumber}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="min-h-[44px] px-3 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] active:scale-[0.97] text-xs font-bold text-[#1D725E] flex items-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                    aria-label="Sao chép số tài khoản"
                  >
                    {copiedAccount ? (
                      <>
                        <Check
                          className="w-4 h-4 text-[#027A48]"
                          aria-hidden="true"
                        />
                        <span className="text-[#027A48]">Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {resolvedAccountName && (
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#55605C]">Chủ tài khoản</span>
                  <span className="text-xs sm:text-sm font-bold text-[#1D2522] text-right truncate">
                    {resolvedAccountName}
                  </span>
                </div>
              )}

              {resolvedReference && (
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] text-[#55605C] block">
                      Nội dung chuyển khoản
                    </span>
                    <span className="text-sm font-bold font-mono text-[#1D2522] block truncate">
                      {resolvedReference}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyReference}
                    className="min-h-[44px] px-3 rounded-xl bg-[#F7F8F7] hover:bg-[#E8F4F0] active:scale-[0.97] text-xs font-bold text-[#1D725E] flex items-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                    aria-label="Sao chép nội dung chuyển khoản"
                  >
                    {copiedRef ? (
                      <>
                        <Check
                          className="w-4 h-4 text-[#027A48]"
                          aria-hidden="true"
                        />
                        <span className="text-[#027A48]">Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>Sao chép</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {!isTimeOver && noticeContent !== null && (
            <div className="px-4 py-2.5 bg-[#FEF6EE] text-[11px] text-[#8A4D00] leading-relaxed">
              {noticeContent ?? (
                <>
                  <span className="font-bold">Lưu ý: </span>
                  Chuyển đúng <span className="font-bold">số tiền</span>
                  {resolvedReference ? (
                    <>
                      {" "}
                      và <span className="font-bold">nội dung chuyển khoản</span>
                    </>
                  ) : null}{" "}
                  để đơn tự động xác nhận ngay.
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Modal phóng to mã QR toàn màn hình */}
      {showZoomModal && activeQrImageSrc && (
        <PaymentQrZoomModal
          isOpen={showZoomModal}
          onClose={() => setIsZoomOpen(false)}
          qrImageSrc={activeQrImageSrc}
          formattedAmount={formattedAmount}
          bank={resolvedBank}
          bankName={resolvedBankName}
          accountNumber={resolvedAccountNumber}
          accountName={resolvedAccountName}
          reference={resolvedReference}
          onDownload={handleDownloadQr}
          isDownloading={isDownloadingQr}
        />
      )}
    </div>
  );
};
