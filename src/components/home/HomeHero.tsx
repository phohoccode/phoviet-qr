"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowDown } from "lucide-react";
import { generateQrMatrix, matrixToSvg } from "@/lib/qr/qr-code";
import type { PublicTakeawayQr } from "@/server/qr/public-takeaway";
import { CssPhoneMockup } from "./CssPhoneMockup";
import { TypewriterHeadline } from "./TypewriterHeadline";
import { MagicDotBackground } from "@/components/ui/MagicDotBackground";

export interface HomeHeroProps {
  takeawayQr: PublicTakeawayQr | null;
}

/**
 * HomeHero — Gradient Split Hero + Floating UI Showcase (H03)
 *
 * Phong cách Modern SaaS Landing Page bám sát layout tham khảo:
 * - Nền Soft Mesh Gradient xanh ngọc, xanh lá nhạt và trắng dịu mắt.
 * - Cột trái: Headline lớn "Quét QR. Gọi món thật dễ dàng.", mô tả 2 hình thức (Ăn tại bàn & Mang đi),
 *   CTA chính "Mở thực đơn Mang đi", CTA phụ "Hướng dẫn ăn tại bàn", cùng 3 thông số dịch vụ.
 * - Cột phải: CSS Phone Mockup nghiêng nhẹ hiển thị screenshot giao diện thật từ repository,
 *   kèm các Floating UI badges xung quanh và khối QR Mang đi thật không méo để quét camera.
 */
export const HomeHero: React.FC<HomeHeroProps> = ({ takeawayQr }) => {
  let qrSvgMarkup: string | null = null;
  if (takeawayQr?.url) {
    try {
      const matrix = generateQrMatrix(takeawayQr.url);
      qrSvgMarkup = matrixToSvg(matrix, {
        margin: 4,
        size: 160,
        fgColor: "#121815",
        bgColor: "#FFFFFF",
      });
    } catch {
      qrSvgMarkup = null;
    }
  }

  return (
    <section className="relative overflow-hidden pt-24 pb-16 sm:pt-28 sm:pb-24 lg:pt-32 lg:pb-28 bg-[radial-gradient(ellipse_100%_100%_at_20%_15%,#E7F7ED_0%,#C8EFE2_45%,#BEE9DD_70%,#DDF3EC_100%)] border-b border-[#CBE8DC]">
      {/* Decorative ambient background glow orbs */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#B2EBDC]/60 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-1/2 -right-20 w-96 h-96 rounded-full bg-[#99E3D0]/40 blur-3xl"
        aria-hidden="true"
      />

      {/* Interactive Magic Dot Background (H03 Modern SaaS) */}
      <MagicDotBackground
        color="#1D725E"
        dotSize={1.2}
        spacing={22}
        baseOpacity={0.22}
        activeOpacity={0.75}
        activeDotSize={2.0}
        interactionRadius={135}
        fadeEdges={true}
        fadeStyle="radial"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* CỘT TRÁI: SaaS Headline, Description, CTAs, Authentic Value Props */}
          <div className="lg:col-span-7 flex flex-col items-start">
            {/* H1 Headline: Infinite Loop Typewriter Animation (H06) */}
            <div className="animate-hero-fade-up w-full">
              <TypewriterHeadline />
            </div>

            {/* Mô tả ngắn về hai hình thức Ăn tại bàn và Mang đi - delay 80ms */}
            <p className="animate-hero-fade-up animation-delay-80 mt-4 sm:mt-5 text-base sm:text-lg text-[#375249] leading-relaxed max-w-xl font-normal">
              Thực khách tự xem thực đơn, chọn món và gửi đơn trực tiếp trên
              điện thoại mà không cần tải ứng dụng. Phục vụ nhanh chóng và chuẩn
              xác cho cả khách ngồi tại bàn và khách mua mang đi.
            </p>

            {/* Nhóm nút CTA: CTA chính "Mở thực đơn Mang đi" & CTA phụ "Hướng dẫn ăn tại bàn" - delay 160ms */}
            <div className="animate-hero-fade-up animation-delay-160 mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
              <Link
                href={takeawayQr?.path ?? "#counter-support"}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full text-base font-bold bg-[#0F382C] hover:bg-[#165342] text-white shadow-md hover:shadow-lg transition-all active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F382C]"
              >
                <span>Mở thực đơn Mang đi</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>

              <a
                href="#dine-in-guide"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full text-base font-semibold text-[#0F382C] bg-white/70 hover:bg-white/95 border border-[#BCE1D4] shadow-xs transition-all active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F382C]"
              >
                <span>Hướng dẫn ăn tại bàn</span>
                <ArrowDown
                  className="w-4 h-4 text-[#165342]"
                  aria-hidden="true"
                />
              </a>
            </div>

            {/* 3 giá trị cốt lõi / Thống kê dịch vụ - delay 250ms */}
            <div className="animate-hero-fade-up animation-delay-250 mt-10 sm:mt-12 pt-7 border-t border-[#BEE3D6]/70 w-full grid grid-cols-3 gap-3 sm:gap-6">
              <div>
                <div className="text-xl sm:text-2xl lg:text-3xl font-black text-[#0F2D24] tracking-tight">
                  Không cần tải ứng dụng
                </div>
                <div className="text-xs sm:text-sm text-[#416358] font-medium mt-0.5">
                  Không cần cài đặt
                </div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl lg:text-3xl font-black text-[#0F2D24] tracking-tight">
                  Tại bàn
                </div>
                <div className="text-xs sm:text-sm text-[#416358] font-medium mt-0.5">
                  Mã QR riêng từng bàn
                </div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl lg:text-3xl font-black text-[#0F2D24] tracking-tight">
                  Mang đi
                </div>
                <div className="text-xs sm:text-sm text-[#416358] font-medium mt-0.5">
                  VietQR hoặc tiền mặt
                </div>
              </div>
            </div>
          </div>

          {/* CỘT PHẢI: CSS Phone Mockup + Floating UI Showcase + Real QR Card */}
          <div className="lg:col-span-5 flex items-center justify-center relative w-full">
            <CssPhoneMockup takeawayQr={takeawayQr} qrSvgMarkup={qrSvgMarkup} />
          </div>
        </div>
      </div>
    </section>
  );
};
