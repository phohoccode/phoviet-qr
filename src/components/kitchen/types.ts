import type { z } from 'zod';
import type { kitchenSnapshot } from '@/features/kitchen/schemas';

export type KitchenSnapshotData = z.infer<typeof kitchenSnapshot>;
export type KitchenOrder = KitchenSnapshotData['orders'][number];
export type KitchenLine = KitchenOrder['lines'][number];

/** Formats ticket number consistently (e.g. 28 -> "#028", 1 -> "#001") */
export function formatTicketNo(ticketNo: number | null | undefined): string {
  if (ticketNo === null || ticketNo === undefined) return '#---';
  return `#${String(ticketNo).padStart(3, '0')}`;
}

/**
 * Formats time from ISO string for kitchen display.
 * Returns both time of claim and elapsed string (e.g., "14:25 (5 phút)").
 */
export function formatClaimedTime(isoString: string | null | undefined): {
  timeStr: string;
  elapsedMinutes: number;
  elapsedLabel: string;
} {
  if (!isoString) {
    return { timeStr: 'Vừa nhận', elapsedMinutes: 0, elapsedLabel: 'Vừa nhận' };
  }

  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return { timeStr: 'Vừa nhận', elapsedMinutes: 0, elapsedLabel: 'Vừa nhận' };
    }

    const timeStr = date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const elapsedMs = Math.max(0, Date.now() - date.getTime());
    const elapsedMinutes = Math.floor(elapsedMs / 60000);

    let elapsedLabel = `${elapsedMinutes} phút`;
    if (elapsedMinutes < 1) {
      elapsedLabel = 'Vừa nhận';
    } else if (elapsedMinutes >= 60) {
      const hours = Math.floor(elapsedMinutes / 60);
      const mins = elapsedMinutes % 60;
      elapsedLabel = `${hours}h ${mins}p`;
    }

    return { timeStr, elapsedMinutes, elapsedLabel };
  } catch {
    return { timeStr: 'Vừa nhận', elapsedMinutes: 0, elapsedLabel: 'Vừa nhận' };
  }
}
