'use client';

import React from 'react';
import { QrCode, Utensils, CheckCircle2 } from 'lucide-react';
import { useScrollReveal } from '@/hooks/use-scroll-reveal';
import { MagicDotBackground } from '@/components/ui/MagicDotBackground';

interface StepData {
  step: string;
  title: string;
  description: string;
  icon: typeof QrCode;
}

const steps: StepData[] = [
  {
    step: '01',
    title: 'Quét mã QR',
    description:
      'Ăn tại bàn: quét mã dán trên bàn bạn ngồi. Mua mang đi: quét mã trên trang này hoặc bấm nút Mở thực đơn.',
    icon: QrCode,
  },
  {
    step: '02',
    title: 'Chọn món yêu thích',
    description:
      'Xem thực đơn có ảnh và giá rõ ràng, chọn món, ghi chú khẩu vị (ít cay, không hành...) rồi bấm gửi đơn.',
    icon: Utensils,
  },
  {
    step: '03',
    title: 'Thanh toán & nhận món',
    description:
      'Ăn tại bàn: nhân viên phục vụ tận bàn, thanh toán khi kết thúc. Mua mang đi: thanh toán VietQR hoặc tiền mặt tại quầy.',
    icon: CheckCircle2,
  },
];

/**
 * StepItem — Mỗi bước có Scroll Reveal riêng biệt (kích hoạt độc lập trên mobile, stagger trên desktop)
 */
const StepItem: React.FC<{
  item: StepData;
  index: number;
}> = ({ item, index }) => {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>({ threshold: 0.15 });
  const Icon = item.icon;

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: isVisible ? `${index * 100}ms` : '0ms',
      }}
      className={`reveal-transition ${index > 0 ? 'pt-8 md:pt-0' : ''} flex flex-col justify-between ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
      }`}
    >
      <div>
        {/* Số lớn + Icon nhỏ thanh lịch */}
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#E9ECEA]/80">
          <span className="text-3xl sm:text-4xl font-extrabold text-[#1D725E] font-mono tracking-tight">
            {item.step}
          </span>
          <div className="w-8 h-8 rounded-lg bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center transition-transform duration-200 hover:scale-105">
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>

        {/* Tiêu đề & Nội dung rõ ràng */}
        <h3 className="text-base sm:text-lg font-bold text-[#1D2522]">
          {item.title}
        </h3>
        <p className="mt-2 text-xs sm:text-sm text-[#55605C] leading-relaxed">
          {item.description}
        </p>
      </div>
    </div>
  );
};

export const HowItWorksSection: React.FC = () => {
  const { ref: headerRef, isVisible: isHeaderVisible } = useScrollReveal<HTMLDivElement>({
    threshold: 0.15,
  });

  return (
    <section
      id="how-it-works"
      className="relative overflow-hidden py-12 sm:py-16 lg:py-20 border-b border-[#E9ECEA] scroll-mt-20"
    >
      {/* Interactive Magic Dot Background */}
      <MagicDotBackground
        color="#35977D"
        dotSize={1.2}
        spacing={24}
        baseOpacity={0.18}
        activeOpacity={0.7}
        activeDotSize={1.9}
        interactionRadius={130}
        fadeEdges={true}
        fadeStyle="radial"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Tiêu đề mục tối giản với Scroll Reveal */}
        <div
          ref={headerRef}
          className={`reveal-transition max-w-2xl mb-10 sm:mb-14 ${
            isHeaderVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <span className="text-xs font-bold text-[#1D725E] uppercase tracking-wider block mb-2">
            Hướng dẫn sử dụng
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1D2522] tracking-tight">
            Chỉ 3 bước đơn giản trên điện thoại
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[#55605C]">
            Không cần tải app · Không cần tạo tài khoản · Thao tác thẳng trên trình duyệt
          </p>
        </div>

        {/* 3 Bước nằm trên 1 hàng (Desktop) / Xếp dọc ngăn cách bằng divider nhẹ (Mobile) - Staggered 80-120ms */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 lg:gap-14 divide-y md:divide-y-0 divide-[#E9ECEA]">
          {steps.map((item, index) => (
            <StepItem key={item.step} item={item} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
};
