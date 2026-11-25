"use client";

/**
 * TAKEAWAY PICKUP CARD
 *
 * Thẻ thông tin nhận món mang đi cho khách hàng:
 * - Hiển thị số phiếu (#011) và hướng dẫn theo trạng thái chế biến:
 *   + 'accepted' / 'preparing': Thông báo bếp đang chuẩn bị, sẽ báo khi sẵn sàng.
 *   + 'ready': Nhấn mạnh "Món của bạn đã sẵn sàng!" & "Vui lòng đến quầy nhận món".
 *   + 'completed': Hiển thị "Đã nhận món tại quầy" cùng thời gian hoàn tất.
 */

import React from "react";
import {
  BellRing,
  CheckCircle2,
  Sparkles,
  PackageCheck,
} from "lucide-react";
import type { OrderStatus } from "../../../../docs/contracts/types";
import { Badge } from "@/components/ui";

export interface TakeawayPickupCardProps {
  ticketNo: number | null;
  orderStatus: OrderStatus;
  completedAt?: string | null;
  className?: string;
}

export const TakeawayPickupCard: React.FC<TakeawayPickupCardProps> = ({
  ticketNo,
  orderStatus,
  completedAt,
  className = "",
}) => {
  const ticketDisplay =
    ticketNo !== null && ticketNo !== undefined
      ? `#${String(ticketNo).padStart(3, "0")}`
      : null;

  if (orderStatus === "completed") {
    return (
      <section
        role="region"
        aria-label="Thông tin nhận món đã hoàn thành"
        className={`bg-white rounded-2xl border border-[#C2E4C2] p-4 sm:p-5 shadow-xs ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#EAF5EA] text-[#1E561E] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1E561E]">
                Đã nhận món tại quầy
              </h3>
              <p className="text-[11px] text-[#55605C]">
                {completedAt
                  ? `Hoàn tất lúc: ${new Date(completedAt).toLocaleTimeString(
                      "vi-VN",
                      {
                        hour: "2-digit",
                        minute: "2-digit",
                      },
                    )}`
                  : "Cảm ơn quý khách đã ủng hộ quán!"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {ticketDisplay && (
              <span className="text-xs font-bold text-[#1E561E] tabular-nums">
                {ticketDisplay}
              </span>
            )}
            <Badge variant="success" size="sm">
              Đã giao
            </Badge>
          </div>
        </div>
      </section>
    );
  }

  if (orderStatus === "ready") {
    return (
      <section
        role="region"
        aria-label="Món đã sẵn sàng nhận tại quầy"
        className={`bg-gradient-to-b from-[#EFF8FF] to-white rounded-2xl border-2 border-[#B2DDFF] p-4 sm:p-5 shadow-sm space-y-2 animate-dialog-card-in ${className}`}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#175CD3] text-white flex items-center justify-center shrink-0 shadow-xs animate-bounce">
            <BellRing className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Badge variant="info" size="sm" icon={<Sparkles className="w-3 h-3" />}>
                Sẵn sàng
              </Badge>
              {ticketDisplay && (
                <span className="text-xs font-bold text-[#175CD3] tabular-nums">
                  Số phiếu {ticketDisplay}
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#101828] mt-1 leading-snug">
              Món của bạn đã sẵn sàng!
            </h3>
            <p className="text-xs text-[#175CD3] font-semibold mt-0.5">
              Vui lòng đến quầy nhận món{ticketDisplay ? ` (${ticketDisplay})` : ""}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      role="region"
      aria-label="Thông tin nhận món đang chuẩn bị"
      className={`bg-white rounded-2xl border border-[#E9ECEA] p-4 sm:p-5 shadow-xs space-y-2.5 ${className}`}
    >
      <div className="flex items-center justify-between border-b border-[#E9ECEA] pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
            <PackageCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#1D2522] uppercase tracking-wider">
              Thông tin nhận món mang đi
            </h3>
            <p className="text-[11px] text-[#727B77]">
              Nhận tại quầy khi hoàn tất chế biến
            </p>
          </div>
        </div>

        {ticketDisplay && (
          <Badge variant="brand" size="md">
            Số phiếu {ticketDisplay}
          </Badge>
        )}
      </div>

      <p className="text-[11px] text-[#55605C] leading-relaxed">
        Bếp đang chế biến đơn hàng của bạn. Khi món sẵn sàng, thông báo sẽ xuất hiện ngay trên màn hình này để bạn đến quầy nhận món.
      </p>
    </section>
  );
};
