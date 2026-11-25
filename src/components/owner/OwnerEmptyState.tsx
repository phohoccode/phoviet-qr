'use client';

import React from 'react';
import { Coffee } from 'lucide-react';

interface OwnerEmptyStateProps {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

/**
 * OwnerEmptyState — Khung trạng thái rỗng trình diễn cho dashboard chủ quán.
 */
export const OwnerEmptyState: React.FC<OwnerEmptyStateProps> = ({
  icon: Icon = Coffee,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 text-center text-slate-500 bg-white rounded-2xl border border-slate-200/80 ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-[#E8F4F0] flex items-center justify-center text-[#35977D] mb-3">
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <h4 className="text-sm font-bold text-slate-900">{title}</h4>
      {description && (
        <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-[#35977D] text-white hover:bg-[#2B836B] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] shadow-xs cursor-pointer"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};
