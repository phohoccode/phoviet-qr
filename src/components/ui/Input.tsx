import React, { forwardRef } from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  controlSize?: "sm" | "md" | "lg";
  hasError?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const sizeClasses = {
  sm: "h-9 text-xs px-3 rounded-lg",
  md: "h-10 text-sm px-3.5 rounded-xl",
  lg: "h-12 text-sm px-4 rounded-xl",
};

/**
 * Input — Ô nhập liệu chuẩn hóa Phở Việt (UI/UX Pro Max).
 * - Chiều cao mặc định: h-10 (40px) đồng bộ tuyệt đối với Button và Select.
 * - Bo góc chuẩn: rounded-xl (12px).
 * - Nền xám mềm bg-[#F7F8F7], chuyển sang trắng khi focus.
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
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#727B77] pointer-events-none flex items-center justify-center">
            {leftIcon}
          </div>
        )}
        <input
          ref={ref}
          disabled={disabled}
          className={`w-full border font-normal text-[#1D2522] placeholder:text-[#A0A8A5] bg-[#F7F8F7] focus:bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
            sizeClasses[controlSize]
          } ${leftIcon ? "pl-9" : ""} ${rightIcon ? "pr-9" : ""} ${
            hasError
              ? "border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20 bg-[#FEF3F2]/40"
              : "border-[#E9ECEA] focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/20"
          } ${className}`}
          {...props}
        />
        {rightIcon && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[#727B77] flex items-center justify-center">
            {rightIcon}
          </div>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
