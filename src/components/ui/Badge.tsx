import React from "react";

export type BadgeVariant = "success" | "info" | "warning" | "error" | "neutral";
export type BadgeSize = "sm" | "md";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  rounded?: "lg" | "full";
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  info: "bg-sky-50 text-sky-700 border-sky-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  error: "bg-rose-50 text-rose-600 border-rose-200",
  neutral: "bg-slate-100 text-slate-600 border-slate-200",
};

const sizeStyles: Record<BadgeSize, string> = {
  sm: "text-[10px] px-2 py-0.5",
  md: "text-[11px] px-2.5 py-0.5",
};

/**
 * Badge — Nhãn trạng thái chuẩn hóa Phở Việt (UI/UX Pro Max).
 * - Phong cách Flat & Minimal.
 * - Loại bỏ hoàn toàn dot tròn phía trước theo tiêu chuẩn thiết kế.
 * - Bo góc chuẩn: rounded-lg (8px) cho badge trạng thái tĩnh.
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = "neutral",
  size = "md",
  rounded = "lg",
  icon,
  children,
  className = "",
  ...props
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center gap-1 font-semibold ${
        rounded === "full" ? "rounded-full" : "rounded-lg"
      } border whitespace-nowrap leading-normal transition-colors ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0 flex items-center justify-center">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
