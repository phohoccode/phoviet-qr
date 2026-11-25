import React from "react";

export type BadgeVariant =
  | "brand"
  | "success"
  | "info"
  | "warning"
  | "error"
  | "neutral";
export type BadgeSize = "xs" | "sm" | "md";
export type BadgeRounded = "md" | "lg" | "full";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  rounded?: BadgeRounded;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const BADGE_SURFACE_CLASS =
  "border shadow-[2px_2px_0px_rgba(30,41,59,0.55)]";

export const BADGE_VARIANT_STYLES: Record<BadgeVariant, string> = {
  brand: `bg-[#E8F4F0] text-[#1D725E] border-slate-800/75`,
  success: `bg-[#ECFDF3] text-[#027A48] border-slate-800/75`,
  info: `bg-[#EFF8FF] text-[#175CD3] border-slate-800/75`,
  warning: `bg-[#FFFAEB] text-[#B54708] border-slate-800/75`,
  error: `bg-[#FEF3F2] text-[#B42318] border-slate-800/75`,
  neutral: `bg-slate-100 text-slate-700 border-slate-800/65`,
};

export const BADGE_SIZE_STYLES: Record<BadgeSize, string> = {
  xs: "text-[10px] px-2 py-0.5 leading-tight",
  sm: "text-[11px] px-2.5 py-0.5 leading-tight",
  md: "text-xs px-2.5 py-1 leading-tight",
};

const roundedStyles: Record<BadgeRounded, string> = {
  md: "rounded-md",
  lg: "rounded-lg",
  full: "rounded-full",
};

export function getBadgeClassName({
  variant = "neutral",
  size = "sm",
  rounded = "lg",
  className = "",
}: {
  variant?: BadgeVariant;
  size?: BadgeSize;
  rounded?: BadgeRounded;
  className?: string;
} = {}): string {
  return `inline-flex items-center justify-center gap-1 font-semibold ${roundedStyles[rounded]} ${BADGE_SURFACE_CLASS} whitespace-nowrap transition-colors ${BADGE_VARIANT_STYLES[variant]} ${BADGE_SIZE_STYLES[size]} ${className}`.trim();
}

/**
 * Badge — Nhãn trạng thái dùng chung toàn bộ Dashboard Chủ quán & Khách hàng.
 * - Phong cách Neo-Brutalism / Hard-Shadow nhẹ: viền 1px sắc nét kết hợp đổ bóng cứng 2px không làm mờ.
 * - Hỗ trợ đồng bộ cho tất cả trạng thái (brand, success, info, warning, error, neutral).
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = "neutral",
  size = "sm",
  rounded = "lg",
  icon,
  children,
  className = "",
  ...props
}) => {
  return (
    <span
      className={getBadgeClassName({ variant, size, rounded, className })}
      {...props}
    >
      {icon && (
        <span className="shrink-0 flex items-center justify-center">{icon}</span>
      )}
      <span>{children}</span>
    </span>
  );
};
