import React, { forwardRef } from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: "xs" | "sm" | "md" | "lg";
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const sizeClasses: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "h-7 text-xs px-2.5 rounded-xl",
  sm: "h-9 text-base md:text-xs px-3 rounded-xl",
  md: "h-10 text-base md:text-sm px-3.5 rounded-xl",
  lg: "h-11 text-base px-4 rounded-xl",
};

const leftPaddingClasses: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "pl-7",
  sm: "pl-8",
  md: "pl-9",
  lg: "pl-10",
};

const rightPaddingClasses: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "pr-7",
  sm: "pr-8",
  md: "pr-9",
  lg: "pr-10",
};

/**
 * Input — Ô nhập liệu chuẩn hóa Phở Việt (UI/UX Pro Max POS Admin Standards).
 * - Chuẩn hóa 4 size tokens:
 *   + xs: 28px (h-7, px-2, 12px font)
 *   + sm: 32px (h-8, px-2.5, 13px font) — Đồng bộ với filter toolbar
 *   + md: 36px (h-9, px-3, 14px font) — Default cho Admin forms & dialogs
 *   + lg: 44px (h-11, px-4, 15-16px font) — Cho mobile touch
 * - Bo góc chuẩn: rounded-lg (xs/sm) và rounded-xl (md/lg).
 * - Nền xám mềm bg-slate-50, chuyển sang trắng khi focus.
 * - Icon trái/phải căn giữa hoàn hảo theo trục dọc.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      controlSize = "md",
      hasError = false,
      leftIcon,
      rightIcon,
      className = "",
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <div className="relative w-full">
        {leftIcon && (
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none flex items-center justify-center shrink-0">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          disabled={disabled}
          className={`w-full border font-normal text-slate-900 placeholder:text-slate-400 bg-slate-50 focus:bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
            sizeClasses[controlSize]
          } ${leftIcon ? leftPaddingClasses[controlSize] : ""} ${
            rightIcon ? rightPaddingClasses[controlSize] : ""
          } ${
            hasError
              ? "border-rose-300 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/40"
              : "border-slate-200 focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/20"
          } ${className}`}
          {...props}
        />
        {rightIcon && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 flex items-center justify-center shrink-0">
            {rightIcon}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
