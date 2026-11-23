import React from "react";

export type BadgeVariant = "success" | "info" | "warning" | "error" | "neutral";
export type BadgeSize = "sm" | "md";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  success: "bg-[#E8F4F0] text-[#165B4B] border-[#C6E7DC]",
  info: "bg-[#EBF3FB] text-[#1D528A] border-[#D0E2F7]",
  warning: "bg-[#FEF6EE] text-[#8A4D00] border-[#F9DBAF]",
  error: "bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]",
  neutral: "bg-[#F1F3F2] text-[#55605C] border-[#E9ECEA]",
};

const sizeStyles: Record<BadgeSize, string> = {
  sm: "text-[10px] px-2 py-0.5",
  md: "text-[11px] px-2.5 py-0.5",
};

/**
 * Badge — Nhãn trạng thái chuẩn hóa Phở Việt (UI/UX Pro Max).
 * - Phong cách Flat & Minimal.
 * - Loại bỏ hoàn toàn dot tròn phía trước theo tiêu chuẩn thiết kế.
 * - Bo góc tròn mềm (rounded-full), viền 1px tinh tế.
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = "neutral",
  size = "md",
  icon,
  children,
  className = "",
  ...props
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center gap-1 font-semibold rounded-full border whitespace-nowrap leading-normal transition-colors ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0 flex items-center justify-center">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
