"use client";

import React from "react";

export const DailyRevenueSkeleton: React.FC = () => {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Đang tải dữ liệu báo cáo doanh thu">
      {/* 1. Header controls skeleton */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <div className="h-6 w-48 max-w-full bg-slate-200 rounded-lg" />
            <div className="h-4 w-72 max-w-full bg-slate-100 rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 bg-slate-200 rounded-xl" />
            <div className="h-9 w-24 bg-slate-200 rounded-xl" />
          </div>
        </div>
      </div>

      {/* 2. 4 Summary cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="col-span-2 sm:col-span-1 h-32 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
          <div className="h-4 w-28 bg-slate-200 rounded" />
          <div className="h-8 w-40 bg-slate-200 rounded-lg" />
        </div>
        <div className="h-32 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
          <div className="h-4 w-24 bg-slate-200 rounded" />
          <div className="h-7 w-32 bg-slate-200 rounded-lg" />
        </div>
        <div className="h-32 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
          <div className="h-4 w-28 bg-slate-200 rounded" />
          <div className="h-7 w-24 bg-slate-200 rounded-lg" />
        </div>
        <div className="h-32 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
          <div className="h-4 w-24 bg-slate-200 rounded" />
          <div className="h-7 w-24 bg-slate-200 rounded-lg" />
        </div>
      </div>

      {/* 3. Category table skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="h-5 w-44 bg-slate-200 rounded" />
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 min-w-0">
              <div className="h-4 w-32 sm:w-36 bg-slate-200 rounded shrink-0" />
              <div className="h-4 w-16 bg-slate-100 rounded hidden sm:block" />
              <div className="h-4 w-28 bg-slate-200 rounded hidden md:block" />
              <div className="h-4 w-20 sm:w-24 bg-slate-200 rounded shrink-0" />
            </div>
          ))}
        </div>
      </div>

      {/* 4. Channel comparison skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="h-5 w-52 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-28 bg-slate-100 rounded-xl" />
          <div className="h-28 bg-slate-100 rounded-xl" />
        </div>
      </div>
    </div>
  );
};
