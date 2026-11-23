"use client";

import React, { useState } from "react";
import {
  Loader2,
  Play,
  Check,
  AlertTriangle,
  Info,
} from "lucide-react";
import type {
  VoiceNotificationSettingsCardProps,
  VoicePolicyPreset,
} from "./types";
import { SettingsSection, SettingsRow, SettingsSwitch } from "../owner/settings/SettingsFlatLayout";

/**
 * VoiceNotificationSettingsCard — Cài đặt Âm báo & Giọng nói cho Chủ quán (Modern Flat UI).
 * - Flat layout: loại bỏ card bao quanh, card lồng card, viền hộp thừa.
 * - Giữ vững hợp đồng Speech Synthesis qua Direct User Gesture và Policy Presets.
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
    <SettingsSection
      id="voice-settings-section"
      data-testid="voice-settings-card"
      className={className}
      title="Âm báo &amp; Giọng nói"
      description="Giọng nói chỉ hỗ trợ nhắc việc; tất cả đơn và cảnh báo vẫn hiển thị đầy đủ."
      headerAction={
        <div>
          {status === "on" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#E8F4F0] text-[#1D725E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1D725E] animate-pulse" />
              Đang bật
            </span>
          ) : status === "enabling" ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F0FDF4] text-[#1D725E]">
              <Loader2 className="w-3 h-3 animate-spin" />
              Đang kiểm tra
            </span>
          ) : status === "unsupported" ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F5F6F5] text-[#727B77]">
              Chưa hỗ trợ
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F7F8F7] text-[#727B77]">
              Đang tắt
            </span>
          )}
        </div>
      }
    >
        {/* THÔNG BÁO TEST THÀNH CÔNG HOẶC CẢNH BÁO */}
        {testSuccessMessage && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#E8F4F0] text-[#165B4B] text-xs font-medium flex items-center gap-1.5">
            <Check className="w-4 h-4 shrink-0 text-[#1D725E]" />
            <span>{testSuccessMessage}</span>
          </div>
        )}

        {(status === "unsupported" || Boolean(facade?.errorMessage)) && (
          <div className="mb-4 p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-[#B54708] text-xs space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B54708]" />
              <span>Chưa tìm thấy giọng đọc tiếng Việt trên thiết bị</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#55605C]">
              {facade?.errorMessage ||
                "Hệ thống đã tự động chặn phát giọng tiếng Anh để tránh đọc sai ngữ âm. Khuyên dùng trình duyệt Microsoft Edge có tích hợp sẵn giọng Hoài My / Nam Minh."}
            </p>
          </div>
        )}

        <div className="divide-y divide-[#F2F4F3]">
          {/* HÀNG 1: CÔNG TẮC BẬT GIỌNG NÓI & NÚT THỬ GIỌNG */}
          <SettingsRow
            label="Bật giọng nói trên thiết bị này"
            description="Tự động nhắc đơn mới và cảnh báo mà không cần nhìn liên tục vào màn hình."
            control={
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTestSpeech}
                  disabled={!isSupported || isTesting || status === "enabling"}
                  className="min-h-9 px-3.5 py-1.5 rounded-lg bg-[#F7F8F7] hover:bg-[#E9ECEA] text-xs font-semibold text-[#1D725E] flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                  aria-label="Thử giọng đọc tiếng Việt"
                >
                  {isTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>{isTesting ? "Đang đọc thử..." : "Thử giọng đọc"}</span>
                </button>

                <SettingsSwitch
                  checked={isEnabled}
                  disabled={!isSupported || status === "enabling"}
                  onToggle={handleToggle}
                  ariaLabel="Công tắc bật tắt giọng nói tiếng Việt"
                />
              </div>
            }
          />

          {/* HÀNG 2: TÙY CHỌN SỰ KIỆN NHẮC VIỆC */}
          <div className="py-3.5 space-y-2">
            <label className="text-xs font-bold text-[#1D2522] block">
              Loại thông báo cần nhắc
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectPreset("orders_only")}
                className={`p-3 rounded-xl border text-left transition-all select-none flex items-start justify-between cursor-pointer ${
                  policyPreset === "orders_only"
                    ? "bg-[#E8F4F0]/60 border-[#1D725E] text-[#1D2522]"
                    : "bg-white border-[#E9ECEA] hover:bg-[#FAFBFB] text-[#55605C]"
                }`}
              >
                <div>
                  <span className="text-xs font-bold block">
                    Đơn mới (Khuyên dùng)
                  </span>
                  <span className="text-[11px] text-[#727B77] mt-0.5 block leading-relaxed">
                    Nhắc đơn ăn tại bàn và mang đi mới được tiếp nhận.
                  </span>
                </div>
                {policyPreset === "orders_only" && (
                  <Check className="w-4 h-4 text-[#1D725E] shrink-0 mt-0.5 ml-2" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectPreset("all_eligible")}
                className={`p-3 rounded-xl border text-left transition-all select-none flex items-start justify-between cursor-pointer ${
                  policyPreset === "all_eligible"
                    ? "bg-[#E8F4F0]/60 border-[#1D725E] text-[#1D2522]"
                    : "bg-white border-[#E9ECEA] hover:bg-[#FAFBFB] text-[#55605C]"
                }`}
              >
                <div>
                  <span className="text-xs font-bold block">
                    Đơn mới + Đối soát thanh toán
                  </span>
                  <span className="text-[11px] text-[#727B77] mt-0.5 block leading-relaxed">
                    Nhắc đơn mới và phát âm báo khi có giao dịch cần đối soát.
                  </span>
                </div>
                {policyPreset === "all_eligible" && (
                  <Check className="w-4 h-4 text-[#1D725E] shrink-0 mt-0.5 ml-2" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* BẢO MẬT & QUYỀN RIÊNG TƯ RÚT GỌN TỐI GIẢN */}
        <div className="pt-2 text-[11px] text-[#727B77] flex items-start gap-1.5 leading-relaxed">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#A0A8A5]" />
          <span>
            <strong className="text-[#55605C]">Chính sách bảo mật:</strong> Hệ
            thống không bao giờ đọc mã nhận món 6 chữ số, mã PIN bàn, thông tin
            thẻ/tài khoản ngân hàng hoặc dữ liệu cá nhân của khách hàng qua loa.
          </span>
        </div>
      </SettingsSection>
  );
};
