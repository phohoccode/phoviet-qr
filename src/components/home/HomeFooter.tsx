'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LogIn } from 'lucide-react';
import { useScrollReveal } from '@/hooks/use-scroll-reveal';

export const HomeFooter: React.FC = () => {
  const { ref, isVisible } = useScrollReveal<HTMLElement>({ threshold: 0.1 });

  return (
    <footer
      ref={ref}
      className={`reveal-transition w-full bg-[#FFFFFF] border-t border-[#E9ECEA] py-8 sm:py-10 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pb-6 border-b border-[#F0F2F1]">
          {/* Logo & Tên hệ thống */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#1D725E] overflow-hidden flex items-center justify-center text-white shadow-2xs shrink-0">
              <Image
                src="/brand/logo.png"
                alt="Phở Việt Logo"
                width={32}
                height={32}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <span className="font-bold text-sm text-[#1D2522] tracking-tight block leading-tight">
                Phở Việt
              </span>
              <span className="text-[11px] text-[#727B77]">
                Đặt món bằng QR · Ăn tại bàn &amp; Mua mang đi
              </span>
            </div>
          </div>

          {/* Links điều hướng nhanh */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-5 text-xs font-medium text-[#55605C]">
            <a
              href="#takeaway-qr-box"
              className="min-h-9 px-1 inline-flex items-center hover:text-[#1D725E] transition-colors focus:outline-none focus-visible:underline"
            >
              Mua mang đi
            </a>
            <a
              href="#dine-in-guide"
              className="min-h-9 px-1 inline-flex items-center hover:text-[#1D725E] transition-colors focus:outline-none focus-visible:underline"
            >
              Ăn tại bàn
            </a>
            <a
              href="#how-it-works"
              className="min-h-9 px-1 inline-flex items-center hover:text-[#1D725E] transition-colors focus:outline-none focus-visible:underline"
            >
              3 bước đặt món
            </a>
            <a
              href="#counter-support"
              className="min-h-9 px-1 inline-flex items-center hover:text-[#1D725E] transition-colors focus:outline-none focus-visible:underline"
            >
              Hỗ trợ tại quầy
            </a>
            <Link
              href="/login"
              className="min-h-9 px-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D725E] hover:text-[#165B4B] transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Chủ quán</span>
            </Link>
          </div>
        </div>

        {/* Thông tin hệ thống và bản quyền */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#727B77]">
          <p>© {new Date().getFullYear()} Phở Việt. Hệ thống đặt món thông minh không chạm.</p>
          <p className="text-[11px]">Thực đơn điện tử · Quét QR tại bàn &amp; mang đi</p>
        </div>
      </div>
    </footer>
  );
};
