'use client';

import React from 'react';
import { Store } from 'lucide-react';
import { useScrollReveal } from '@/hooks/use-scroll-reveal';
import { MagicDotBackground } from '@/components/ui/MagicDotBackground';

export const CounterSupportSection: React.FC = () => {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>({ threshold: 0.15 });

  return (
    <section
      id="counter-support"
      className="relative overflow-hidden py-8 sm:py-10 bg-[#FAFBFB] border-b border-[#E9ECEA] scroll-mt-20"
    >
      {/* Interactive Magic Dot Background */}
      <MagicDotBackground
        color="#35977D"
        dotSize={1.1}
        spacing={20}
        baseOpacity={0.16}
        activeOpacity={0.65}
        activeDotSize={1.8}
        interactionRadius={120}
        fadeEdges={true}
        fadeStyle="vertical"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          ref={ref}
          className={`reveal-transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 ${
            isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-200 hover:scale-105">
              <Store className="w-5 h-5" aria-hidden="true" />
            </div>

            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#1D2522]">
                Không có điện thoại? Nhân viên Phở Việt luôn sẵn sàng hỗ trợ.
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#55605C] leading-relaxed max-w-2xl">
                Nếu bạn không mang theo điện thoại, điện thoại hết pin hoặc chưa
                quen thao tác, đừng ngần ngại đến quầy thu ngân. Nhân viên quán
                luôn sẵn sàng hỗ trợ bạn chọn món và nhận tiền mặt trực tiếp.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
