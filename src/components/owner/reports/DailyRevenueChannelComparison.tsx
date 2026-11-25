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
    <div className="bg-white rounded-xl border border-slate-200/75 shadow-none p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">
          Kênh bán hàng (Tại bàn vs Mang đi)
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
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
              className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 flex flex-col justify-between transition-all"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isDineIn
                        ? "bg-slate-100 text-[#35977D]"
                        : "bg-slate-100 text-sky-700"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-sm text-slate-900 whitespace-nowrap">
                    {ch.channelName || ch.channelLabel || (isDineIn ? "Tại bàn" : "Mang đi")}
                  </span>
                </div>
                <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                  {share}%
                </span>
              </div>

              <div className="space-y-1 mt-1">
                <div className="text-xl font-extrabold text-[#35977D]">
                  {formatVnd(ch.netCollected)}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span>Số đơn hoàn tất:</span>
                  <span className="font-semibold text-slate-900">
                    {(ch.paidOrderCount ?? ch.orderCount ?? 0).toLocaleString("vi-VN")} đơn
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Doanh số món:</span>
                  <span className="font-medium text-slate-600">
                    {formatVnd(ch.grossItemSales)}
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mt-3">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isDineIn ? "bg-[#35977D]" : "bg-sky-600"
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
