"use client";

import React from "react";

export interface AdminOverviewSkeletonProps {
  includeHeader?: boolean;
}

/**
 * AdminOverviewSkeleton — Khung xương chuẩn Modern Flat UI cho Super Admin Console (/admin).
 * Đồng bộ cấu trúc: Sticky Header + 4 KPI Cards + Thanh Search/Filter + Lưới thẻ quán.
 */
export const AdminOverviewSkeleton: React.FC<AdminOverviewSkeletonProps> = ({
  includeHeader = true,
}) => {
  return (
    <div
      className={
        includeHeader
          ? "min-h-screen bg-[#F7F8F7] text-slate-900 animate-pulse"
          : "space-y-5 animate-pulse"
      }
      role="status"
      aria-busy="true"
      aria-label="Đang tải bảng điều khiển quản trị đa quán..."
    >
      {includeHeader && (
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
              <div className="space-y-1.5">
                <div className="w-36 h-2.5 rounded bg-slate-200" />
                <div className="w-52 h-4 rounded bg-slate-200" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-24 h-9 rounded-xl bg-slate-100 border border-slate-200/60" />
              <div className="w-24 h-9 rounded-xl bg-slate-100 border border-slate-200/60" />
              <div className="w-28 h-9 rounded-xl bg-slate-200" />
              <div className="w-9 h-9 rounded-xl bg-slate-100" />
            </div>
          </div>
        </header>
      )}

      <div
        className={
          includeHeader
            ? "max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-5"
            : "space-y-5"
        }
      >
        {/* 4 KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="p-4 md:p-5 rounded-xl bg-white border border-slate-200/80 shadow-none space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-24 h-3 rounded bg-slate-200" />
                <div className="w-8 h-8 rounded-xl bg-slate-100" />
              </div>
              <div className="w-14 h-7 rounded bg-slate-200" />
              <div className="w-32 h-3 rounded bg-slate-100" />
            </div>
          ))}
        </section>

        {/* Search & Filter Bar */}
        {includeHeader && (
          <section className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/80 shadow-none flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="w-full sm:w-80 h-10 rounded-xl bg-slate-100" />
            <div className="flex items-center gap-2 overflow-hidden">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-24 h-8 rounded-xl bg-slate-100 shrink-0"
                />
              ))}
            </div>
          </section>
        )}

        {/* Stores Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="p-5 rounded-xl bg-white border border-slate-200/80 shadow-none space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-28 h-5 rounded-lg bg-slate-200" />
                  <div className="w-20 h-5 rounded-lg bg-slate-100" />
                </div>
                <div className="w-44 h-5 rounded bg-slate-200" />
                <div className="w-28 h-3 rounded bg-slate-100" />
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-20 h-5 rounded-lg bg-slate-100" />
                <div className="w-20 h-5 rounded-lg bg-slate-100" />
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div className="w-32 h-4 rounded bg-slate-100" />
                <div className="w-24 h-9 rounded-xl bg-slate-200" />
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
