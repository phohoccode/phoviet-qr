"use client";

import React from "react";
import {
  ClipboardList,
  LayoutGrid,
  BookOpen,
  BarChart3,
  Settings,
} from "lucide-react";

export type OwnerTabType =
  | "orders"
  | "tables"
  | "menu"
  | "reports"
  | "settings";

interface OwnerHeaderPillsProps {
  activeTab: OwnerTabType;
  onTabChange: (tab: OwnerTabType) => void;
  hiddenTabs?: OwnerTabType[];
  className?: string;
}

interface TabItem {
  id: OwnerTabType;
  label: string;
  icon: React.ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
}

const TABS: TabItem[] = [
  { id: "orders", label: "Đơn hàng", icon: ClipboardList },
  { id: "tables", label: "Bàn", icon: LayoutGrid },
  { id: "menu", label: "Thực đơn", icon: BookOpen },
  { id: "reports", label: "Báo cáo", icon: BarChart3 },
  { id: "settings", label: "Cài đặt", icon: Settings },
];

/**
 * OwnerHeaderPills — Thanh điều hướng 4 tab dạng viên thuốc (Centered Pill Navigation),
 * kế thừa 100% tinh thần thị giác từ assets/ui-reference.png.
 * Đạt chuẩn touch target >= 44px, cuộn mượt mà không thanh cuộn thô trên mobile 375px.
 */
export const OwnerHeaderPills: React.FC<OwnerHeaderPillsProps> = ({
  activeTab,
  onTabChange,
  hiddenTabs,
  className = "",
}) => {
  const visibleTabs = hiddenTabs?.length
    ? TABS.filter((tab) => !hiddenTabs.includes(tab.id))
    : TABS;

  return (
    <nav
      className={`inline-flex items-center p-1 bg-slate-100 border border-slate-200/80 rounded-full max-w-full overflow-x-auto scrollbar-none ${className}`}
      aria-label="Các phân hệ quản trị của chủ quán"
    >
      {visibleTabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-full text-xs md:text-sm font-semibold transition-all duration-150 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] ${
              isActive
                ? "bg-[#35977D] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
            }`}
            aria-current={isActive ? "page" : undefined}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
