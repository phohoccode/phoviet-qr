'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LogIn } from 'lucide-react';

export const HomeHeader: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 -mb-16 w-full transition-all duration-300 ease-in-out ${
        isScrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-[#E9ECEA] shadow-xs'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Logo & Tên thương hiệu */}
        <Link
          href="/"
          className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] rounded-xl p-1 -m-1 transition-transform active:scale-95"
          aria-label="Phở Việt — Về đầu trang"
        >
          <div className="w-9 h-9 rounded-xl bg-[#1D725E] overflow-hidden flex items-center justify-center text-white shadow-2xs shrink-0">
            <Image
              src="/brand/logo.png"
              alt="Phở Việt Logo"
              width={36}
              height={36}
              className="w-full h-full object-cover"
              priority
            />
          </div>
          <div className="flex flex-col">
            <span
              className={`font-bold text-base tracking-tight leading-tight transition-colors duration-200 ${
                isScrolled ? 'text-[#1D2522]' : 'text-[#0F2D24]'
              }`}
            >
              Phở Việt
            </span>
            <span
              className={`text-[11px] font-medium leading-none transition-colors duration-200 ${
                isScrolled ? 'text-[#727B77]' : 'text-[#2D5E50]'
              }`}
            >
              Đặt món bằng QR
            </span>
          </div>
        </Link>

        {/* Liên kết điều hướng nhanh theo hành động */}
        <nav
          className="hidden md:flex items-center gap-1 text-xs font-semibold"
          aria-label="Điều hướng trang chủ"
        >
          <a
            href="#takeaway-qr-box"
            className={`px-3.5 py-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
              isScrolled
                ? 'text-[#55605C] hover:text-[#1D2522] hover:bg-black/5'
                : 'text-[#194D3E] hover:text-[#0A261D] hover:bg-white/40 font-semibold'
            }`}
          >
            Mua mang đi
          </a>
          <a
            href="#dine-in-guide"
            className={`px-3.5 py-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
              isScrolled
                ? 'text-[#55605C] hover:text-[#1D2522] hover:bg-black/5'
                : 'text-[#194D3E] hover:text-[#0A261D] hover:bg-white/40 font-semibold'
            }`}
          >
            Ăn tại bàn
          </a>
          <a
            href="#how-it-works"
            className={`px-3.5 py-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
              isScrolled
                ? 'text-[#55605C] hover:text-[#1D2522] hover:bg-black/5'
                : 'text-[#194D3E] hover:text-[#0A261D] hover:bg-white/40 font-semibold'
            }`}
          >
            3 bước đặt món
          </a>
          <a
            href="#counter-support"
            className={`px-3.5 py-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
              isScrolled
                ? 'text-[#55605C] hover:text-[#1D2522] hover:bg-black/5'
                : 'text-[#194D3E] hover:text-[#0A261D] hover:bg-white/40 font-semibold'
            }`}
          >
            Hỗ trợ
          </a>
        </nav>

        {/* Nút dành cho chủ quán */}
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className={`h-9 px-3.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-2xs flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] active:scale-95 ${
              isScrolled
                ? 'bg-[#FFFFFF] hover:bg-[#E8F4F0] text-[#1D725E] border border-[#E9ECEA] hover:border-[#35977D]/40'
                : 'bg-white/85 hover:bg-white text-[#0F382C] border border-[#BCE1D4] hover:border-[#1D725E]/60 shadow-xs'
            }`}
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Quản lý quán</span>
          </Link>
        </div>
      </div>
    </header>
  );
};
