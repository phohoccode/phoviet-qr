"use client";

import React from "react";

export interface AdminOverviewSkeletonProps {
  includeHeader?: boolean;
}

/**
 * AdminOverviewSkeleton — Khung xương chuẩn Pure Flat UI (không hộp lồng hộp) cho Super Admin Console (/admin).
 */
export const AdminOverviewSkeleton: React.FC<AdminOverviewSkeletonProps> = ({
  includeHeader = true,
}) => {
  return (
    <div
      className={
        includeHeader
          ? "min-h-screen bg-white text-slate-900 shadow-none animate-pulse"
          : "bg-white shadow-none animate-pulse"
      }
      role="status"
      aria-busy="true"
      aria-label="Đang tải bảng điều khiển quản trị đa quán..."
    >
      {includeHeader && (
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded bg-slate-200 shrink-0" />
              <div className="space-y-1.5">
                <div className="w-40 h-4 rounded bg-slate-200" />
                <div className="w-20 h-2.5 rounded bg-slate-100" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-24 h-8 rounded-lg bg-slate-100" />
              <div className="w-20 h-8 rounded-lg bg-slate-100" />
              <div className="w-28 h-8 rounded-lg bg-slate-200" />
            </div>
          </div>
        </header>
      )}

      <div
        className={
          includeHeader
            ? "max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8"
            : ""
        }
      >
        {/* Flat KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="py-5 px-4 lg:px-6 first:pl-0 space-y-2.5">
              <div className="w-24 h-3 rounded bg-slate-200" />
              <div className="w-12 h-7 rounded bg-slate-200" />
              <div className="w-32 h-2.5 rounded bg-slate-100" />
            </div>
          ))}
        </section>

        {/* Flat Search & Filter Toolbar */}
        {includeHeader && (
          <section className="py-4 border-b border-slate-200 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="w-full md:w-80 h-10 rounded-xl bg-slate-100" />
            <div className="flex items-center gap-2 overflow-hidden">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-24 h-8 rounded-lg bg-slate-100 shrink-0"
                />
              ))}
            </div>
          </section>
        )}

        {/* Flat Store Rows */}
        <section className="divide-y divide-slate-200/80 border-b border-slate-200">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2">
                  <div className="w-44 h-4 rounded bg-slate-200" />
                  <div className="w-20 h-5 rounded-md bg-slate-100" />
                  <div className="w-24 h-5 rounded-md bg-slate-100" />
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-28 h-3 rounded bg-slate-100" />
                  <div className="w-40 h-3 rounded bg-slate-100" />
                </div>
              </div>
              <div className="flex items-center gap-5">
                <div className="w-40 h-3.5 rounded bg-slate-100" />
                <div className="w-24 h-8 rounded-lg bg-slate-200" />
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};
