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
          <span className="text-xs text-slate-500">Trạng thái quán:</span>
          <button
            type="button"
            disabled={pendingType === "master"}
            onClick={() => handleToggleMaster(!masterGate)}
            className={`h-9 px-3 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] disabled:opacity-50 cursor-pointer ${
              masterGate
                ? "bg-emerald-500/10 text-[#1B6B56] hover:bg-emerald-500/20 border-0"
                : "bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 border-0"
            }`}
            title={
              masterGate
                ? "Bấm để tạm dừng toàn bộ quán"
                : "Bấm để mở lại công tắc nhận đơn quán"
            }
          >
            {pendingType === "master" && (
              <Loader2 className="w-3 h-3 animate-spin" />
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
          className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">
            <span className="font-bold text-amber-700">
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
          className={`mb-4 p-3 rounded-xl text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 ${
            statusFeedback.type === "success"
              ? "bg-emerald-500/10 border-0 text-[#1B6B56]"
              : statusFeedback.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-600"
                : statusFeedback.type === "warning"
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-sky-50 border-sky-200 text-sky-700"
          }`}
        >
          <div className="flex items-center gap-2 flex-1">
            {statusFeedback.type === "success" && (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1B6B56]" />
            )}
            {statusFeedback.type === "error" && (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            {statusFeedback.type === "warning" && (
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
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
                className="h-8 px-3 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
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
              className="text-xs font-semibold underline px-1 py-0.5"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* DANH SÁCH 2 KÊNH TIẾP NHẬN ĐƠN PHẲNG */}
      <div className="divide-y divide-slate-100">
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
              <span className="text-xs font-semibold text-slate-500 min-w-[50px] text-right">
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
              <span className="text-xs font-semibold text-slate-500 min-w-[50px] text-right">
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
