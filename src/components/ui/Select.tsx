import React, { forwardRef } from "react";
import { ChevronDown } from "lucide-react";

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  controlSize?: "sm" | "md" | "lg";
  hasError?: boolean;
}

const sizeClasses = {
  sm: "h-9 text-xs pl-3 pr-8 rounded-lg",
  md: "h-10 text-sm pl-3.5 pr-9 rounded-xl",
  lg: "h-12 text-sm pl-4 pr-10 rounded-xl",
};

/**
 * Select — Hộp chọn thả xuống chuẩn hóa Phở Việt (UI/UX Pro Max).
 * - Chiều cao mặc định: h-10 (40px) đồng bộ tuyệt đối với Input và Button.
 * - Bo góc chuẩn: rounded-xl (12px).
 * - Nền xám mềm bg-[#F7F8F7], chuyển sang trắng khi focus.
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
          className={`w-full appearance-none border font-normal text-[#1D2522] bg-[#F7F8F7] focus:bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            sizeClasses[controlSize]
          } ${
            hasError
              ? "border-[#B42318] focus:ring-2 focus:ring-[#B42318]/20 bg-[#FEF3F2]/40"
              : "border-[#E9ECEA] focus:border-[#35977D] focus:ring-2 focus:ring-[#35977D]/20"
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[#727B77] pointer-events-none flex items-center justify-center">
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </div>
      </div>
    );
  }
);

Select.displayName = "Select";
