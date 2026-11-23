"use client";

import React from "react";
import { useStoreAdmission } from "./use-store-admission";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Loader2,
} from "lucide-react";
import type { OrderAdmissionType } from "../../shared/admission-types";
import type { OrderingSettingsView } from "@contracts";
import { StoreAdmissionSkeleton } from "../OwnerTabSkeletons";
import { SettingsSection, SettingsRow, SettingsSwitch } from "./SettingsFlatLayout";

export interface StoreAdmissionControlCardProps {
  /** Supplied by the dashboard; null means it owns the read but has no snapshot. */
  ordering?: OrderingSettingsView | null;
  onSettingsUpdated?: (settings: OrderingSettingsView) => void;
  masterAccepting?: boolean;
  dineInAccepting?: boolean;
  takeawayAccepting?: boolean;
  initialVersion?: number;
  isLoading?: boolean;
  onToggleAdmission?: (
    type: OrderAdmissionType | "master",
    accepting: boolean,
  ) => Promise<boolean>;
  className?: string;
}

/**
 * StoreAdmissionControlCard — Điều khiển trạng thái tiếp nhận đơn hàng quán (Modern Flat UI).
 * - Flat layout: không card bao quanh, không card lồng card, không shadow thừa.
 * - Điều khiển trực tiếp bằng Switch và hàng cài đặt tối giản.
 * - Bảo toàn 100% logic FIFO, effective availability (masterGate && typeFlag), idempotency replay.
 */
export const StoreAdmissionControlCard: React.FC<StoreAdmissionControlCardProps> = ({
  ordering,
  onSettingsUpdated,
  masterAccepting = ordering?.acceptingOrders ?? true,
  dineInAccepting = ordering?.acceptDineIn ?? true,
  takeawayAccepting = ordering?.acceptTakeaway ?? true,
  initialVersion = ordering?.version ?? 1,
  isLoading,
  onToggleAdmission,
  className = "",
}) => {
  const {
    masterGate,
    rawDineIn,
    rawTakeaway,
    pendingType,
    uncertainCommand,
    statusFeedback,
    setStatusFeedback,
    setUncertainCommand,
    isDineInOpen,
    isTakeawayOpen,
    handleToggleChannel,
    handleToggleMaster,
  } = useStoreAdmission({
    ordering,
    onSettingsUpdated,
    masterAccepting,
    dineInAccepting,
    takeawayAccepting,
    initialVersion,
    onToggleAdmission,
  });

  if (isLoading) {
    return <StoreAdmissionSkeleton className={className} />;
  }

  return (
    <SettingsSection
      id="store-admission-section"
      title="Tiếp nhận đơn hàng quán (Admission Control)"
      description="Tạm dừng hoặc mở nhận đơn độc lập giữa khách dùng tại bàn và mua mang đi khi quán đông."
      className={className}
      headerAction={
        <div className="flex items-center gap-2">
          <span className="text-xs text-[#727B77]">Trạng thái quán:</span>
          <button
            type="button"
            disabled={pendingType === "master"}
            onClick={() => handleToggleMaster(!masterGate)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-50 cursor-pointer ${
              masterGate
                ? "bg-[#E8F4F0] text-[#1D725E] hover:bg-[#D5ECE5]"
                : "bg-[#FEF3F2] text-[#B42318] hover:bg-[#FEE4E2]"
            }`}
            title={
              masterGate
                ? "Bấm để tạm dừng toàn bộ quán"
                : "Bấm để mở lại công tắc nhận đơn quán"
            }
          >
            {pendingType === "master" ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <span
                className={`w-2 h-2 rounded-full ${
                  masterGate ? "bg-[#1D725E]" : "bg-[#B42318]"
                }`}
              />
            )}
            <span>{masterGate ? "Đang nhận đơn" : "Tạm ngừng nhận đơn"}</span>
          </button>
        </div>
      }
    >
      {/* CẢNH BÁO KHI MASTER GATE ĐANG TẮT */}
      {!masterGate && (
        <div
          role="status"
          className="mb-4 p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-xs text-[#8A4D00] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-[#B54708] shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <span className="font-bold text-[#B54708]">
              Quán đang tạm ngừng nhận đơn.{" "}
            </span>
            <span>
              Cả hai hình thức Tại bàn và Mang đi đều đang tạm dừng. Bật lại một
              trong hai hình thức để tiếp tục nhận đơn.
            </span>
          </div>
        </div>
      )}

      {/* THÔNG BÁO PHẢN HỒI KÈM NÚT RETRY CHO UNCERTAIN MUTATIONS */}
      {statusFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`mb-4 p-3 rounded-xl border text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 ${
            statusFeedback.type === "success"
              ? "bg-[#E8F4F0] border-[#C6E7DC] text-[#1D725E]"
              : statusFeedback.type === "error"
                ? "bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]"
                : statusFeedback.type === "warning"
                  ? "bg-[#FEF6EE] border-[#F9DBAF] text-[#8A4D00]"
                  : "bg-[#F0F9FF] border-[#B9E6FE] text-[#026AA2]"
          }`}
        >
          <div className="flex items-center gap-2 flex-1">
            {statusFeedback.type === "success" && (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1D725E]" />
            )}
            {statusFeedback.type === "error" && (
              <AlertCircle className="w-4 h-4 shrink-0 text-[#B42318]" />
            )}
            {statusFeedback.type === "warning" && (
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B54708]" />
            )}
            <span>{statusFeedback.text}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            {statusFeedback.canRetry && uncertainCommand && (
              <button
                type="button"
                onClick={() => {
                  if (uncertainCommand.type === "master") {
                    handleToggleMaster(uncertainCommand.targetState, true);
                  } else {
                    handleToggleChannel(
                      uncertainCommand.type,
                      uncertainCommand.targetState,
                      true,
                    );
                  }
                }}
                className="h-7 px-2.5 rounded-lg bg-[#B54708] hover:bg-[#8A4D00] text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Thử lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setStatusFeedback(null);
                setUncertainCommand(null);
              }}
              className="text-[11px] font-bold underline px-1 py-0.5"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* DANH SÁCH 2 KÊNH TIẾP NHẬN ĐƠN PHẲNG */}
      <div className="divide-y divide-[#F2F4F3]">
        {/* 1. DÙNG TẠI BÀN */}
        <SettingsRow
          label="Dùng tại bàn"
          description={
            <span>
              QR cố định gắn bàn ·{" "}
              {isDineInOpen
                ? "Khách tại bàn có thể đặt món"
                : !masterGate && rawDineIn
                  ? "Tạm dừng (do công tắc tổng đang tắt)"
                  : "Khách chỉ có thể xem menu"}
            </span>
          }
          control={
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-[#727B77] min-w-[50px] text-right">
                {isDineInOpen ? "Đang bật" : "Mở lại"}
              </span>
              <SettingsSwitch
                checked={isDineInOpen}
                isLoading={pendingType === "dine_in"}
                disabled={pendingType === "dine_in"}
                ariaLabel={
                  isDineInOpen
                    ? "Tạm dừng nhận đơn tại bàn"
                    : "Mở lại nhận đơn tại bàn"
                }
                onToggle={() => handleToggleChannel("dine_in", !isDineInOpen)}
              />
            </div>
          }
        />

        {/* 2. MUA MANG ĐI */}
        <SettingsRow
          label="Mua mang đi"
          description={
            <span>
              QR quầy thanh toán VietQR ·{" "}
              {isTakeawayOpen
                ? "Khách có thể tạo mã VietQR"
                : !masterGate && rawTakeaway
                  ? "Tạm dừng (do công tắc tổng đang tắt)"
                  : "Khách chỉ có thể xem menu"}
            </span>
          }
          control={
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-[#727B77] min-w-[50px] text-right">
                {isTakeawayOpen ? "Đang bật" : "Mở lại"}
              </span>
              <SettingsSwitch
                checked={isTakeawayOpen}
                isLoading={pendingType === "takeaway"}
                disabled={pendingType === "takeaway"}
                ariaLabel={
                  isTakeawayOpen
                    ? "Tạm dừng nhận đơn mang đi"
                    : "Mở lại nhận đơn mang đi"
                }
                onToggle={() => handleToggleChannel("takeaway", !isTakeawayOpen)}
              />
            </div>
          }
        />
      </div>
    </SettingsSection>
  );
};
