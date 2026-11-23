import React, { forwardRef } from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: "xs" | "sm" | "md" | "lg";
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const sizeClasses: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "h-7 text-xs px-2 rounded-lg",
  sm: "h-8 text-xs sm:text-[13px] px-2.5 rounded-lg",
  md: "h-9 text-xs sm:text-sm px-3 rounded-xl",
  lg: "h-11 text-sm sm:text-base px-4 rounded-xl",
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
 * - Nền xám mềm bg-[#F7F8F7], chuyển sang trắng khi focus.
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
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#727B77] pointer-events-none flex items-center justify-center shrink-0">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          disabled={disabled}
          className={`w-full border font-normal text-[#1D2522] placeholder:text-[#A0A8A5] bg-[#F7F8F7] focus:bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
            sizeClasses[controlSize]
          } ${leftIcon ? leftPaddingClasses[controlSize] : ""} ${
            rightIcon ? rightPaddingClasses[controlSize] : ""
          } ${
            hasError
              ? "border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20 bg-[#FEF3F2]/40"
              : "border-[#E9ECEA] focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/20"
          } ${className}`}
          {...props}
        />
        {rightIcon && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#727B77] flex items-center justify-center shrink-0">
            {rightIcon}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
