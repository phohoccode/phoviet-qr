"use client";

import React, { useState } from "react";
import {
  Volume2,
  Loader2,
  Play,
  ShieldCheck,
  Check,
  AlertTriangle,
} from "lucide-react";
import type {
  VoiceNotificationSettingsCardProps,
  VoicePolicyPreset,
} from "./types";

/**
 * VoiceNotificationSettingsCard — Card Cài đặt Âm báo & Giọng nói cho Chủ quán (Owner Settings Tab 4).
 *
 * Chức năng:
 * - Bật/Tắt giọng đọc tiếng Việt trên thiết bị hiện tại
 * - Nút "Thử giọng đọc" xử lý trực tiếp qua user gesture
 * - Chọn chính sách nhắc việc: "Đơn mới" hoặc "Đơn mới + Cảnh báo thanh toán"
 * - Cam kết bảo mật: Không phát mã nhận món, PIN bàn, STK ngân hàng
 * - Ghi chú rõ ràng: "Giọng nói chỉ hỗ trợ nhắc việc; tất cả đơn và cảnh báo vẫn hiển thị đầy đủ."
 */
export const VoiceNotificationSettingsCard: React.FC<
  VoiceNotificationSettingsCardProps
> = ({ facade, className = "" }) => {
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [testSuccessMessage, setTestSuccessMessage] = useState<string | null>(
    null,
  );


  const status = facade?.status || "off";
  const isEnabled = status === "on";
  const isSupported = facade?.isSupported !== false && status !== "unsupported";
  const policyPreset: VoicePolicyPreset = facade?.policyPreset || "orders_only";

  const handleToggle = async () => {
    if (!facade) return;
    if (isEnabled) {
      facade.disable();
    } else {
      await facade.enableFromGesture();
    }
  };

  const handleTestSpeech = async () => {
    if (!facade?.testFromGesture || isTesting) return;
    setIsTesting(true);
    setTestSuccessMessage(null);
    try {
      await facade.testFromGesture();
      setTestSuccessMessage("Đã phát âm thanh thử nghiệm thành công.");
      setTimeout(() => setTestSuccessMessage(null), 4000);
    } catch {
      // Bỏ qua lỗi nếu đã được facade quản lý
    } finally {
      setIsTesting(false);
    }
  };

  const handleSelectPreset = (preset: VoicePolicyPreset) => {
    if (facade?.setPolicyPreset) {
      facade.setPolicyPreset(preset);
    }
  };

  return (
    <div
      className={`bg-white rounded-2xl p-5 border border-[#E9ECEA] shadow-xs space-y-5 ${className}`}
      data-testid="voice-settings-card"
    >
      {/* 1. Header Card */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1D2522] leading-tight">
              Âm báo &amp; Giọng nói
            </h3>
            <p className="text-xs text-[#727B77] mt-0.5">
              Giọng nói chỉ hỗ trợ nhắc việc; tất cả đơn và cảnh báo vẫn hiển
              thị đầy đủ.
            </p>
          </div>
        </div>

        {/* Trạng thái hiện tại badge */}
        <div>
          {status === "on" ? (
            <span className="inline-flex whitespace-nowrap items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1D725E] animate-pulse" />
              Đang bật
            </span>
          ) : status === "enabling" ? (
            <span className="inline-flex whitespace-nowrap items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#F0FDF4] text-[#1D725E] border border-[#BBF7D0]">
              <Loader2 className="w-3 h-3 animate-spin" />
              Đang kiểm tra
            </span>
          ) : status === "unsupported" ? (
            <span className="inline-flex whitespace-nowrap items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#F5F6F5] text-[#A0A8A5] border border-[#E9ECEA]">
              Chưa hỗ trợ
            </span>
          ) : (
            <span className="inline-flex whitespace-nowrap items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#F7F8F7] text-[#727B77] border border-[#E9ECEA]">
              Đang tắt
            </span>
          )}
        </div>
      </div>

      {/* 2. Công tắc Bật/Tắt chính & Nút Thử Giọng */}
      <div className="p-4 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <span className="text-sm font-semibold text-[#1D2522] block">
              Bật giọng nói trên thiết bị này
            </span>
            <span className="text-xs text-[#727B77] block">
              Tự động nhắc đơn mới và cảnh báo mà không cần nhìn liên tục vào
              màn hình.
            </span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isEnabled}
            disabled={!isSupported || status === "enabling"}
            onClick={handleToggle}
            className={`
              relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent
              transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]
              disabled:opacity-50 disabled:cursor-not-allowed
              ${isEnabled ? "bg-[#1D725E]" : "bg-[#D0D5DD]"}
            `}
            aria-label="Công tắc bật tắt giọng nói tiếng Việt"
          >
            <span
              className={`
                pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0
                transition duration-200 ease-in-out
                ${isEnabled ? "translate-x-5" : "translate-x-0"}
              `}
            />
          </button>
        </div>

        {/* Nút Thử giọng đọc */}
        <div className="pt-2 border-t border-[#E9ECEA] flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs text-[#727B77]">
            Kiểm tra âm thanh phát qua loa và bộ tổng hợp giọng tiếng Việt.
          </div>

          <button
            type="button"
            onClick={handleTestSpeech}
            disabled={!isSupported || isTesting || status === "enabling"}
            className="min-h-9 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F7F8F7] active:scale-95 text-xs font-semibold text-[#1D725E] border border-[#C6E7DC] flex items-center gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50 disabled:pointer-events-none"
            aria-label="Thử giọng đọc tiếng Việt"
          >
            {isTesting ? (
              <Loader2
                className="w-3.5 h-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            )}
            <span>{isTesting ? "Đang đọc thử..." : "Thử giọng đọc"}</span>
          </button>
        </div>

        {testSuccessMessage && (
          <div className="p-2.5 rounded-lg bg-[#E8F4F0] text-[#165B4B] text-xs font-medium flex items-center gap-1.5 animate-dialog-card-in">
            <Check className="w-4 h-4 shrink-0 text-[#1D725E]" />
            <span>{testSuccessMessage}</span>
          </div>
        )}

        {(status === "unsupported" || Boolean(facade?.errorMessage)) && (
          <div className="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-[#B54708] text-xs space-y-1.5 animate-dialog-card-in">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle
                className="w-4 h-4 shrink-0 text-[#B54708]"
                aria-hidden="true"
              />
              <span>Chưa tìm thấy giọng đọc tiếng Việt trên thiết bị</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#55605C]">
              {facade?.errorMessage ||
                "Hệ thống đã tự động chặn phát giọng tiếng Anh để tránh đọc sai ngữ âm. Để nghe giọng tiếng Việt tự nhiên chuẩn:"}
            </p>
            <div className="text-[11px] text-[#55605C] bg-white/70 p-2 rounded-lg border border-[#F9DBAF]/50 space-y-1">
              <div>
                • <strong>Cách 1 (Khuyên dùng):</strong> Mở ứng dụng bằng trình
                duyệt <strong>Microsoft Edge</strong> (Edge tích hợp sẵn giọng
                đọc tiếng Việt tự nhiên Hoài My / Nam Minh).
              </div>
              <div>
                • <strong>Cách 2:</strong> Vào <strong>Cài đặt Windows</strong>{" "}
                (Windows Settings) → <strong>Time &amp; Language</strong> →{" "}
                <strong>Speech</strong> → Thêm gói giọng đọc{" "}
                <strong>Tiếng Việt (Vietnamese)</strong>.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Tùy chọn sự kiện nhận thông báo (Policy Presets) */}
      <div className="space-y-2.5">
        <label className="text-xs font-bold text-[#55605C] uppercase tracking-wider block">
          Loại thông báo cần nhắc
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Preset 1: Đơn mới (Mặc định) */}
          <button
            type="button"
            onClick={() => handleSelectPreset("orders_only")}
            className={`
              p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between
              focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]
              ${
                policyPreset === "orders_only"
                  ? "bg-[#E8F4F0] border-[#1D725E] text-[#1D2522]"
                  : "bg-white border-[#E9ECEA] hover:bg-[#FAFBFB] text-[#55605C]"
              }
            `}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-bold text-[#1D2522]">
                Đơn mới (Khuyên dùng)
              </span>
              {policyPreset === "orders_only" && (
                <div className="w-4 h-4 rounded-full bg-[#1D725E] text-white flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5" />
                </div>
              )}
            </div>
            <p className="text-[11px] text-[#727B77] mt-1 leading-relaxed">
              Nhắc đơn ăn tại bàn và mang đi mới được tiếp nhận.
            </p>
          </button>

          {/* Preset 2: Đơn mới + Cảnh báo thanh toán */}
          <button
            type="button"
            onClick={() => handleSelectPreset("all_eligible")}
            className={`
              p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between
              focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]
              ${
                policyPreset === "all_eligible"
                  ? "bg-[#E8F4F0] border-[#1D725E] text-[#1D2522]"
                  : "bg-white border-[#E9ECEA] hover:bg-[#FAFBFB] text-[#55605C]"
              }
            `}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-bold text-[#1D2522]">
                Đơn mới + Đối soát thanh toán
              </span>
              {policyPreset === "all_eligible" && (
                <div className="w-4 h-4 rounded-full bg-[#1D725E] text-white flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5" />
                </div>
              )}
            </div>
            <p className="text-[11px] text-[#727B77] mt-1 leading-relaxed">
              Nhắc đơn mới và phát âm báo khi có giao dịch cần đối soát.
            </p>
          </button>
        </div>
      </div>

      {/* 4. Bảo mật & Quyền riêng tư (Negative Constraints Notice) */}
      <div className="p-3.5 rounded-xl bg-[#F5F6F5] border border-[#E9ECEA] flex items-start gap-2.5 text-xs text-[#55605C]">
        <ShieldCheck
          className="w-4 h-4 text-[#1D725E] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="text-[11px] leading-relaxed">
          <strong className="text-[#1D2522]">Chính sách bảo mật:</strong> Hệ
          thống không bao giờ đọc mã nhận món 6 chữ số, mã PIN bàn, thông tin
          thẻ/tài khoản ngân hàng hoặc dữ liệu cá nhân của khách hàng qua loa.
        </p>
      </div>
    </div>
  );
};
