"use client";

import React, { useState, useCallback } from "react";
import Image from "next/image";
import { useFormStatus } from "react-dom";
import { LogOut, Loader2, Tv, RefreshCw } from "lucide-react";
import { OwnerHeaderPills, type OwnerTabType } from "./OwnerHeaderPills";

interface OwnerHeaderProps {
  storeName: string;
  logoUrl?: string | null;
  hiddenTabs?: OwnerTabType[];
  activeTab: OwnerTabType;
  onTabChange: (tab: OwnerTabType) => void;
  ownerName?: string;
  roleLabel?: string;
  isLoggingOut?: boolean;
  logoutError?: string | null;
  onLogout?: () => void;
  logoutAction?: () => void | Promise<void>;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  className?: string;
}

function LogoutSubmitButton({ isMobile }: { isMobile?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={
        isMobile
          ? "w-11 h-11 flex items-center justify-center text-slate-500 hover:text-rose-600 rounded-xl hover:bg-rose-50 active:scale-95 disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          : "p-2.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
      }
      title={pending ? "Đang đăng xuất..." : "Đăng xuất khỏi hệ thống"}
      aria-label={
        pending ? "Đang đăng xuất khỏi hệ thống" : "Đăng xuất khỏi hệ thống"
      }
    >
      {pending ? (
        <Loader2
          className="w-5 h-5 animate-spin text-slate-500"
          aria-hidden="true"
        />
      ) : (
        <LogOut className="w-5 h-5" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * OwnerHeader — Thanh header thanh lịch của dashboard chủ quán:
 * Logo bên trái, 4 tab viên thuốc căn giữa, tài khoản bên phải.
 * Đạt chuẩn touch target >= 44px và responsive tối ưu từ 375px đến 1440px.
 */
export const OwnerHeader: React.FC<OwnerHeaderProps> = ({
  storeName,
  logoUrl,
  hiddenTabs,
  activeTab,
  onTabChange,
  ownerName = "Chủ quán",
  roleLabel = "Chủ quán",
  isLoggingOut = false,
  logoutError = null,
  onLogout,
  logoutAction,
  onRefresh,
  isRefreshing,
  className = "",
}) => {
  const [internalRefreshing, setInternalRefreshing] = useState(false);
  const refreshing = isRefreshing ?? internalRefreshing;

  const handleRefresh = useCallback(() => {
    if (onRefresh) {
      onRefresh();
    } else if (typeof window !== "undefined") {
      setInternalRefreshing(true);
      window.dispatchEvent(new CustomEvent("owner:refresh-orders"));
      window.dispatchEvent(new CustomEvent("owner:refresh-tables"));
      window.dispatchEvent(new CustomEvent("owner:refresh-reports"));
      setTimeout(() => setInternalRefreshing(false), 800);
    }
  }, [onRefresh]);

  return (
    <>
      <header
        className={`sticky top-0 z-30 w-full bg-white border-b border-slate-200/80 shrink-0 ${className}`}
      >
        <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-col md:flex-row md:flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 lg:gap-3">
          {/* 1. Header bên trái & Controls Mobile bên phải (Khớp Image 4 & HTML reference) */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#35977D] overflow-hidden flex items-center justify-center text-white shadow-xs shrink-0 border border-emerald-600/30">
                <Image
                  src={logoUrl || "/brand/logo.png"}
                  alt={storeName}
                  width={40}
                  height={40}
                  unoptimized={Boolean(logoUrl?.startsWith("http"))}
                  className="w-full h-full object-cover"
                  priority
                />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold tracking-wider text-[#35977D] uppercase leading-tight block">
                  QUẢN LÝ QUÁN
                </span>
                <h1 className="text-sm md:text-base font-extrabold text-slate-900 leading-tight truncate">
                  {storeName}
                </h1>
              </div>
            </div>

            {/* Cụm icon thao tác nhanh trên Mobile */}
            <div className="flex md:hidden items-center gap-1 shrink-0">
              {/* Liên kết mở Màn hình bếp KDS */}
              <a
                href="/kitchen/display"
                target="_blank"
                rel="noopener noreferrer"
                title="Màn hình bếp"
                aria-label="Màn hình bếp"
                data-testid="open-kitchen-display-link"
                className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all"
              >
                <Tv className="w-4 h-4" aria-hidden="true" />
              </a>

              {/* Nút làm mới dữ liệu */}
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                title="Làm mới dữ liệu"
                aria-label="Làm mới dữ liệu"
                className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:scale-95 transition-all disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {/* Đường kẻ phân cách */}
              <div className="w-[1px] h-4 bg-slate-200 mx-0.5" />

              {/* Nút đăng xuất nhỏ trên mobile */}
              {logoutAction ? (
                <form action={logoutAction} className="inline-flex">
                  <LogoutSubmitButton isMobile />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={isLoggingOut}
                  title="Đăng xuất"
                  aria-label={
                    isLoggingOut
                      ? "Đang đăng xuất khỏi hệ thống"
                      : "Đăng xuất khỏi hệ thống"
                  }
                  className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:scale-95 transition-all disabled:opacity-50"
                >
                  {isLoggingOut ? (
                    <Loader2
                      className="w-4 h-4 animate-spin text-slate-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* 2. Thanh Tab viên thuốc căn giữa (Hiển thị trên >= md; tại md xuống hàng riêng để không bị cắt tab) */}
          <div className="hidden md:flex md:order-3 md:w-full lg:order-2 lg:w-auto lg:flex-1 justify-center overflow-x-auto py-0.5 scrollbar-none">
            <OwnerHeaderPills
              activeTab={activeTab}
              onTabChange={onTabChange}
              hiddenTabs={hiddenTabs}
            />
          </div>

          {/* 3. Khu vực tài khoản chủ quán bên phải (Desktop) */}
          <div className="hidden md:flex md:order-2 lg:order-3 items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#35977D] text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                {ownerName.charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  {ownerName}
                </p>
                <p className="text-[11px] text-slate-500">{roleLabel}</p>
              </div>
            </div>

            {logoutAction ? (
              <form action={logoutAction} className="inline-flex">
                <LogoutSubmitButton />
              </form>
            ) : (
              <button
                type="button"
                onClick={onLogout}
                disabled={isLoggingOut}
                className="p-2.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                title={
                  isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất khỏi hệ thống"
                }
                aria-label={
                  isLoggingOut
                    ? "Đang đăng xuất khỏi hệ thống"
                    : "Đăng xuất khỏi hệ thống"
                }
              >
                {isLoggingOut ? (
                  <Loader2
                    className="w-5 h-5 animate-spin text-slate-500"
                    aria-hidden="true"
                  />
                ) : (
                  <LogOut className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
      </header>
      {logoutError && (
        <div
          role="alert"
          className="w-full bg-rose-50 border-b border-rose-200 shrink-0"
        >
          <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-2 text-xs text-rose-700 flex items-center justify-between">
            <span>{logoutError}</span>
          </div>
        </div>
      )}
    </>
  );
};
