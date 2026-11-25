"use client";

import React from "react";
import { CreditCard, Banknote } from "lucide-react";
import type { DailyRevenuePaymentMethodItem } from "@contracts";
import { formatVnd } from "./date-utils";

interface DailyRevenuePaymentMethodsProps {
  paymentMethods?: DailyRevenuePaymentMethodItem[];
}

export const DailyRevenuePaymentMethods: React.FC<DailyRevenuePaymentMethodsProps> = ({
  paymentMethods,
}) => {
  if (!paymentMethods || paymentMethods.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200/75 shadow-none p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">
          Phương thức thanh toán
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Đối soát dòng tiền theo nguồn thu thực tế
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {paymentMethods.map((pm) => {
          const isCash =
            pm.method?.toLowerCase() === "cash" ||
            pm.paymentMethod?.toLowerCase().includes("cash");
          const Icon = isCash ? Banknote : CreditCard;
          const key = pm.paymentMethod || pm.method || "method";
          const count =
            pm.paidOrderCount ?? pm.orderCount ?? pm.transactionCount ?? 0;

          return (
            <div
              key={key}
              className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 border border-slate-100 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isCash
                      ? "bg-slate-100 text-amber-700"
                      : "bg-slate-100 text-[#35977D]"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900">
                    {pm.methodName || pm.methodLabel || (isCash ? "Tiền mặt" : "Chuyển khoản (payOS)")}
                  </h4>
                  <p className="text-xs text-slate-500">
                    {count.toLocaleString("vi-VN")} giao dịch
                  </p>
                </div>
              </div>

              <div className="text-right">
                <div className="text-base sm:text-lg font-bold text-[#35977D]">
                  {formatVnd(pm.netCollected)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
