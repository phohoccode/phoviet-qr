import React from 'react';
import { MapPin, ShoppingBag, Lock, CheckCircle2 } from 'lucide-react';
import type { OrderType, TableOrderingAccess, TableEntryMode } from '../../../docs/contracts/types';

interface CustomerModeBadgeProps {
  mode: OrderType;
  tableLabel?: string | null;
  orderingAccess?: TableOrderingAccess;
  effectiveTableEntryMode?: TableEntryMode;
  className?: string;
}

/**
 * CustomerModeBadge — Hiển thị ngữ cảnh vị trí rõ ràng của khách hàng.
 * Phân định rạch ròi giữa Tại bàn (Dine-in) và Mang đi (Takeaway).
 */
export const CustomerModeBadge: React.FC<CustomerModeBadgeProps> = ({
  mode,
  tableLabel,
  orderingAccess,
  className = '',
}) => {
  if (mode === 'dine_in') {
    const rawLabel = tableLabel ? `Bàn ${tableLabel.replace(/bàn\s*/i, '')}` : 'Tại bàn';

    if (orderingAccess === 'table_in_use') {
      return (
        <span
          className={`inline-flex items-center whitespace-nowrap gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FEF6EE] text-[#B54708] border border-[#F9DBAF] ${className}`}
          role="status"
          aria-label={`Ngữ cảnh gọi món: ${rawLabel} đang có khách sử dụng`}
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{rawLabel}</span>
        </span>
      );
    }

    if (orderingAccess === 'claimed_by_me') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC] ${className}`}
          role="status"
          aria-label={`Ngữ cảnh gọi món: Bạn đang gọi món tại ${rawLabel}`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{rawLabel}</span>
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC] ${className}`}
        role="status"
        aria-label={`Ngữ cảnh gọi món: ${rawLabel}`}
      >
        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{rawLabel}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F1F3F2] text-[#55605C] border border-[#DDE2E0] ${className}`}
      role="status"
      aria-label="Ngữ cảnh gọi món: Mua mang đi"
    >
      <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
      <span className='whitespace-nowrap'>Mang đi</span>
    </span>
  );
};
