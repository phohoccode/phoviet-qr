"use client";

import React, { useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import type {
  OwnerWebPushAdapter,
  WebPushDeviceInfo,
  WebPushStatus,
} from "@/features/owner/web-push-types";
import { useOwnerWebPush } from "./use-owner-web-push";

export interface OwnerWebPushCardProps {
  adapter?: OwnerWebPushAdapter;
  mockDeviceInfo?: Partial<WebPushDeviceInfo>;
  mockStatus?: WebPushStatus;
  className?: string;
}

/**
 * OwnerWebPushCard — Card cấu hình Web Push Notifications cho Chủ quán (P01)
 *
 * Chức năng:
 * - Bật/tắt thông báo đẩy cho thiết bị hiện tại (Direct User Gesture)
 * - Nút "Gửi thông báo thử" rate-limited gọi qua backend
 * - Phát hiện môi trường iPhone/iPad iOS 16.4+ chưa cài ra Màn hình chính (PWA)
 * - Hướng dẫn chi tiết 3 bước thêm vào MH chính cho iOS
 * - Hiển thị trạng thái bị chặn quyền (denied) và hướng dẫn khắc phục
 * - Cam kết bảo mật: không phát âm thanh giọng nói MP3 khi app đóng hoàn toàn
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

  return (
    <div
      className={`bg-white rounded-2xl p-5 border border-[#E9ECEA] shadow-xs space-y-5 ${className}`}
      data-testid="owner-web-push-card"
    >
      {/* 1. Header Card */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1D2522] leading-tight">
              Thông báo khi không mở ứng dụng
            </h3>
            <p className="text-xs text-[#727B77] mt-0.5">
              Nhận thông báo về đơn mới và yêu cầu thu tiền ngay cả khi không mở
              trang quản lý (tùy thiết bị{deviceInfo.isIos ? " · iOS" : ""}).
            </p>
          </div>
        </div>

        {/* Trạng thái hiện tại Badge */}
        <div>
          {status === "active" ? (
            <span
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]"
              data-testid="push-status-badge-active"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#1D725E] animate-pulse" />
              Đang bật trên thiết bị này
            </span>
          ) : status === "subscribing" ? (
            <span
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#F0FDF4] text-[#1D725E] border border-[#BBF7D0]"
              data-testid="push-status-badge-subscribing"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              Đang thiết lập...
            </span>
          ) : status === "denied" ? (
            <span
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA]"
              data-testid="push-status-badge-denied"
            >
              <XCircle className="w-3.5 h-3.5" />
              Đã chặn quyền
            </span>
          ) : status === "ios_not_standalone" ? (
            <span
              className="inline-flex items-center whitespace-nowrap gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FEF6EE] text-[#B54708] border border-[#F9DBAF]"
              data-testid="push-status-badge-ios"
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              Cần thêm vào MH chính
            </span>
          ) : status === "unsupported" ? (
            <span
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#F5F6F5] text-[#A0A8A5] border border-[#E9ECEA]"
              data-testid="push-status-badge-unsupported"
            >
              Chưa hỗ trợ
            </span>
          ) : status === "error" ? (
            <span
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA]"
              data-testid="push-status-badge-error"
            >
              Lỗi kết nối
            </span>
          ) : (
            <span
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#F7F8F7] text-[#727B77] border border-[#E9ECEA]"
              data-testid="push-status-badge-default"
            >
              Chưa bật
            </span>
          )}
        </div>
      </div>

      {/* 2. Feedback Toasts / Messages */}
      {successMessage && (
        <div
          className="p-3 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-[#165B4B] text-xs font-medium flex items-center justify-between gap-2 animate-dialog-card-in"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0 text-[#1D725E]" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearMessages}
            className="text-[#1D725E] hover:underline text-[11px]"
          >
            Đóng
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-xs font-medium flex items-center justify-between gap-2 animate-dialog-card-in"
          role="alert"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B42318]" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearMessages}
            className="text-[#B42318] hover:underline text-[11px]"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 3. Khung điều khiển chính theo State */}
      <div className="p-4 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] space-y-4">
        {/* CASE A: Active State */}
        {status === "active" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[#1D2522]">
                  Thiết bị này đã sẵn sàng nhận thông báo
                </h4>
                <p className="text-xs text-[#727B77] mt-0.5">
                  Trình duyệt sẽ hiển thị banner và chuông hệ thống khi có đơn
                  mới hoặc yêu cầu thu tiền mặt.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={sendTestPush}
                  disabled={isTesting || isLoading}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7F8F7] active:scale-95 text-xs font-semibold text-[#1D725E] border border-[#C6E7DC] flex items-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50"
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
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FEF3F2] active:scale-95 text-xs font-semibold text-[#B42318] border border-[#FECDCA] flex items-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318] disabled:opacity-50"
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
            </div>

            {/* Tùy chọn sự kiện nhận thông báo per-device */}
            {preferences && (
              <div className="pt-3 border-t border-[#E9ECEA] space-y-2">
                <span className="text-xs font-semibold text-[#1D2522] block">
                  Loại thông báo đẩy gửi tới thiết bị này:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all select-none ${
                      preferences.orders
                        ? "bg-[#E8F4F0]/60 border-[#35977D] text-[#1D2522]"
                        : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB] text-[#1D2522]"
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
                    <span className="font-semibold text-[#1D2522]">Đơn mới</span>
                  </label>
                  <label
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all select-none ${
                      preferences.cashRequests
                        ? "bg-[#E8F4F0]/60 border-[#35977D] text-[#1D2522]"
                        : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB] text-[#1D2522]"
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
                    <span className="font-semibold text-[#1D2522]">Thu tiền mặt</span>
                  </label>
                  <label
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all select-none ${
                      preferences.paymentAlerts
                        ? "bg-[#E8F4F0]/60 border-[#35977D] text-[#1D2522]"
                        : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB] text-[#1D2522]"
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
                    <span className="font-semibold text-[#1D2522]">Đối soát</span>
                  </label>
                  <label
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all select-none ${
                      preferences.kitchenUpdates
                        ? "bg-[#E8F4F0]/60 border-[#35977D] text-[#1D2522]"
                        : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB] text-[#1D2522]"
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
                    <span className="font-semibold text-[#1D2522]">Bếp xong món</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CASE B: Default / Subscribing State */}
        {(status === "default" || status === "subscribing") && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <span className="text-sm font-semibold text-[#1D2522] block">
                Bật nhận thông báo trên thiết bị này
              </span>
              <span className="text-xs text-[#727B77] block">
                Tự động gửi cảnh báo đẩy tới điện thoại hoặc máy tính khi quán
                nhận đơn hàng mới.
              </span>
            </div>

            <button
              type="button"
              onClick={enablePush}
              disabled={isLoading || status === "subscribing"}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-95 text-white text-xs sm:text-sm font-semibold shadow-xs flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
              aria-label="Bật thông báo trên thiết bị này"
            >
              {isLoading || status === "subscribing" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang xin quyền...</span>
                </>
              ) : (
                <>
                  <BellRing className="w-4 h-4" />
                  <span>Bật thông báo</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* CASE C: iOS Not Standalone (Cần thêm vào màn hình chính) */}
        {status === "ios_not_standalone" && (
          <div className="space-y-3">
            <div className="flex items-start gap-3 text-[#B54708]">
              <Smartphone className="w-5 h-5 shrink-0 mt-0.5 text-[#B54708]" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#1D2522]">
                  Cần thêm ứng dụng vào Màn hình chính (iOS)
                </h4>
                <p className="text-xs text-[#55605C] leading-relaxed">
                  Theo tiêu chuẩn bảo mật của Apple (iOS 16.4 trở lên), Safari
                  chỉ cho phép nhận thông báo đẩy khi trang web được lưu vào Màn
                  hình chính dưới dạng ứng dụng (PWA).
                </p>
              </div>
            </div>

            {/* Khung hướng dẫn 3 bước */}
            <div className="rounded-xl border border-[#F9DBAF] bg-[#FEF6EE]/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#B54708]">
                  Hướng dẫn 3 bước thực hiện:
                </span>
                <button
                  type="button"
                  onClick={() => setIsIosGuideOpen(!isIosGuideOpen)}
                  className="text-xs whitespace-nowrap text-[#B54708] font-medium flex items-center gap-1 hover:underline"
                >
                  {isIosGuideOpen ? "Thu gọn" : "Xem chi tiết"}
                  {isIosGuideOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {isIosGuideOpen && (
                <ol className="text-xs text-[#55605C] space-y-2 list-decimal list-inside pl-1 leading-relaxed">
                  <li>
                    Nhấn vào nút{" "}
                    <strong className="text-[#1D2522]">Chia sẻ</strong> (biểu
                    tượng hình vuông có mũi tên hướng lên) ở thanh công cụ
                    Safari.
                  </li>
                  <li>
                    Cuộn xuống và chọn{" "}
                    <strong className="text-[#1D2522]">
                      Thêm vào MH chính
                    </strong>{" "}
                    (Add to Home Screen).
                  </li>
                  <li>
                    Mở ứng dụng{" "}
                    <strong className="text-[#1D2522]">Phở Việt</strong> từ Màn
                    hình chính vừa thêm, sau đó quay lại mục Cài đặt này để bật
                    thông báo.
                  </li>
                </ol>
              )}
            </div>
          </div>
        )}

        {/* CASE D: Denied State (Quyền bị chặn) */}
        {status === "denied" && (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#B42318]" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#1D2522]">
                  Quyền thông báo đang bị chặn
                </h4>
                <p className="text-xs text-[#55605C] leading-relaxed">
                  Trình duyệt đang chặn cấp quyền thông báo cho trang web này.
                  Vui lòng nhấn vào biểu tượng ổ khóa hoặc cài đặt trên thanh
                  địa chỉ, chọn{" "}
                  <strong className="text-[#1D2522]">Cho phép thông báo</strong>
                  , sau đó nhấn nút kiểm tra lại bên dưới.
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end">
              <button
                type="button"
                onClick={resyncStatus}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F7F8F7] active:scale-95 text-xs font-semibold text-[#1D725E] border border-[#C6E7DC] flex items-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Kiểm tra lại quyền</span>
              </button>
            </div>
          </div>
        )}

        {/* CASE E: Unsupported State */}
        {status === "unsupported" && (
          <div className="flex items-start gap-3 text-[#727B77]">
            <Info className="w-5 h-5 shrink-0 mt-0.5 text-[#A0A8A5]" />
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-[#1D2522]">
                Trình duyệt chưa hỗ trợ Web Push
              </h4>
              <p className="text-xs text-[#727B77] leading-relaxed">
                Môi trường hiện tại (hoặc cửa sổ ẩn danh) không hỗ trợ Web Push
                Notifications. Khuyên dùng Google Chrome, Microsoft Edge hoặc
                Safari trên thiết bị hỗ trợ để sử dụng tính năng này.
              </p>
            </div>
          </div>
        )}

        {/* CASE F: Error State */}
        {status === "error" && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B42318] mt-0.5" />
              <div className="text-xs text-[#55605C] leading-relaxed">
                Chưa thể hoàn tất thiết lập thông báo đẩy trên thiết bị này.
              </div>
            </div>

            <button
              type="button"
              onClick={resyncStatus}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#F7F8F7] text-xs font-semibold text-[#1D725E] border border-[#C6E7DC] flex items-center gap-1.5 self-end sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Thử kết nối lại</span>
            </button>
          </div>
        )}
      </div>

      {/* 4. Ghi chú bảo mật và giới hạn kỹ thuật */}
      <div className="p-3 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-start gap-2.5 text-xs text-[#727B77] leading-relaxed">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#1D725E] mt-0.5" />
        <div>
          <strong className="text-[#1D2522] font-semibold">
            Lưu ý kỹ thuật:
          </strong>{" "}
          Thông báo đẩy hoạt động qua banner/âm chuông hệ thống do trình duyệt
          và hệ điều hành quản lý khi ứng dụng không mở. Web Push không tự phát
          âm thanh giọng đọc tiếng Việt nếu trang web đã đóng hoàn toàn.
        </div>
      </div>
    </div>
  );
};
