'use client';

import React from 'react';
import {
  UtensilsCrossed,
  KeyRound,
  PlusCircle,
} from 'lucide-react';
import { TableQrShowcase } from './TableQrShowcase';
import { useScrollReveal } from '@/hooks/use-scroll-reveal';
import { MagicDotBackground } from '@/components/ui/MagicDotBackground';

export const DineInGuideSection: React.FC = () => {
  const { ref: headerRef, isVisible: isHeaderVisible } = useScrollReveal<HTMLDivElement>({
    threshold: 0.15,
  });
  const { ref: guideRef, isVisible: isGuideVisible } = useScrollReveal<HTMLDivElement>({
    threshold: 0.15,
  });

  return (
    <section
      id="dine-in-guide"
      className="relative overflow-hidden py-12 sm:py-16 lg:py-20 border-b border-[#E9ECEA] scroll-mt-20"
    >
      {/* Interactive Magic Dot Background */}
      <MagicDotBackground
        color="#35977D"
        dotSize={1.2}
        spacing={22}
        baseOpacity={0.18}
        activeOpacity={0.7}
        activeDotSize={1.9}
        interactionRadius={130}
        fadeEdges={true}
        fadeStyle="radial"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header section phong cách Editorial với Scroll Reveal */}
        <div
          ref={headerRef}
          className={`reveal-transition max-w-2xl mb-10 sm:mb-12 ${
            isHeaderVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1D2522] tracking-tight">
            Ăn tại quán? Quét QR ngay trên bàn
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[#55605C] leading-relaxed">
            Mỗi bàn ăn đều có một mã QR dán cố định để nhân viên bưng món chính
            xác đến đúng vị trí của bạn.
          </p>
        </div>

        {/* Bố cục 2 cột: Cột trái 3 điểm hướng dẫn, Cột phải Sơ đồ bàn ăn CSS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Cột trái: 3 Điểm hướng dẫn quan trọng với Staggered Scroll Reveal */}
          <div ref={guideRef} className="lg:col-span-6 space-y-6">
            {/* Điểm 1: Ngồi bàn nào quét đúng bàn đó */}
            <div
              style={{ transitionDelay: isGuideVisible ? '0ms' : '0ms' }}
              className={`reveal-transition pb-5 border-b border-[#E9ECEA]/80 ${
                isGuideVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 hover:scale-105">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1D2522]">
                    Ngồi tại bàn nào, quét đúng QR bàn đó
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#55605C] leading-relaxed">
                    <strong className="text-[#8A4D00]">Lưu ý:</strong> Vui lòng
                    không dùng mã QR Mang đi cho khách ngồi ăn tại bàn. Hệ thống
                    cần nhận diện số bàn để nhân viên mang đúng tô phở nóng hổi
                    ra bàn của bạn.
                  </p>
                </div>
              </div>
            </div>

            {/* Điểm 2: Mã PIN bảo mật bàn (delay 90ms) */}
            <div
              style={{ transitionDelay: isGuideVisible ? '90ms' : '0ms' }}
              className={`reveal-transition pb-5 border-b border-[#E9ECEA]/80 ${
                isGuideVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 hover:scale-105">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1D2522]">
                    Mã PIN bảo vệ bàn (nếu có)
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#55605C] leading-relaxed">
                    Nếu quán đang bật chế độ bảo vệ bàn, bạn chỉ cần nhập mã PIN
                    6 số do nhân viên cung cấp để bắt đầu gọi món, tránh khách
                    ngoài bấm nhầm.
                  </p>
                </div>
              </div>
            </div>

            {/* Điểm 3: Gọi thêm món & Thanh toán (delay 180ms) */}
            <div
              style={{ transitionDelay: isGuideVisible ? '180ms' : '0ms' }}
              className={`reveal-transition ${
                isGuideVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 hover:scale-105">
                  <PlusCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1D2522]">
                    Gọi thêm món &amp; thanh toán khi kết thúc
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#55605C] leading-relaxed">
                    Thoải mái gọi thêm trà đá, quẩy giòn trong suốt bữa ăn mà
                    không cần lập bàn mới. Sau khi dùng bữa xong, bạn thanh toán
                    một lần với quán.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Cột phải: Interactive CSS Table QR Showcase (H04) */}
          <div className="lg:col-span-6">
            <TableQrShowcase />
          </div>
        </div>
      </div>
    </section>
  );
};
