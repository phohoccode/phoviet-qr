import React, { forwardRef } from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-[#1D725E] hover:bg-[#165B4B] text-white font-bold shadow-xs border-transparent focus-visible:ring-[#1D725E]",
  secondary:
    "bg-white border border-[#E9ECEA] hover:bg-[#F7F8F7] text-[#1D2522] font-semibold focus-visible:ring-[#35977D]",
  danger:
    "bg-[#B42318] hover:bg-[#912018] text-white font-bold shadow-xs border-transparent focus-visible:ring-[#B42318]",
  ghost:
    "bg-transparent hover:bg-[#F7F8F7] text-[#55605C] hover:text-[#1D2522] font-semibold border-transparent focus-visible:ring-[#35977D]",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-xs rounded-lg gap-1.5",
  md: "h-10 px-4 text-xs sm:text-sm rounded-xl gap-2",
  lg: "h-12 px-5 text-sm rounded-xl gap-2.5",
};

/**
 * Button — Nút bấm chuẩn hóa Phở Việt (UI/UX Pro Max).
 * - Chiều cao mặc định: h-10 (40px) đồng bộ tuyệt đối với Input và Select.
 * - Bo góc chuẩn: rounded-xl (12px).
 * - Hỗ trợ trạng thái Loading, icon trái/phải, đầy đủ accessibility.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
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

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={`inline-flex items-center justify-center font-semibold border transition-all active:scale-[0.99] select-none outline-none focus-visible:ring-2 focus-visible:ring-offset-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${
          variantStyles[variant]
        } ${sizeStyles[size]} ${className}`}
        {...props}
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!isLoading && rightIcon && (
          <span className="shrink-0 flex items-center">{rightIcon}</span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
