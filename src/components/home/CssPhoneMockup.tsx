"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  UtensilsCrossed,
  CheckCircle2,
  QrCode,
  ArrowRight,
} from "lucide-react";
import type { PublicTakeawayQr } from "@/server/qr/public-takeaway";

export interface CssPhoneMockupProps {
  takeawayQr: PublicTakeawayQr | null;
  qrSvgMarkup: string | null;
}

/**
 * CssPhoneMockup — Khung điện thoại dựng hoàn toàn bằng CSS/Tailwind (H03).
 * - Hiển thị screenshot giao diện đặt món thực tế trong màn hình điện thoại.
 * - Góc nghiêng nhẹ tạo chiều sâu (perspective + transform rotate).
 * - Floating UI bao quanh: Thông tin bàn, món thực đơn thật, huy hiệu đơn hàng.
 * - Khối mã QR Mang đi thật độc lập, tương phản cao, không bị méo góc để camera quét được 100%.
 */
export const CssPhoneMockup: React.FC<CssPhoneMockupProps> = ({
  takeawayQr,
  qrSvgMarkup,
}) => {
  return (
    <div className="relative w-full max-w-[340px] sm:max-w-[400px] lg:max-w-[460px] mx-auto flex items-center justify-center py-6 sm:py-10">
      {/* 1. FLOATING PILL 1: Góc trên trái — Thông tin phục vụ tại bàn (Staggered 150ms sau Phone) */}
      <div className="absolute -top-2 left-2 sm:-left-4 z-30 animate-hero-float animation-delay-150 pointer-events-none">
        <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-white/80 shadow-[0_8px_20px_-4px_rgba(15,45,35,0.12)] text-[11px] sm:text-xs font-bold text-[#0F2D24]">
          <span className="w-2 h-2 rounded-full bg-[#1D725E] animate-pulse" />
          <span className="flex items-center gap-1.5">
            <UtensilsCrossed className="w-3.5 h-3.5 text-[#1D725E]" />
            <span>Bàn 04 · Đang dùng bữa</span>
          </span>
        </div>
      </div>

      {/* 2. FLOATING BADGE 2: Góc trên phải — Trạng thái làm món (Staggered 250ms) */}
      <div className="absolute top-10 -right-2 sm:-right-6 lg:-right-8 z-30 hidden sm:flex animate-hero-float animation-delay-250 pointer-events-none">
        <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white/95 backdrop-blur-md border border-white/80 shadow-[0_8px_20px_-4px_rgba(15,45,35,0.12)] text-xs text-[#0F2D24]">
          <div className="w-6 h-6 rounded-full bg-[#E3F6EE] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1D725E]" />
          </div>
          <div className="flex flex-col text-left">
            <span className="font-bold text-[#0F2D24] leading-tight">
              Đã nhận đơn #028
            </span>
            <span className="text-[10px] text-[#55756C] leading-tight mt-0.5">
              Bếp đang chế biến
            </span>
          </div>
        </div>
      </div>

      {/* 3. FLOATING BADGE 3: Bên trái — Món ăn thực tế từ thực đơn (Staggered 350ms) */}
      <div className="absolute bottom-24 -left-3 sm:-left-8 lg:-left-12 z-30 hidden sm:flex flex-col gap-2 animate-hero-float animation-delay-350 pointer-events-none">
        <div className="p-3 rounded-2xl bg-white/95 backdrop-blur-md border border-white/80 shadow-[0_8px_20px_-4px_rgba(15,45,35,0.12)] text-xs min-w-[165px]">
          <div className="flex items-center justify-between font-bold text-[#0F2D24] mb-1.5 pb-1 border-b border-[#EDF4F1]">
            <div className="flex items-center gap-1.5">
              <span>Món đã gọi</span>
            </div>
          </div>
          <div className="space-y-1.5 text-[11px] text-[#3A534B]">
            <div className="flex justify-between items-center">
              <span className="truncate max-w-[95px]">Cà phê sữa</span>
              <strong className="text-[#0F2D24] shrink-0 font-semibold">
                29.000đ
              </strong>
            </div>
            <div className="flex justify-between items-center">
              <span className="truncate max-w-[95px]">Trà đào</span>
              <strong className="text-[#0F2D24] shrink-0 font-semibold">
                32.000đ
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* 4. KHUNG ĐIỆN THOẠI PURE CSS (Phone Mockup với Scale & TranslateY Entrance 700ms) */}
      <div className="relative z-10 animate-hero-phone transition-transform duration-300 hover:scale-[1.01] transform -rotate-2 sm:-rotate-6 lg:-rotate-8 motion-reduce:transform-none select-none">
        {/* Vỏ ngoài điện thoại (Bezel & Frame) */}
        <div className="w-[240px] sm:w-[270px] lg:w-[280px] h-[480px] sm:h-[540px] lg:h-[560px] bg-[#121815] p-[9px] sm:p-[11px] rounded-[38px] sm:rounded-[44px] shadow-[0_25px_60px_-15px_rgba(20,60,45,0.3)] ring-1 ring-white/20 relative">
          {/* Nút bấm vật lý cạnh trái (Volume buttons) */}
          <div className="w-[3px] h-7 sm:h-8 bg-[#2A3530] absolute -left-[3px] top-20 sm:top-24 rounded-l-xs" />
          <div className="w-[3px] h-7 sm:h-8 bg-[#2A3530] absolute -left-[3px] top-30 sm:top-36 rounded-l-xs" />
          {/* Nút nguồn cạnh phải (Power button) */}
          <div className="w-[3px] h-10 sm:h-12 bg-[#2A3530] absolute -right-[3px] top-24 sm:top-28 rounded-r-xs" />

          {/* Màn hình điện thoại (Screen Area) */}
          <div className="w-full h-full rounded-[30px] sm:rounded-[34px] overflow-hidden bg-white relative border border-[#25302A]">
            {/* Dynamic Island / Notch ở cạnh trên */}
            <div className="w-20 sm:w-24 h-4 sm:h-4.5 bg-black rounded-full mx-auto absolute top-2 sm:top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center hidden justify-end pr-2">
              <div className="w-2 h-2 rounded-full bg-[#1A1A1A] border border-[#333333] flex items-center justify-center">
                <div className="w-1 h-1 rounded-full bg-[#0E2841]" />
              </div>
            </div>

            {/* Screenshot thật từ giao diện khách hàng trong repository */}
            <div className="w-full h-full relative">
              <Image
                src="/images/customer-menu-ui.webp"
                alt="Giao diện đặt món thực tế tại Phở Việt"
                fill
                sizes="(max-width: 640px) 240px, 280px"
                className="object-cover object-top"
                priority
                unoptimized
              />
            </div>

            {/* Thanh Home indicator ở cạnh dưới */}
            <div className="w-24 sm:w-28 h-1 bg-black/40 rounded-full absolute bottom-1.5 sm:bottom-2 left-1/2 -translate-x-1/2 z-30" />
          </div>
        </div>
      </div>

      {/* 5. FLOATING CARD 4: MÃ QR MANG ĐI THẬT ĐỘC LẬP (Không nghiêng, dễ quét 100%, Staggered 200ms) */}
      {takeawayQr && qrSvgMarkup && (
        <div className="absolute -bottom-4 right-1 sm:-right-4 lg:-right-8 z-30 animate-hero-float animation-delay-200">
          <div className="bg-white p-3 sm:p-3.5 rounded-2xl border-2 border-[#1D725E]/40 shadow-[0_12px_28px_-6px_rgba(20,60,45,0.2)] flex flex-col items-center text-center max-w-[155px] sm:max-w-[185px]">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-[#1D725E] mb-1.5">
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>Quét đặt Mang đi</span>
            </div>

            {/* Khung mã QR SVG thật không bị nghiêng, không blur, camera quét tức thì */}
            <div className="p-1.5 bg-white rounded-lg border border-[#E9ECEA] mb-2">
              <div
                className="w-[110px] h-[110px] sm:w-[130px] sm:h-[130px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                role="img"
                aria-label="Mã QR đặt món mang đi chính thức"
              />
            </div>

            <Link
              href={takeawayQr.path}
              className="w-full py-1.5 px-2 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.98] text-white text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              <span>Vào thực đơn</span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
