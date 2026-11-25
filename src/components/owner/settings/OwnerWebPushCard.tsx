"use client";

import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Send,
  AlertTriangle,
  XCircle,
  Smartphone,
  BellOff,
} from "lucide-react";
import type {
  OwnerWebPushAdapter,
  WebPushDeviceInfo,
  WebPushStatus,
} from "@/features/owner/web-push-types";
import { useOwnerWebPush } from "./use-owner-web-push";
import { SettingsSection, SettingsRow } from "./SettingsFlatLayout";

export interface OwnerWebPushCardProps {
  adapter?: OwnerWebPushAdapter;
  mockDeviceInfo?: Partial<WebPushDeviceInfo>;
  mockStatus?: WebPushStatus;
  className?: string;
}

/**
 * OwnerWebPushCard — Cấu hình Web Push Notifications cho Chủ quán (Modern Flat UI).
 * - Flat layout: loại bỏ card bao quanh, card lồng card, viền hộp thừa.
 * - Giữ vững 100% hợp đồng VAPID, user gesture, iOS PWA 3 bước, và preferences.
 */
export const OwnerWebPushCard: React.FC<OwnerWebPushCardProps> = ({
  adapter,
  mockDeviceInfo,
  mockStatus,
  className = "",
}) => {
  const {
    status,
    deviceInfo,
    preferences,
    isLoading,
    isTesting,
    errorMessage,
    successMessage,
    enablePush,
    disablePush,
    sendTestPush,
    updatePreferences,
    resyncStatus,
    clearMessages,
  } = useOwnerWebPush({ adapter, mockDeviceInfo, mockStatus });

  const [isIosGuideOpen, setIsIosGuideOpen] = useState<boolean>(true);

  // Status Badge Helper
  const renderStatusBadge = () => {
    switch (status) {
      case "active":
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-[#35977D] border-0"
            data-testid="push-status-badge-active"
          >
            Đang bật trên thiết bị này
          </span>
        );
      case "subscribing":
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-[#35977D] border-0"
            data-testid="push-status-badge-subscribing"
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            Đang thiết lập...
          </span>
        );
      case "denied":
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-500/10 text-rose-600 border-0"
            data-testid="push-status-badge-denied"
          >
            <XCircle className="w-3.5 h-3.5" />
            Đã chặn quyền
          </span>
        );
      case "ios_not_standalone":
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-700 border-0"
            data-testid="push-status-badge-ios"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            Cần thêm vào MH chính
          </span>
        );
      case "unsupported":
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-500 border-0"
            data-testid="push-status-badge-unsupported"
          >
            Chưa hỗ trợ
          </span>
        );
      case "error":
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-500/10 text-rose-600 border-0"
            data-testid="push-status-badge-error"
          >
            Lỗi kết nối
          </span>
        );
      default:
        return (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-500 border-0"
            data-testid="push-status-badge-default"
          >
            Chưa bật
          </span>
        );
    }
  };

  return (
    <SettingsSection
      id="owner-web-push-section"
      data-testid="owner-web-push-card"
      className={className}
      title="Thông báo khi không mở ứng dụng"
      description={`Nhận thông báo về đơn mới và yêu cầu thu tiền ngay cả khi không mở trang quản lý (tùy thiết bị${deviceInfo.isIos ? " · iOS" : ""}).`}
      headerAction={renderStatusBadge()}
    >
        {/* Toasts Feedback */}
        {successMessage && (
          <div
            className="mb-4 p-3 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-[#35977D] text-xs font-medium flex items-center justify-between gap-2"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0 text-[#35977D]" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={clearMessages}
              className="text-[#35977D] hover:underline text-[11px]"
            >
              Đóng
            </button>
          </div>
        )}

        {errorMessage && (
          <div
            className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center justify-between gap-2"
            role="alert"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={clearMessages}
              className="text-rose-700 hover:underline text-[11px]"
            >
              Đóng
            </button>
          </div>
        )}

        {/* THIẾT LẬP THÔNG BÁO THEO TRẠNG THÁI */}
        <div className="divide-y divide-slate-100">
          {/* CASE 1: ACTIVE STATE */}
          {status === "active" && (
            <div className="py-2 space-y-4">
              <SettingsRow
                label="Thiết bị này đã sẵn sàng nhận thông báo"
                description="Trình duyệt sẽ hiển thị banner và chuông hệ thống khi có đơn mới hoặc yêu cầu thu tiền mặt."
                control={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={sendTestPush}
                      disabled={isTesting || isLoading}
                      className="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-[#35977D] flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50 cursor-pointer shadow-none"
                      aria-label="Gửi thông báo thử nghiệm"
                    >
                      {isTesting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>{isTesting ? "Đang gửi..." : "Gửi thông báo thử"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={disablePush}
                      disabled={isLoading || isTesting}
                      className="h-9 px-3.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50 cursor-pointer shadow-none"
                      aria-label="Tắt thông báo trên thiết bị này"
                    >
                      {isLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BellOff className="w-3.5 h-3.5" />
                      )}
                      <span>Tắt trên thiết bị này</span>
                    </button>
                  </div>
                }
              />

              {/* Tùy chọn sự kiện nhận thông báo per-device */}
              {preferences && (
                <div className="pt-3 space-y-2.5">
                  <span className="text-xs font-semibold text-slate-900 block">
                    Loại thông báo đẩy gửi tới thiết bị này:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-colors ${
                        preferences.orders
                          ? "bg-[#E8F4F0]/50 border-[#35977D] text-slate-900"
                          : "bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={preferences.orders}
                        onChange={(e) =>
                          void updatePreferences({ orders: e.target.checked })
                        }
                        className="qr-checkbox"
                      />
                      <span className="font-semibold">Đơn mới</span>
                    </label>

                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-colors ${
                        preferences.cashRequests
                          ? "bg-[#E8F4F0]/50 border-[#35977D] text-slate-900"
                          : "bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={preferences.cashRequests}
                        onChange={(e) =>
                          void updatePreferences({
                            cashRequests: e.target.checked,
                          })
                        }
                        className="qr-checkbox"
                      />
                      <span className="font-semibold">Thu tiền mặt</span>
                    </label>

                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-colors ${
                        preferences.paymentAlerts
                          ? "bg-[#E8F4F0]/50 border-[#35977D] text-slate-900"
                          : "bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={preferences.paymentAlerts}
                        onChange={(e) =>
                          void updatePreferences({
                            paymentAlerts: e.target.checked,
                          })
                        }
                        className="qr-checkbox"
                      />
                      <span className="font-semibold">Đối soát</span>
                    </label>

                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-colors ${
                        preferences.kitchenUpdates
                          ? "bg-[#E8F4F0]/50 border-[#35977D] text-slate-900"
                          : "bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={preferences.kitchenUpdates}
                        onChange={(e) =>
                          void updatePreferences({
                            kitchenUpdates: e.target.checked,
                          })
                        }
                        className="qr-checkbox"
                      />
                      <span className="font-semibold">Bếp xong món</span>
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CASE 2: DEFAULT / SUBSCRIBING */}
          {(status === "default" || status === "subscribing") && (
            <SettingsRow
              label="Bật nhận thông báo trên thiết bị này"
              description="Tự động gửi cảnh báo đẩy tới điện thoại hoặc máy tính khi quán nhận đơn hàng mới."
              control={
                <button
                  type="button"
                  onClick={enablePush}
                  disabled={isLoading || status === "subscribing"}
                  className="h-11 min-h-[44px] px-5 rounded-xl bg-[#35977D] hover:bg-[#2B836B] active:scale-95 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-60 disabled:cursor-not-allowed shrink-0 cursor-pointer shadow-none"
                  aria-label="Bật thông báo trên thiết bị này"
                >
                  {isLoading || status === "subscribing" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xin quyền...</span>
                    </>
                  ) : (
                    <span>Bật thông báo</span>
                  )}
                </button>
              }
            />
          )}

          {/* CASE 3: IOS NOT STANDALONE */}
          {status === "ios_not_standalone" && (
            <div className="py-3 space-y-3">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-amber-800">
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>Cần thêm ứng dụng vào Màn hình chính (iOS)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsIosGuideOpen(!isIosGuideOpen)}
                    className="text-xs text-amber-800 font-semibold flex items-center gap-1 hover:underline"
                  >
                    {isIosGuideOpen ? "Thu gọn" : "Xem chi tiết"}
                    {isIosGuideOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                    Trên iPhone và iPad dùng iOS 16.4 trở lên, Safari chỉ cho phép
                    nhận thông báo khi trang web được thêm vào Màn hình chính.
                </p>

                {isIosGuideOpen && (
                  <div className="pt-2 border-t border-amber-200 space-y-1.5">
                    <span className="font-bold text-amber-800">
                      Hướng dẫn 3 bước thực hiện:
                    </span>
                    <ol className="text-[11px] text-slate-600 space-y-1.5 list-decimal list-inside pl-1 leading-relaxed">
                      <li>
                        Nhấn vào nút <strong className="text-slate-900">Chia sẻ</strong>{" "}
                        ở thanh công cụ Safari.
                      </li>
                      <li>
                        Cuộn xuống và chọn{" "}
                        <strong className="text-slate-900">Thêm vào MH chính</strong>.
                      </li>
                      <li>
                        <strong className="text-slate-900">Mở ứng dụng</strong> Phở
                        Việt từ Màn hình chính vừa thêm và bật lại thông báo.
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* CASE 4: DENIED */}
          {status === "denied" && (
            <div className="py-3">
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-rose-700">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>Quyền thông báo đang bị chặn</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Trình duyệt đang chặn cấp quyền thông báo cho trang web này.
                  Vui lòng nhấn vào biểu tượng ổ khóa hoặc cài đặt trang trên
                  thanh địa chỉ, chọn Cho phép thông báo, sau đó bấm nút kiểm tra
                  bên dưới.
                </p>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={resyncStatus}
                    className="h-8 px-3 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-600 flex items-center gap-1.5 transition-colors cursor-pointer shadow-none"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Kiểm tra lại quyền</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* CASE 5: UNSUPPORTED */}
          {status === "unsupported" && (
            <SettingsRow
              label="Trình duyệt chưa hỗ trợ Web Push"
              description="Thiết bị hoặc trình duyệt hiện tại chưa hỗ trợ nhận thông báo ngoài ứng dụng. Hãy thử Google Chrome, Microsoft Edge hoặc Safari trên thiết bị được hỗ trợ."
            />
          )}

          {/* CASE 6: ERROR */}
          {status === "error" && (
            <SettingsRow
              label="Lỗi kết nối"
              description="Chưa thể hoàn tất thiết lập thông báo đẩy trên thiết bị này."
              control={
                <button
                  type="button"
                  onClick={resyncStatus}
                  className="h-8 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-[#35977D] flex items-center gap-1.5 transition-colors cursor-pointer shadow-none"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Thử kết nối lại</span>
                </button>
              }
            />
          )}
        </div>

      </SettingsSection>
  );
};
