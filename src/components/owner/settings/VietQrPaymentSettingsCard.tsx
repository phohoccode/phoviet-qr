"use client";

import React, { useState, useCallback } from "react";
import {
  Copy,
  Check,
  CreditCard,
  RefreshCw,
  ArrowRight,
  Info,
} from "lucide-react";
import type { AdminStorePayosConfigSummary } from "@/types/contracts/admin";
import { fetchOwnerPayosStatus } from "@/features/owner/api-client";
import { VietQrPaymentSkeleton } from "../OwnerTabSkeletons";
import { SettingsSection, SettingsRow } from "./SettingsFlatLayout";
import { Badge } from "@/components/ui";

export interface VietQrPaymentSettingsCardProps {
  initialStatus?: AdminStorePayosConfigSummary | null;
  isLoading?: boolean;
  onNavigateToOrders?: () => void;
  className?: string;
}

/**
 * VietQrPaymentSettingsCard — Hiển thị trạng thái tích hợp Cổng thanh toán VietQR (Modern Flat UI).
 * - Flat layout: loại bỏ card bao quanh, card lồng card, viền hộp thừa.
 * - Metadata View-Only: Tuyệt đối không để lộ Secret Key/API Key trên giao diện.
 * - Trạng thái PayOS thật theo từng quán kèm nút "Kiểm tra kết nối" gọi API server.
 * - Sao chép Webhook URL để cấu hình tại PayOS Dashboard.
 */
export const VietQrPaymentSettingsCard: React.FC<
  VietQrPaymentSettingsCardProps
> = ({ initialStatus, isLoading = false, onNavigateToOrders, className = "" }) => {
  const [status, setStatus] = useState<AdminStorePayosConfigSummary | null | undefined>(
    initialStatus,
  );
  const [isCopiedWebhook, setIsCopiedWebhook] = useState(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [lastCheckTime, setLastCheckTime] = useState<string>("Chưa kiểm tra");

  // Giữ tương thích ngược nếu component được render mà không truyền initialStatus
  const isConfigured = status === undefined ? true : Boolean(status?.configured);
  const isDisabled = Boolean(status && status.hasDbRecord && !status.enabled);

  const badgeLabel = isConfigured
    ? "Đang hoạt động"
    : isDisabled
      ? "Đang tạm tắt"
      : "Chưa cấu hình";
  const badgeVariant = isConfigured ? "brand" : "neutral";

  const sourceLabel =
    status?.source === "database"
      ? "Cấu hình riêng của quán"
      : status?.source === "env"
        ? "Cấu hình mặc định hệ thống"
        : status !== undefined
          ? "Chưa cấu hình PayOS cho quán này"
          : null;

  // Xác định Webhook URL hiện tại (ưu tiên origin thực tế từ trình duyệt)
  const webhookPath = "/api/webhooks/payments/payos";
  const fullWebhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${webhookPath}`
      : `http://localhost:3000${webhookPath}`;

  const handleCopyWebhook = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(fullWebhookUrl);
      setIsCopiedWebhook(true);
      setTimeout(() => setIsCopiedWebhook(false), 2000);
    } catch {
      // fallback copy
    }
  }, [fullWebhookUrl]);

  const handleCheckConnection = useCallback(async () => {
    if (isCheckingConnection) return;
    setIsCheckingConnection(true);
    setCheckError(null);

    try {
      const latest = await fetchOwnerPayosStatus();
      setStatus(latest);
      const now = new Date();
      const timeStr = now.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setLastCheckTime(`Lúc ${timeStr}`);
    } catch {
      setCheckError("Không thể kiểm tra trạng thái cổng thanh toán lúc này.");
    } finally {
      setIsCheckingConnection(false);
    }
  }, [isCheckingConnection]);

  if (isLoading) {
    return <VietQrPaymentSkeleton className={className} />;
  }

  const semanticBorderClass = !isConfigured ? "xl:!border-amber-300" : "";

  return (
    <SettingsSection
      id="vietqr-payment-section"
      className={`${className} ${semanticBorderClass}`.trim()}
      title={
        <div className="flex items-center gap-2 flex-wrap">
          <CreditCard
            className="w-4 h-4 text-[#1D725E] shrink-0"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-slate-900 tracking-tight">
            3. Cổng thanh toán VietQR (Tự động chuyển khoản)
          </h3>
          <Badge variant={badgeVariant} size="sm">
            {badgeLabel}
          </Badge>
        </div>
      }
      description="Hệ thống tự động sinh mã VietQR động NAPAS 247 cho từng đơn hàng và kiểm tra tiền về an toàn."
      headerAction={
        <button
          type="button"
          onClick={handleCheckConnection}
          disabled={isCheckingConnection}
          aria-label="Kiểm tra kết nối thanh toán"
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-colors disabled:opacity-70 cursor-pointer shadow-none"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#35977D] ${
              isCheckingConnection ? "animate-spin" : ""
            }`}
          />
          <span>
            {isCheckingConnection ? "Đang kiểm tra..." : "Kiểm tra kết nối"}
          </span>
        </button>
      }
    >
      <div className="divide-y divide-slate-100">
        {checkError && (
          <p className="py-2 text-xs font-medium text-rose-600">{checkError}</p>
        )}

        {/* HÀNG 1: THÔNG TIN CỔNG */}
        <SettingsRow
          label="Nhà cung cấp cổng"
          description={
            status?.accountNumberMasked
              ? `Tài khoản nhận: ${status.accountNumberMasked}${sourceLabel ? ` · ${sourceLabel}` : ""}`
              : sourceLabel ??
                "VietQR · PayOS Gateway · Chuẩn NAPAS 247 · Liên kết 50+ ngân hàng Việt Nam và ví điện tử"
          }
          control={
            <Badge variant="neutral" size="md">
              VietQR · PayOS Gateway
            </Badge>
          }
        />

        {/* HÀNG 2: BẢO MẬT WEBHOOK */}
        <SettingsRow
          label="Bảo mật thanh toán"
          description={`Xác thực chữ ký HMAC-SHA256 tự động 24/7 (Kiểm tra: ${lastCheckTime})`}
          control={
            <span
              className={`text-xs font-semibold ${
                isConfigured ? "text-slate-900" : "text-slate-500"
              }`}
            >
              {isConfigured
                ? "Đang bật bảo mật giao dịch"
                : isDisabled
                  ? "Cổng PayOS đang tạm tắt"
                  : "Liên hệ quản trị viên để cấu hình PayOS"}
            </span>
          }
        />

        {/* HÀNG 3: WEBHOOK ENDPOINT URL */}
        <div className="py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs sm:text-sm font-semibold text-slate-900">
              Địa chỉ Webhook nhận thông báo chuyển khoản tự động
            </span>
            <Badge variant="neutral" size="md" className="font-mono">
              POST Webhook Endpoint
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 bg-slate-50 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 truncate select-all border border-slate-200">
              {fullWebhookUrl}
            </div>
            <button
              type="button"
              onClick={handleCopyWebhook}
              aria-label="Sao chép địa chỉ kết nối thanh toán"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#35977D] hover:bg-[#2B836B] text-white transition-colors h-9 shrink-0 cursor-pointer shadow-none"
            >
              {isCopiedWebhook ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Chép URL</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* HƯỚNG DẪN QUY TRÌNH & ĐỐI SOÁT NGOẠI LỆ */}
      <div className="pt-2 text-xs font-normal text-slate-500 space-y-1.5 leading-relaxed">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="flex items-center gap-1 font-semibold text-slate-700">
            <Info className="w-3.5 h-3.5 text-slate-400" />
            Thời hạn mã VietQR: 15 phút
          </span>
          {onNavigateToOrders && (
            <button
              type="button"
              onClick={onNavigateToOrders}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#35977D] hover:underline cursor-pointer"
            >
              <span>Xem đơn hàng</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <p>
          Trường hợp khách chuyển khoản trễ hạn hoặc sai số tiền, đơn hàng sẽ
          được chuyển về trạng thái <strong>Cần đối soát</strong> trong tab Đơn
          hàng để chủ quán kiểm tra.
        </p>
      </div>
    </SettingsSection>
  );
};
