'use client';

import React from 'react';

export interface SettingsSectionProps {
  id?: string;
  title: string | React.ReactNode;
  description?: string | React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  'data-testid'?: string;
}

/**
 * SettingsSection — Khối cài đặt phẳng (Modern Flat UI Section).
 * - Không có card bao quanh, không shadow, không background riêng.
 * - Khoảng cách đệm đối xứng đều đặn trước và sau mỗi thanh phân cách ngang (py-7 sm:py-8).
 */
export const SettingsSection: React.FC<SettingsSectionProps> = ({
  id,
  title,
  description,
  headerAction,
  children,
  className = '',
  'data-testid': testId,
}) => {
  return (
    <section
      id={id}
      data-testid={testId}
      className={`py-7 sm:py-8 first:pt-0 last:pb-0 space-y-4 min-w-0 max-w-full ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
        <div className="space-y-1 max-w-2xl min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            {typeof title === 'string' ? (
              <h3 className="text-base font-semibold text-slate-900 tracking-tight">
                {title}
              </h3>
            ) : (
              title
            )}
          </div>
          {description && (
            <p className="text-xs font-normal text-slate-500 leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {headerAction && <div className="shrink-0 max-w-full">{headerAction}</div>}
      </div>

      <div className="pt-2 min-w-0">{children}</div>
    </section>
  );
};

export interface SettingsRowProps {
  label: string | React.ReactNode;
  description?: string | React.ReactNode;
  control?: React.ReactNode;
  badge?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/**
 * SettingsRow — Hàng cài đặt phẳng chuẩn desktop/mobile.
 * - Desktop: Label & mô tả bên trái, điều khiển bên phải.
 * - Mobile: Tự động xuống dòng gọn gàng, touch target >= 44px.
 */
export const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  description,
  control,
  badge,
  children,
  className = '',
}) => {
  return (
    <div
      className={`py-3.5 first:pt-0 border-b border-slate-100 last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="space-y-0.5 min-w-0 flex-1 pr-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs sm:text-sm font-semibold text-slate-900">
            {label}
          </span>
          {badge}
        </div>
        {description && (
          <p className="text-xs text-slate-500 leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {control && <div className="shrink-0 max-w-full self-start sm:self-auto flex flex-wrap items-center gap-2">{control}</div>}
      {children}
    </div>
  );
};

export interface SettingsSwitchProps {
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  isLoading?: boolean;
  ariaLabel: string;
  className?: string;
}

/**
 * SettingsSwitch — Công tắc phẳng chuẩn Modern SaaS, focus ring rõ ràng, transition mượt mà.
 */
export const SettingsSwitch: React.FC<SettingsSwitchProps> = ({
  checked,
  onToggle,
  disabled = false,
  isLoading = false,
  ariaLabel,
  className = '',
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled || isLoading}
      onClick={onToggle}
      className={`
        min-w-11 min-h-9 inline-flex items-center justify-center shrink-0 cursor-pointer rounded-xl
        focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]
        disabled:opacity-50 disabled:cursor-not-allowed select-none
        ${className}
      `}
    >
      <span
        className={`
          relative inline-flex h-6 w-11 items-center rounded-full border-2 border-transparent
          transition-colors duration-150 ease-in-out
          ${checked ? 'bg-[#35977D]' : 'bg-slate-300'}
        `}
      >
        <span
          className={`
            pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs
            transition duration-150 ease-in-out
            ${checked ? 'translate-x-5' : 'translate-x-0'}
          `}
        />
      </span>
    </button>
  );
};
