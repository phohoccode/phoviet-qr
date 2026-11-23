'use client';

import React, { useState } from 'react';
import { QrCode, CheckCircle2, Info } from 'lucide-react';
import { useScrollReveal } from '@/hooks/use-scroll-reveal';

interface TableModel {
  id: number;
  name: string;
  seats: number;
  capacityLabel: string;
}

const TABLES: TableModel[] = [
  { id: 1, name: 'Bàn 01', seats: 2, capacityLabel: 'Bàn 2 người' },
  { id: 2, name: 'Bàn 02', seats: 4, capacityLabel: 'Bàn 4 người' },
  { id: 3, name: 'Bàn 03', seats: 4, capacityLabel: 'Bàn 4 người' },
  { id: 4, name: 'Bàn 04', seats: 2, capacityLabel: 'Bàn 2 người' },
];

/**
 * MiniQrIllustration — Icon minh họa thẻ mica / standee đặt trên mặt bàn ăn.
 * Hoàn toàn là SVG hình học tĩnh, không chứa URL thật, không dẫn đến đơn hàng.
 */
const MiniQrStandee: React.FC<{ tableNumber: string; isSelected: boolean }> = ({
  tableNumber,
  isSelected,
}) => (
  <div
    className={`relative bg-white rounded-lg p-1.5 sm:p-2 border transition-all duration-200 shadow-xs flex flex-col items-center justify-center ${
      isSelected
        ? 'border-[#1D725E] ring-2 ring-[#1D725E]/20 scale-105'
        : 'border-[#E2E8F0] group-hover:border-[#1D725E]/60'
    }`}
  >
    {/* Mini QR pattern vector */}
    <div className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center bg-[#F8FAFC] rounded-sm p-0.5">
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`w-full h-full ${isSelected ? 'text-[#1D725E]' : 'text-[#1D2522]'}`}
        aria-hidden="true"
      >
        {/* Top-left finder pattern */}
        <rect x="2" y="2" width="6" height="6" rx="1" />
        <rect x="3.5" y="3.5" width="3" height="3" fill="#FFFFFF" />
        <rect x="4.5" y="4.5" width="1" height="1" />
        {/* Top-right finder pattern */}
        <rect x="16" y="2" width="6" height="6" rx="1" />
        <rect x="17.5" y="3.5" width="3" height="3" fill="#FFFFFF" />
        <rect x="18.5" y="4.5" width="1" height="1" />
        {/* Bottom-left finder pattern */}
        <rect x="2" y="16" width="6" height="6" rx="1" />
        <rect x="3.5" y="17.5" width="3" height="3" fill="#FFFFFF" />
        <rect x="4.5" y="18.5" width="1" height="1" />
        {/* Center data dots */}
        <rect x="10" y="4" width="2" height="2" />
        <rect x="10" y="8" width="2" height="2" />
        <rect x="14" y="10" width="2" height="2" />
        <rect x="6" y="10" width="2" height="2" />
        <rect x="10" y="14" width="2" height="2" />
        <rect x="14" y="14" width="2" height="2" />
        <rect x="18" y="12" width="2" height="2" />
        <rect x="12" y="18" width="2" height="2" />
        <rect x="16" y="18" width="2" height="2" />
      </svg>
    </div>
    <span className="text-[9px] sm:text-[10px] font-bold text-[#1D2522] mt-0.5 leading-none">
      {tableNumber}
    </span>
  </div>
);

/**
 * Interactive CSS Table QR Showcase (H04 & H05)
 *
 * Mô hình sơ đồ bàn ăn quán Phở Việt dựng hoàn toàn bằng CSS/Tailwind:
 * - Scroll Reveal với hiệu ứng xuất hiện tuần tự (stagger 80ms) cho các bàn.
 * - Micro-interaction: Hover nâng nhẹ (-3px), duration 180ms, tap chọn tức thì.
 * - Hướng dẫn chuyển động Fade In mượt mà khi đổi bàn.
 */
export const TableQrShowcase: React.FC = () => {
  const { ref, isVisible } = useScrollReveal<HTMLDivElement>({ threshold: 0.15 });
  const [selectedTable, setSelectedTable] = useState<number>(3);

  const currentTable = TABLES.find((t) => t.id === selectedTable) ?? TABLES[2];

  return (
    <div ref={ref} className="w-full flex flex-col items-center">
      {/* KHU VỰC SƠ ĐỒ MÔ HÌNH BÀN ĂN (Floor Plan Container) */}
      <div
        className={`reveal-transition w-full rounded-2xl sm:rounded-3xl bg-[#F6F8F7] border border-[#E3ECE7] p-4 sm:p-6 lg:p-7 relative select-none ${
          isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
        }`}
      >
        {/* Header khu vực sơ đồ */}
        <div className="flex items-center justify-between pb-3.5 mb-5 border-b border-[#E3ECE7]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1D725E] animate-pulse" />
            <span className="text-xs font-bold text-[#1D2522] uppercase tracking-wider">
              Sơ đồ bàn quán Phở Việt
            </span>
          </div>
          <span className="text-[11px] font-medium text-[#727B77] bg-white/80 px-2.5 py-1 rounded-full border border-[#E3ECE7]">
            Chạm bàn để xem
          </span>
        </div>

        {/* LƯỚI BÀN ĂN (2x2 Grid) với Staggered Entrance 80ms */}
        <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:gap-8 justify-items-center my-2">
          {TABLES.map((table, index) => {
            const isSelected = selectedTable === table.id;

            return (
              <button
                key={table.id}
                type="button"
                onClick={() => setSelectedTable(table.id)}
                aria-pressed={isSelected}
                aria-label={`Chọn mô hình ${table.name} (${table.capacityLabel})`}
                style={{
                  transitionDelay: isVisible ? `${index * 80}ms` : '0ms',
                }}
                className={`group relative flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1D725E] rounded-2xl transition-all duration-180 cursor-pointer p-1.5 sm:p-2 ${
                  isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                } ${
                  isSelected
                    ? '-translate-y-1 sm:-translate-y-1.5'
                    : 'hover:-translate-y-[3px]'
                } motion-reduce:transform-none motion-reduce:transition-none`}
              >
                {/* 1. Ghế hàng trên (Top chairs) */}
                <div className="flex gap-2 sm:gap-3 mb-1">
                  {Array.from({ length: table.seats === 4 ? 2 : 1 }).map((_, i) => (
                    <div
                      key={`top-chair-${i}`}
                      className="w-7 sm:w-9 h-2.5 sm:h-3 rounded-t-md bg-[#64748B] border-t border-x border-[#475569] shadow-2xs transition-colors duration-180 group-hover:bg-[#475569]"
                      aria-hidden="true"
                    />
                  ))}
                </div>

                {/* 2. Mặt bàn ăn gỗ ấm (Warm Wood Tabletop) */}
                <div
                  className={`relative w-28 sm:w-36 lg:w-40 h-20 sm:h-24 rounded-xl flex items-center justify-between px-2.5 sm:px-3.5 py-2 transition-all duration-180 ${
                    isSelected
                      ? 'bg-gradient-to-br from-[#E2B98E] via-[#D4A373] to-[#C59261] border-2 border-[#1D725E] shadow-[0_8px_18px_-4px_rgba(29,114,94,0.3)]'
                      : 'bg-gradient-to-br from-[#DEC39E] via-[#D4A373] to-[#C99667] border border-[#B88755]/50 shadow-sm group-hover:border-[#1D725E]/70 group-hover:shadow-md'
                  }`}
                >
                  {/* Vân gỗ & Texture nhẹ */}
                  <div
                    className="absolute inset-0 rounded-xl opacity-15 pointer-events-none bg-[radial-gradient(#8C5827_1px,transparent_1px)] [background-size:8px_8px]"
                    aria-hidden="true"
                  />

                  {/* Thông tin số bàn */}
                  <div className="flex flex-col text-left z-10">
                    <span
                      className={`text-xs sm:text-sm font-black tracking-tight leading-tight ${
                        isSelected ? 'text-[#3E2305]' : 'text-[#4A2D0C]'
                      }`}
                    >
                      {table.name}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-semibold text-[#663E14] leading-tight mt-0.5">
                      {table.capacityLabel}
                    </span>

                    {/* Huy hiệu đã chọn */}
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 mt-1 mr-1 text-[9px] sm:text-[10px] font-bold text-[#165B4B] bg-white/80 px-1.5 py-0.5 rounded-sm">
                        <CheckCircle2 className="w-2.5 h-2.5 text-[#1D725E]" />
                        <span className="whitespace-nowrap">Đang ngồi</span>
                      </span>
                    )}
                  </div>

                  {/* Bảng QR Standee đặt trên mặt bàn */}
                  <div className="z-10 shrink-0">
                    <MiniQrStandee tableNumber={table.name} isSelected={isSelected} />
                  </div>
                </div>

                {/* 3. Ghế hàng dưới (Bottom chairs) */}
                <div className="flex gap-2 sm:gap-3 mt-1">
                  {Array.from({ length: table.seats === 4 ? 2 : 1 }).map((_, i) => (
                    <div
                      key={`bottom-chair-${i}`}
                      className="w-7 sm:w-9 h-2.5 sm:h-3 rounded-b-md bg-[#64748B] border-b border-x border-[#475569] shadow-2xs transition-colors duration-180 group-hover:bg-[#475569]"
                      aria-hidden="true"
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* THÔNG ĐIỆP HƯỚNG DẪN KHI TƯƠNG TÁC CHỌN BÀN - Smooth Fade In 150ms */}
        <div
          key={currentTable.id}
          className="mt-5 pt-4 border-t border-[#E3ECE7] bg-white/90 rounded-xl p-3 sm:p-3.5 border border-[#E3ECE7] shadow-2xs animate-dialog-backdrop-in"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-6 h-6 rounded-full bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0 mt-0.5">
              <QrCode className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 text-left">
              <p className="text-xs sm:text-sm text-[#1D2522] leading-snug">
                Bạn đang ngồi tại <strong>{currentTable.name}</strong>?{' '}
                <span className="text-[#1D725E] font-semibold">
                  Hãy quét mã QR được dán ngay trên mặt bàn này.
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[#727B77]">
                Mỗi bàn có mã riêng để nhà bếp chuyển đúng tô phở nóng đến vị trí của bạn.
              </p>
            </div>
          </div>
        </div>

        {/* Chú thích an toàn bắt buộc */}
        <div className="mt-3 text-center">
          <span className="text-[10px] text-[#8A938F] font-medium inline-flex items-center gap-1">
            <Info className="w-3 h-3 text-[#A0AAA5]" />
            <span>Mô phỏng vị trí mã QR tại bàn · Không chứa liên kết đặt món</span>
          </span>
        </div>
      </div>
    </div>
  );
};
