"use client";

import React from "react";
import { AlertTriangle, BellRing, CheckCircle2, ChefHat, Clock, XCircle } from "lucide-react";
import type { OrderDetail, OrderStatus } from "../../../../docs/contracts/types";
import { ORDER_STATUS_LABELS } from "../../../../docs/contracts/types";

type OrderTrackingStep = {
  status: OrderStatus;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
};

const STEP_ORDER: OrderTrackingStep[] = [
  {
    status: "accepted",
    label: "Đã nhận đơn",
    desc: "Quán đã tiếp nhận",
    icon: Clock,
  },
  {
    status: "preparing",
    label: "Đang chế biến",
    desc: "Bếp đang làm món",
    icon: ChefHat,
  },
  {
    status: "ready",
    label: "Sẵn sàng",
    desc: "Món đã sẵn sàng",
    icon: BellRing,
  },
  {
    status: "completed",
    label: "Đã phục vụ",
    desc: "Hoàn tất phục vụ",
    icon: CheckCircle2,
  },
];

type Props = {
  order: OrderDetail;
  isHold: boolean;
  children?: React.ReactNode;
};

export const OrderTrackingStatusPanel: React.FC<Props> = ({
  order,
  isHold,
  children,
}) => {
  const isCancelled = order.status === "cancelled";
  const currentStepIdx = STEP_ORDER.findIndex(step => step.status === order.status);
  return (
    <div className="p-4 bg-[#FAFBFB] border-b border-[#E9ECEA] space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
          Trạng thái đơn hàng
        </span>
        <span className="text-xs font-bold text-[#1D725E]">
          {ORDER_STATUS_LABELS[order.status] || order.status}
        </span>
      </div>

      {isHold && (
        <div className="p-4 rounded-2xl bg-[#FEF3F2] border border-[#FECDCA] text-[#D92D20] space-y-2 animate-dialog-card-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0 text-[#D92D20]" />
            <span className="text-sm font-bold">Đơn hàng đang chờ đối soát thanh toán</span>
          </div>
          <p className="text-xs text-[#55605C] leading-relaxed">
            Giao dịch thanh toán phát sinh thông tin cần đối soát lại với ngân hàng
            (paymentReviewRequired). Quán đang kiểm tra lại giao dịch và sẽ chuẩn bị món
            ngay sau khi hoàn tất đối soát.
          </p>
        </div>
      )}

      {isCancelled ? (
        <div className="p-4 rounded-2xl bg-[#FEF3F2] border border-[#FECDCA] text-[#D92D20] space-y-2">
          <div className="flex items-center gap-2">
            <XCircle className="w-5 h-5 shrink-0" />
            <span className="text-sm font-bold">Đơn hàng đã bị hủy</span>
          </div>
          <p className="text-xs text-[#55605C] leading-relaxed">
            Đơn hàng này đã được quán hủy. Quý khách vui lòng liên hệ nhân viên phục vụ tại bàn nếu cần hỗ trợ.
          </p>
        </div>
      ) : (
        <div className="py-2">
          <div className="grid grid-cols-4 gap-2 relative">
            {STEP_ORDER.map((step, idx) => {
              const StepIcon = step.icon;
              const isCompleted = currentStepIdx > idx;
              const isCurrent = currentStepIdx === idx;
              return (
                <div key={step.status} className="flex flex-col items-center text-center">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                    isCompleted
                      ? "bg-[#1D725E] text-white shadow-xs"
                      : isCurrent
                        ? "bg-[#E8F4F0] border-2 border-[#1D725E] text-[#1D725E] shadow-sm"
                        : "bg-[#F0F2F1] text-[#A0A8A5]"
                  }`}>
                    <StepIcon className="w-5 h-5" />
                  </div>
                  <span className={`text-[11px] font-bold mt-2 leading-tight ${
                    isCurrent ? "text-[#1D725E]" : isCompleted ? "text-[#1D2522]" : "text-[#A0A8A5]"
                  }`}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 p-3 rounded-xl bg-white border border-[#E9ECEA] flex items-center justify-between text-xs">
            <span className="text-[#727B77]">Tiến độ hiện tại:</span>
            <span className="font-bold text-[#1D725E]">{STEP_ORDER[currentStepIdx]?.desc || "Đang xử lý"}</span>
          </div>

          {order.status === "ready" && order.type === "dine_in" && (
            <div className="mt-3 p-4 rounded-2xl bg-[#EFF8FF] border border-[#B2DDFF] space-y-2 text-[#175CD3] animate-dialog-card-in">
              <div className="flex items-center gap-2">
                <BellRing className="w-5 h-5 text-[#175CD3] animate-bounce shrink-0" />
                <span className="text-sm font-bold">Món ăn đã sẵn sàng phục vụ</span>
              </div>
              <p className="text-xs text-[#175CD3]/90 leading-relaxed">
                Nhân viên đang mang món ăn đến bàn của quý khách. Chúc quý khách ngon miệng!
              </p>
            </div>
          )}

          {children && <div className="mt-3">{children}</div>}
        </div>
      )}
    </div>
  );
};
