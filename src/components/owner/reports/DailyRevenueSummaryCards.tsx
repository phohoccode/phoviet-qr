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
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
      {/* 1. Tổng thực thu — Nổi bật với KPI màu thương hiệu trên nền trắng trung tính chuẩn POS */}
      <div className="col-span-2 sm:col-span-1 p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none relative overflow-hidden flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Tổng thực thu
          </span>
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0">
            <CircleDollarSign className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-2xl md:text-3xl font-bold text-[#35977D] tracking-tight tabular-nums">
            {formatVnd(totals.netCollected)}
          </div>
          <p className="text-xs font-normal text-slate-500 mt-1 leading-normal">
            Tiền thực tế đã thanh toán thành công
          </p>
        </div>
      </div>

      {/* 2. Doanh số món trước điều chỉnh */}
      <div className="col-span-2 sm:col-span-1 p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-500">
            Doanh số món
          </span>
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatVnd(totals.grossItemSales)}
          </div>
          <p className="text-xs font-normal text-slate-500 mt-1 leading-normal">
            Tổng giá trị món trước điều chỉnh
          </p>
        </div>
      </div>

      {/* 3. Số đơn đã thanh toán */}
      <div className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-500">
            Đơn đã thanh toán
          </span>
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {totals.paidOrderCount.toLocaleString("vi-VN")}{" "}
            <span className="text-sm font-normal text-slate-500">đơn</span>
          </div>
          <p className="text-xs font-normal text-slate-500 mt-1 leading-normal">
            Bàn đã đóng + Mang đi hoàn tất
          </p>
        </div>
      </div>

      {/* 4. Số lượng món bán */}
      <div className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col justify-between">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-500">
            Số món đã bán
          </span>
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-1">
          <div className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {totals.quantitySold.toLocaleString("vi-VN")}{" "}
            <span className="text-sm font-normal text-slate-500">phần</span>
          </div>
          <p className="text-xs font-normal text-slate-500 mt-1 leading-normal">
            Tổng sản phẩm đã phục vụ
          </p>
        </div>
      </div>
    </div>
  );
};
