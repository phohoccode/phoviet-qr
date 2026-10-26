"use client";

import React from "react";
import { CircleDollarSign, Receipt, CheckCircle2, Package } from "lucide-react";
import type { DailyRevenueTotals } from "@contracts";
import { formatVnd } from "./date-utils";

interface DailyRevenueSummaryCardsProps {
  totals: DailyRevenueTotals;
}

export const DailyRevenueSummaryCards: React.FC<DailyRevenueSummaryCardsProps> = ({
  totals,
}) => {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {/* 1. Tổng thực thu — Nổi bật nhất */}
      <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 rounded-2xl bg-[#E8F4F0] border-2 border-[#A8DACD] shadow-2xs relative overflow-hidden flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#1D725E]">
            Tổng thực thu
          </span>
          <div className="w-8 h-8 rounded-xl bg-[#35977D] text-white flex items-center justify-center shrink-0">
            <CircleDollarSign className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-2xl sm:text-3xl font-extrabold text-[#114B3E] tracking-tight">
            {formatVnd(totals.netCollected)}
          </div>
          <p className="text-[11px] text-[#2D6A5D] mt-1 font-medium leading-tight">
            Tiền thực tế đã thanh toán thành công
          </p>
        </div>
      </div>

      {/* 2. Doanh số món trước điều chỉnh */}
      <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 rounded-2xl bg-white border border-[#E9ECEA] shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#727B77]">
            Doanh số món
          </span>
          <div className="w-8 h-8 rounded-xl bg-[#F7F8F7] text-[#55605C] flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-xl sm:text-2xl font-bold text-[#1D2522]">
            {formatVnd(totals.grossItemSales)}
          </div>
          <p className="text-[11px] text-[#727B77] mt-1 leading-tight">
            Tổng giá trị món trước điều chỉnh
          </p>
        </div>
      </div>

      {/* 3. Số đơn đã thanh toán */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E9ECEA] shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#727B77]">
            Đơn đã thanh toán
          </span>
          <div className="w-8 h-8 rounded-xl bg-[#F7F8F7] text-[#027A48] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-xl sm:text-2xl font-bold text-[#1D2522]">
            {totals.paidOrderCount.toLocaleString("vi-VN")}{" "}
            <span className="text-sm font-normal text-[#727B77]">đơn</span>
          </div>
          <p className="text-[11px] text-[#727B77] mt-1 leading-tight">
            Bàn đã đóng + Mang đi hoàn tất
          </p>
        </div>
      </div>

      {/* 4. Số lượng món bán */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E9ECEA] shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-[#727B77]">
            Số món đã bán
          </span>
          <div className="w-8 h-8 rounded-xl bg-[#F7F8F7] text-[#55605C] flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-xl sm:text-2xl font-bold text-[#1D2522]">
            {totals.quantitySold.toLocaleString("vi-VN")}{" "}
            <span className="text-sm font-normal text-[#727B77]">phần</span>
          </div>
          <p className="text-[11px] text-[#727B77] mt-1 leading-tight">
            Tổng sản phẩm đã phục vụ
          </p>
        </div>
      </div>
    </div>
  );
};
