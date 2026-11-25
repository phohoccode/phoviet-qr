import React from 'react';
import { MapPin, ShoppingBag, Lock, CheckCircle2 } from 'lucide-react';
import type { OrderType, TableOrderingAccess, TableEntryMode } from '../../../docs/contracts/types';
import { Badge } from '@/components/ui';

interface CustomerModeBadgeProps {
  mode: OrderType;
  tableLabel?: string | null;
  orderingAccess?: TableOrderingAccess;
  effectiveTableEntryMode?: TableEntryMode;
  className?: string;
}

/**
 * CustomerModeBadge — Hiển thị ngữ cảnh vị trí của khách hàng dùng Badge chuẩn Neo-Brutalism nhẹ.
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
        <Badge
          variant="warning"
          size="md"
          icon={<Lock className="w-3.5 h-3.5" aria-hidden="true" />}
          className={`gap-1.5 ${className}`}
          role="status"
          aria-label={`Ngữ cảnh gọi món: ${rawLabel} đang có khách sử dụng`}
        >
          {rawLabel}
        </Badge>
      );
    }

    if (orderingAccess === 'claimed_by_me') {
      return (
        <Badge
          variant="brand"
          size="md"
          icon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
          className={`gap-1.5 ${className}`}
          role="status"
          aria-label={`Ngữ cảnh gọi món: Bạn đang gọi món tại ${rawLabel}`}
        >
          {rawLabel}
        </Badge>
      );
    }

    return (
      <Badge
        variant="brand"
        size="md"
        icon={<MapPin className="w-3.5 h-3.5" aria-hidden="true" />}
        className={`gap-1.5 ${className}`}
        role="status"
        aria-label={`Ngữ cảnh gọi món: ${rawLabel}`}
      >
        {rawLabel}
      </Badge>
    );
  }

  return (
    <Badge
      variant="neutral"
      size="md"
      icon={<ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />}
      className={`gap-1.5 ${className}`}
      role="status"
      aria-label="Ngữ cảnh gọi món: Mua mang đi"
    >
      Mang đi
    </Badge>
  );
};
