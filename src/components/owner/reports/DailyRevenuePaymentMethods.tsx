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
    <div className="bg-white rounded-2xl border border-[#E9ECEA] shadow-2xs p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="text-sm sm:text-base font-bold text-[#1D2522]">
          Phương thức thanh toán
        </h3>
        <p className="text-xs text-[#727B77] mt-0.5">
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
              className="p-4 rounded-xl border border-[#E9ECEA] bg-[#FBFDFC] flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isCash
                      ? "bg-[#FEF6EE] text-[#B54708]"
                      : "bg-[#ECFDF3] text-[#027A48]"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-[#1D2522]">
                    {pm.methodName || pm.methodLabel || (isCash ? "Tiền mặt" : "Chuyển khoản (payOS)")}
                  </h4>
                  <p className="text-xs text-[#727B77]">
                    {count.toLocaleString("vi-VN")} giao dịch
                  </p>
                </div>
              </div>

              <div className="text-right">
                <div className="text-base sm:text-lg font-bold text-[#114B3E]">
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
