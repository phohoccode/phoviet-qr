import React, { forwardRef } from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive"
  | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isIconOnly?: boolean;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#35977D] hover:bg-[#2B836B] text-white font-bold border-transparent focus-visible:ring-2 focus-visible:ring-[#35977D]/15 shadow-none",
  secondary:
    "bg-[#E8F4F0] border border-[#C6E7DC] hover:bg-[#D3EDE4] text-[#35977D] font-semibold focus-visible:ring-2 focus-visible:ring-[#35977D]/15 shadow-none",
  outline:
    "bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold focus-visible:ring-2 focus-visible:ring-[#35977D]/15 shadow-none",
  ghost:
    "bg-transparent hover:bg-slate-100 text-slate-700 hover:text-slate-900 font-semibold border-transparent focus-visible:ring-2 focus-visible:ring-[#35977D]/15 shadow-none",
  destructive:
    "bg-rose-600 hover:bg-rose-700 text-white font-bold border-transparent focus-visible:ring-2 focus-visible:ring-rose-600/15 shadow-none",
  danger:
    "bg-rose-600 hover:bg-rose-700 text-white font-bold border-transparent focus-visible:ring-2 focus-visible:ring-rose-600/15 shadow-none",
};

const sizeStyles: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-xs rounded-xl gap-1",
  sm: "h-9 px-3 text-xs sm:text-[13px] rounded-xl gap-1.5",
  md: "h-10 px-4 text-sm rounded-xl gap-2",
  lg: "h-11 px-5 text-sm sm:text-base rounded-xl gap-2.5",
};

const iconOnlySizeStyles: Record<ButtonSize, string> = {
  xs: "w-7 h-7 p-0 rounded-xl justify-center shrink-0",
  sm: "w-9 h-9 p-0 rounded-xl justify-center shrink-0",
  md: "w-10 h-10 p-0 rounded-xl justify-center shrink-0",
  lg: "w-11 h-11 p-0 rounded-xl justify-center shrink-0",
};

const spinnerSizes: Record<ButtonSize, string> = {
  xs: "w-3 h-3",
  sm: "w-3.5 h-3.5",
  md: "w-4 h-4",
  lg: "w-4.5 h-4.5",
};

/**
 * Button — Nút bấm chuẩn hóa Phở Việt (UI/UX Pro Max POS Admin Standards).
 * - Chuẩn hóa 4 size tokens:
 *   + xs: 28px (h-7, px-2, 12px font)
 *   + sm: 32px (h-8, px-2.5, 13px font)
 *   + md: 36px (h-9, px-3, 14px font) — Default cho Admin actions & form fields
 *   + lg: 44px (h-11, px-4, 15-16px font) — Cho mobile touch & critical confirmations
 * - Bo góc chuẩn: rounded-lg (xs/sm) và rounded-xl (md/lg).
 * - Hỗ trợ trạng thái Loading, icon-only, icon trái/phải, đầy đủ accessibility.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      isIconOnly = false,
      isLoading = false,
      leftIcon,
      rightIcon,
      children,
      className = "",
      disabled,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;
    const sizeClass = isIconOnly ? iconOnlySizeStyles[size] : sizeStyles[size];

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={`inline-flex items-center justify-center font-semibold border transition-all active:scale-[0.99] select-none outline-none focus-visible:ring-2 focus-visible:ring-offset-1 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${
          variantStyles[variant]
        } ${sizeClass} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className={`${spinnerSizes[size]} animate-spin shrink-0`} aria-hidden="true" />
        ) : (
          leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
        )}
        {children && <span>{children}</span>}
        {!isLoading && rightIcon && (
          <span className="shrink-0 flex items-center">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
