"use client";

import React from "react";

/**
 * OrdersQueueSkeleton — Khung xương tải hàng đợi đơn hàng (Tab Đơn hàng - Cột trái).
 * Đồng bộ pixel-perfect với thẻ OrderQueueCard.
 */
export const OrdersQueueSkeleton: React.FC = () => {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-pulse"
      role="status"
      aria-busy="true"
      aria-label="Đang tải danh sách đơn hàng..."
    >
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="p-4 rounded-2xl border border-slate-200/80 bg-white space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-16 h-5 rounded bg-slate-200" />
              <div className="w-14 h-4 rounded bg-slate-200" />
            </div>
            <div className="w-20 h-5 rounded-full bg-slate-200" />
          </div>
          <div className="w-3/4 h-3.5 rounded bg-slate-100" />
          <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
            <div className="w-16 h-3 rounded bg-slate-100" />
            <div className="w-20 h-4 rounded bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * OrderDetailSkeleton — Khung xương chi tiết phiếu đơn (Tab Đơn hàng - Cột phải).
 * Đồng bộ bố cục với OrderDetailPanel.
 */
export const OrderDetailSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <div
      className={`flex flex-col h-full bg-white rounded-2xl border border-slate-200/80 overflow-hidden animate-pulse ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Đang tải chi tiết đơn hàng..."
    >
      {/* 1. Header chi tiết */}
      <div className="p-4 border-b border-slate-200/80 bg-slate-50 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-20 h-6 bg-slate-200 rounded-lg" />
          <div className="w-16 h-5 bg-slate-200 rounded" />
        </div>
        <div className="w-22 h-6 bg-slate-200 rounded-full" />
      </div>

      {/* 2. Danh sách món đang làm */}
      <div className="p-4 flex-1 space-y-3.5 overflow-hidden">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100"
          >
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded bg-slate-200" />
                <div className="w-32 h-4 rounded bg-slate-200" />
              </div>
              <div className="w-24 h-3 rounded bg-slate-100 ml-7" />
            </div>
            <div className="w-16 h-4 rounded bg-slate-200" />
          </div>
        ))}
      </div>

      {/* 3. Tạm tính & Nút hành động */}
      <div className="p-4 bg-slate-50 border-t border-slate-200/80 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="w-16 h-4 bg-slate-200 rounded" />
          <div className="w-24 h-5 bg-slate-200 rounded" />
        </div>
        <div className="w-full h-11 bg-slate-200 rounded-xl" />
      </div>
    </div>
  );
};

/**
 * TablesGridSkeleton — Khung xương tải sơ đồ bàn (Tab Bàn).
 * Đồng bộ với lưới card trong TableManagementView: Tên bàn + menu, badges trạng thái, 2 nút hành động.
 */
export const TablesGridSkeleton: React.FC = () => {
  return (
    <div
      className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-1 animate-pulse"
      role="status"
      aria-busy="true"
      aria-label="Đang tải sơ đồ bàn..."
    >
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
        <div
          key={i}
          className="p-3.5 rounded-2xl border border-slate-200/80 bg-white flex flex-col justify-between text-left space-y-3 min-h-[148px]"
        >
          {/* Hàng trên: Nhãn bàn + nút menu 3 chấm */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="w-16 h-4.5 rounded bg-slate-200" />
              <div className="w-6 h-6 rounded-lg bg-slate-100" />
            </div>

            {/* Badges trạng thái bàn & QR */}
            <div className="flex items-center gap-1.5 mb-2">
              <div className="w-16 h-4 rounded-full bg-slate-200" />
              <div className="w-14 h-4 rounded-full bg-slate-100" />
            </div>
          </div>

          {/* Hàng dưới: 2 nút Xem QR + Mở phiên */}
          <div className="pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-1.5">
            <div className="h-8 rounded-xl bg-slate-100 border border-slate-200" />
            <div className="h-8 rounded-xl bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * MenuGridSkeleton — Khung xương tải thực đơn quán (Tab Menu).
 * Đồng bộ với lưới thẻ món ăn trong OwnerMenuView.
 */
export const MenuGridSkeleton: React.FC = () => {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 animate-pulse pt-2"
      role="status"
      aria-busy="true"
      aria-label="Đang tải danh mục món..."
    >
      {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col min-h-[260px]"
        >
          <div className="h-36 sm:h-40 bg-slate-100 w-full" />
          <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="w-2/3 h-4 bg-slate-200 rounded" />
              <div className="w-full h-3 bg-slate-100 rounded" />
              <div className="w-1/3 h-5 bg-slate-200 rounded mt-2" />
            </div>
            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between">
              <div className="w-20 h-7 bg-slate-100 rounded-xl" />
              <div className="w-16 h-7 bg-slate-100 rounded-xl" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * TakeawayQrSkeleton — Khung xương tải mã QR mang đi (Tab Cài đặt).
 * Đồng bộ chính xác với bố cục thẻ QrCodeView, thông tin chi tiết và 3 nút tải/in.
 */
export const TakeawayQrSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <div
      className={`space-y-4 animate-pulse ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Đang kiểm tra mã QR mang đi..."
    >
      <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
        {/* QR preview box */}
        <div className="w-[140px] h-[140px] rounded-xl bg-slate-200 shrink-0" />
        {/* Detail info */}
        <div className="flex-1 space-y-2.5 w-full">
          <div className="w-24 h-5 rounded-full bg-slate-200" />
          <div className="w-3/4 h-5 rounded bg-slate-200" />
          <div className="w-1/2 h-3.5 rounded bg-slate-100" />
          <div className="pt-2 flex items-center gap-2">
            <div className="w-28 h-8 rounded-xl bg-slate-200" />
          </div>
        </div>
      </div>
      {/* Action buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="h-10 rounded-xl bg-slate-50 border border-slate-200" />
        <div className="h-10 rounded-xl bg-slate-50 border border-slate-200" />
        <div className="h-10 rounded-xl bg-slate-50 border border-slate-200" />
      </div>
    </div>
  );
};

/**
 * StoreAdmissionSkeleton — Khung xương tải điều khiển tiếp nhận đơn quán (Card 1 Tab Cài đặt).
 * Đồng bộ pixel-perfect với StoreAdmissionControlCard.
 */
export const StoreAdmissionSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <section
      className={`py-7 sm:py-8 first:pt-0 last:pb-0 space-y-4 animate-pulse ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Đang tải thiết lập tiếp nhận đơn hàng..."
    >
      {/* Header & Master Gate Pill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <div className="w-64 max-w-full h-5 rounded-lg bg-slate-200" />
          <div className="w-80 max-w-full h-3.5 rounded bg-slate-100" />
        </div>
        <div className="w-24 h-6 rounded-lg bg-slate-200 shrink-0" />
      </div>

      {/* 2 Kênh tiếp nhận độc lập phẳng */}
      <div className="divide-y divide-slate-100 pt-1">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="py-3.5 flex items-center justify-between gap-3 min-w-0"
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="w-28 max-w-full h-4 rounded bg-slate-200" />
              <div className="w-48 max-w-full h-3 rounded bg-slate-100" />
            </div>
            <div className="w-11 h-6 rounded-full bg-slate-200 shrink-0" />
          </div>
        ))}
      </div>
    </section>
  );
};

/**
 * VietQrPaymentSkeleton — Khung xương tải cổng thanh toán VietQR (Card 3 Tab Cài đặt).
 * Đồng bộ với VietQrPaymentSettingsCard.
 */
export const VietQrPaymentSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <section
      className={`py-7 sm:py-8 first:pt-0 last:pb-0 space-y-4 animate-pulse ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Đang tải cấu hình cổng thanh toán VietQR..."
    >
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-64 max-w-full h-5 rounded bg-slate-200" />
            <div className="w-20 h-4 rounded-full bg-slate-200" />
          </div>
          <div className="w-80 max-w-full h-3 rounded bg-slate-100" />
        </div>
        <div className="w-28 h-8 rounded-lg bg-slate-100 shrink-0" />
      </div>

      {/* 2. Grid thông tin phẳng */}
      <div className="divide-y divide-slate-100">
        {[1, 2].map((i) => (
          <div key={i} className="py-3 flex items-center justify-between gap-3 min-w-0">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="w-32 max-w-full h-3.5 rounded bg-slate-200" />
              <div className="w-56 max-w-full h-3 rounded bg-slate-100" />
            </div>
            <div className="w-24 sm:w-36 h-4 rounded bg-slate-200 shrink-0" />
          </div>
        ))}
      </div>
    </section>
  );
};

/**
 * SettingsTabSkeleton — Khung xương tải toàn bộ Tab Cài đặt (Tab 4).
 * Hiển thị mượt mà khi vào tab Cài đặt trong lúc call API.
 */
export const SettingsTabSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <div
      className={`divide-y divide-slate-200/80 ${className}`}
      role="status"
      aria-busy="true"
      aria-label="Đang tải thiết lập cài đặt quán..."
    >
      <StoreAdmissionSkeleton />
      <div
        className="py-7 sm:py-8 space-y-4 animate-pulse"
        role="status"
        aria-busy="true"
        aria-label="Đang kiểm tra mã QR mang đi..."
      >
        <div className="space-y-1">
          <div className="w-56 h-5 rounded bg-slate-200" />
          <div className="w-72 max-w-full h-3.5 rounded bg-slate-100" />
        </div>
        <div className="w-48 h-9 rounded-lg bg-slate-200" />
      </div>
      <VietQrPaymentSkeleton />
    </div>
  );
};
