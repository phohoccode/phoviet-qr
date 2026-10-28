"use client";

import React from "react";
import { Utensils, ShoppingBag } from "lucide-react";
import type { DailyRevenueChannelItem } from "@contracts";
import { formatVnd } from "./date-utils";

interface DailyRevenueChannelComparisonProps {
  channels: DailyRevenueChannelItem[];
}

export const DailyRevenueChannelComparison: React.FC<DailyRevenueChannelComparisonProps> = ({
  channels,
}) => {
  if (!channels || channels.length === 0) {
    return null;
  }

  const totalCollected = channels.reduce((sum, ch) => sum + (ch.netCollected || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-[#E9ECEA] shadow-2xs p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm sm:text-base font-bold text-[#1D2522]">
          Kênh bán hàng (Tại bàn vs Mang đi)
        </h3>
        <p className="text-xs text-[#727B77] mt-0.5">
          Tỷ lệ đóng góp doanh thu giữa khách ăn tại quán và mang về
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {channels.map((ch) => {
          const isDineIn = ch.channel?.toLowerCase().includes("dine");
          const Icon = isDineIn ? Utensils : ShoppingBag;
          const share =
            totalCollected > 0
              ? Number(((ch.netCollected / totalCollected) * 100).toFixed(1))
              : 0;

          return (
            <div
              key={ch.channel}
              className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                isDineIn
                  ? "bg-[#FBFDFC] border-[#E9ECEA]"
                  : "bg-[#FAFAFA] border-[#E9ECEA]"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isDineIn
                        ? "bg-[#E8F4F0] text-[#1D725E]"
                        : "bg-[#F0F9FF] text-[#026AA2]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-sm text-[#1D2522] whitespace-nowrap">
                    {ch.channelName || ch.channelLabel || (isDineIn ? "Tại bàn" : "Mang đi")}
                  </span>
                </div>
                <span className="text-xs font-bold text-[#55605C] bg-[#F1F3F2] px-2.5 py-0.5 rounded-full">
                  {share}%
                </span>
              </div>

              <div className="space-y-1 mt-1">
                <div className="text-xl font-extrabold text-[#114B3E]">
                  {formatVnd(ch.netCollected)}
                </div>
                <div className="flex items-center justify-between text-xs text-[#727B77] pt-1">
                  <span>Số đơn hoàn tất:</span>
                  <span className="font-semibold text-[#1D2522]">
                    {(ch.paidOrderCount ?? ch.orderCount ?? 0).toLocaleString("vi-VN")} đơn
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#727B77]">
                  <span>Doanh số món:</span>
                  <span className="font-medium text-[#55605C]">
                    {formatVnd(ch.grossItemSales)}
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full h-1.5 rounded-full bg-[#E9ECEA] overflow-hidden mt-3">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isDineIn ? "bg-[#35977D]" : "bg-[#0284C7]"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, share))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
