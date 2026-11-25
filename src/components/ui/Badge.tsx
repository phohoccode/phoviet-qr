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

export const BADGE_SURFACE_CLASS = "border";

export const BADGE_VARIANT_STYLES: Record<BadgeVariant, string> = {
  brand:
    "bg-[#E8F4F0] text-[#1D725E] border-[#35977D]/65 shadow-[2px_2px_0px_rgba(29,114,94,0.28)]",
  success:
    "bg-[#ECFDF3] text-[#027A48] border-[#12B76A]/65 shadow-[2px_2px_0px_rgba(2,122,72,0.25)]",
  info:
    "bg-[#EFF8FF] text-[#175CD3] border-[#2E90FA]/65 shadow-[2px_2px_0px_rgba(23,92,211,0.24)]",
  warning:
    "bg-[#FFFAEB] text-[#B54708] border-[#F79009]/65 shadow-[2px_2px_0px_rgba(181,71,8,0.24)]",
  error:
    "bg-[#FEF3F2] text-[#B42318] border-[#F04438]/65 shadow-[2px_2px_0px_rgba(180,35,24,0.24)]",
  neutral:
    "bg-slate-100 text-slate-700 border-slate-400/80 shadow-[2px_2px_0px_rgba(71,85,105,0.26)]",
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
 * - Viền 1px và bóng cứng 2px được đồng bộ cùng tông màu nền/chữ riêng của từng trạng thái
 *   (brand, success, info, warning, error, neutral).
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
