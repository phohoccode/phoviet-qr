"use client";

import React from "react";
import { AlertTriangle, Info } from "lucide-react";
import type { DailyRevenueReconciliation } from "@contracts";
import { formatVnd } from "./date-utils";

export interface DailyRevenueReconciliationBannerProps {
  reconciliation: DailyRevenueReconciliation;
  netCollected?: number;
  className?: string;
}

export const DailyRevenueReconciliationBanner: React.FC<
  DailyRevenueReconciliationBannerProps
> = ({ reconciliation }) => {
  const hasDifference = reconciliation.difference !== 0;
  const hasUnallocated = (reconciliation.unallocatedAdjustments ?? 0) > 0;
  const hasWarnings = Boolean(
    reconciliation.warnings && reconciliation.warnings.length > 0,
  );
  const noRefundSupport = reconciliation.refundSupport === false;

  // Nếu không có bất kỳ vấn đề đối soát nào thì không cần hiện banner
  if (!hasDifference && !hasUnallocated && !hasWarnings && !noRefundSupport) {
    return null;
  }

  return null;

  return (
    <div
      role="alert"
      className="p-4 sm:p-5 rounded-2xl bg-[#FEF6EE] border border-[#F9DBAF] text-[#8A4D00] shadow-2xs space-y-3"
    >
      <div className="flex items-start gap-3">
        <div className="p-1.5 rounded-lg bg-[#FEE4E2] text-[#B54708] shrink-0 mt-0.5">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <h4 className="text-sm font-bold text-[#8A4D00] flex items-center gap-2">
            Lưu ý đối soát số liệu doanh thu
          </h4>
          <p className="text-xs text-[#8A4D00]/90 mt-0.5 leading-relaxed">
            Hệ thống phát hiện khoản chênh lệch hoặc khoản điều chỉnh chưa phân
            bổ vào danh mục món. Số liệu báo cáo phản ánh thực tế dòng tiền,
            không tự ý làm tròn hay bù trừ.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        {hasDifference && (
          <div className="p-3 rounded-xl bg-white/80 border border-[#F9DBAF] text-xs">
            <span className="font-semibold text-[#8A4D00]">
              Chênh lệch thực thu vs tổng món:{" "}
            </span>
            <span className="font-bold text-[#B54708]">
              {formatVnd(reconciliation.difference)}
            </span>
            <p className="text-[11px] text-[#727B77] mt-0.5">
              (Thực thu ngân hàng/tiền mặt khác với tổng giá bán các món)
            </p>
          </div>
        )}

        {hasUnallocated && (
          <div className="p-3 rounded-xl bg-white/80 border border-[#F9DBAF] text-xs">
            <span className="font-semibold text-[#8A4D00]">
              Khoản điều chỉnh chưa phân bổ:{" "}
            </span>
            <span className="font-bold text-[#B54708]">
              {formatVnd(reconciliation.unallocatedAdjustments)}
            </span>
            <p className="text-[11px] text-[#727B77] mt-0.5">
              (Bao gồm giảm giá tổng đơn, phụ thu lễ Tết, tiền tip hoặc phí làm
              tròn)
            </p>
          </div>
        )}
      </div>

      {hasWarnings && (
        <div className="space-y-1.5 pt-1">
          <span className="text-xs font-semibold text-[#8A4D00] block">
            Chi tiết các cảnh báo từ hệ thống:
          </span>
          <ul className="list-disc list-inside space-y-1 text-xs text-[#8A4D00]/90 pl-1">
            {reconciliation.warnings?.map((w, idx) => (
              <li key={idx} className="leading-relaxed">
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      {noRefundSupport && (
        <div className="flex items-center gap-2 text-xs text-[#8A4D00]/80 pt-1 border-t border-[#F9DBAF]/50">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>
            Hệ thống thanh toán chưa tích hợp hoàn tiền tự động vào phân bổ danh
            mục. Vui lòng đối soát các khoản hoàn thủ công.
          </span>
        </div>
      )}
    </div>
  );
};
