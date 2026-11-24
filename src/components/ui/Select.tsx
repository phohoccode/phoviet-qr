import React, { forwardRef } from "react";
import { ChevronDown } from "lucide-react";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  controlSize?: "xs" | "sm" | "md" | "lg";
  hasError?: boolean;
}

const sizeClasses: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "h-7 text-xs pl-2.5 pr-7 rounded-xl",
  sm: "h-9 text-base md:text-xs pl-3 pr-8 rounded-xl",
  md: "h-10 text-base md:text-sm pl-3.5 pr-9 rounded-xl",
  lg: "h-11 text-base pl-4 pr-10 rounded-xl",
};

const chevronSizes: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "w-3.5 h-3.5",
  sm: "w-4 h-4",
  md: "w-4.5 h-4.5",
  lg: "w-5 h-5",
};

/**
 * Select — Hộp chọn thả xuống chuẩn hóa Phở Việt (UI/UX Pro Max POS Admin Standards).
 * - Chuẩn hóa 4 size tokens:
 *   + xs: 28px (h-7, pl-2, 12px font)
 *   + sm: 32px (h-8, pl-2.5, 13px font) — Đồng bộ với filter toolbar
 *   + md: 36px (h-9, pl-3, 14px font) — Default cho Admin forms & dialogs
 *   + lg: 44px (h-11, pl-4, 15-16px font) — Cho mobile touch
 * - Bo góc chuẩn: rounded-lg (xs/sm) và rounded-xl (md/lg).
 * - Chevron căn giữa hoàn hảo theo trục dọc.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      controlSize = "md",
      hasError = false,
      className = "",
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <div className="relative w-full">
        <select
          ref={ref}
          disabled={disabled}
          className={`w-full appearance-none border font-normal text-slate-900 bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            sizeClasses[controlSize]
          } ${
            hasError
              ? "border-rose-300 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/40"
              : "border-slate-200 focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15"
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none flex items-center justify-center shrink-0">
          <ChevronDown className={`${chevronSizes[controlSize]}`} aria-hidden="true" />
        </div>
      </div>
    );
  }
);

Select.displayName = "Select";
