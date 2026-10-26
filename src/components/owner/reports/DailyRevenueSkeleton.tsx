"use client";

import React from "react";

export const DailyRevenueSkeleton: React.FC = () => {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Đang tải dữ liệu báo cáo doanh thu">
      {/* 1. Header controls skeleton */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E9ECEA] shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-6 w-48 bg-[#E9ECEA] rounded-lg" />
            <div className="h-4 w-72 bg-[#F1F3F2] rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 bg-[#E9ECEA] rounded-xl" />
            <div className="h-9 w-24 bg-[#E9ECEA] rounded-xl" />
          </div>
        </div>
      </div>

      {/* 2. 4 Summary cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 h-32 bg-[#E8F4F0]/60 rounded-2xl border-2 border-[#A8DACD]/40 p-4 space-y-3">
          <div className="h-4 w-28 bg-[#A8DACD]/60 rounded" />
          <div className="h-8 w-40 bg-[#35977D]/30 rounded-lg" />
        </div>
        <div className="h-32 bg-white rounded-2xl border border-[#E9ECEA] p-4 space-y-3">
          <div className="h-4 w-24 bg-[#E9ECEA] rounded" />
          <div className="h-7 w-32 bg-[#E9ECEA] rounded-lg" />
        </div>
        <div className="h-32 bg-white rounded-2xl border border-[#E9ECEA] p-4 space-y-3">
          <div className="h-4 w-28 bg-[#E9ECEA] rounded" />
          <div className="h-7 w-24 bg-[#E9ECEA] rounded-lg" />
        </div>
        <div className="h-32 bg-white rounded-2xl border border-[#E9ECEA] p-4 space-y-3">
          <div className="h-4 w-24 bg-[#E9ECEA] rounded" />
          <div className="h-7 w-24 bg-[#E9ECEA] rounded-lg" />
        </div>
      </div>

      {/* 3. Category table skeleton */}
      <div className="bg-white rounded-2xl border border-[#E9ECEA] p-5 space-y-4">
        <div className="h-5 w-44 bg-[#E9ECEA] rounded" />
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between py-2 border-b border-[#F7F8F7]">
              <div className="h-4 w-36 bg-[#E9ECEA] rounded" />
              <div className="h-4 w-16 bg-[#F1F3F2] rounded" />
              <div className="h-4 w-28 bg-[#E9ECEA] rounded" />
              <div className="h-4 w-24 bg-[#E8F4F0] rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* 4. Channel comparison skeleton */}
      <div className="bg-white rounded-2xl border border-[#E9ECEA] p-5 space-y-4">
        <div className="h-5 w-52 bg-[#E9ECEA] rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-28 bg-[#F7F8F7] rounded-xl" />
          <div className="h-28 bg-[#F7F8F7] rounded-xl" />
        </div>
      </div>
    </div>
  );
};
