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

export type KitchenTimerTier = 'normal' | 'attention' | 'critical';

export interface KitchenTimerInfo {
  timeStr: string;
  elapsedMinutes: number;
  elapsedLabel: string;
  tier: KitchenTimerTier;
}

/**
 * Formats time from ISO string for kitchen display.
 * Returns time of claim, elapsed minutes, formatted label ("02 phút", "08 phút", "15 phút"),
 * and the 3 visual tiers (normal < 10m, attention 10-14m, critical >= 15m).
 */
export function formatClaimedTime(isoString: string | null | undefined): KitchenTimerInfo {
  if (!isoString) {
    return { timeStr: 'Vừa nhận', elapsedMinutes: 0, elapsedLabel: '00 phút', tier: 'normal' };
  }

  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return { timeStr: 'Vừa nhận', elapsedMinutes: 0, elapsedLabel: '00 phút', tier: 'normal' };
    }

    const timeStr = date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const elapsedMs = Math.max(0, Date.now() - date.getTime());
    const elapsedMinutes = Math.floor(elapsedMs / 60000);

    let tier: KitchenTimerTier = 'normal';
    if (elapsedMinutes >= 15) {
      tier = 'critical';
    } else if (elapsedMinutes >= 10) {
      tier = 'attention';
    }

    let elapsedLabel: string;
    if (elapsedMinutes >= 60) {
      const hours = String(Math.floor(elapsedMinutes / 60)).padStart(2, '0');
      const mins = String(elapsedMinutes % 60).padStart(2, '0');
      elapsedLabel = `${hours}h ${mins}p`;
    } else {
      elapsedLabel = `${String(elapsedMinutes).padStart(2, '0')} phút`;
    }

    return { timeStr, elapsedMinutes, elapsedLabel, tier };
  } catch {
    return { timeStr: 'Vừa nhận', elapsedMinutes: 0, elapsedLabel: '00 phút', tier: 'normal' };
  }
}

const ALLERGY_KEYWORDS = [
  'dị ứng',
  'di ung',
  'allergy',
  'allergic',
  'kiêng',
  'không ăn được',
  'khong an duoc',
  'sốc phản vệ',
];

/**
 * Checks whether a note contains allergy-related information
 * so the kitchen can highlight it with a critical accent.
 */
export function isAllergyNote(note: string | null | undefined): boolean {
  if (!note) return false;
  const lower = note.toLowerCase();
  return ALLERGY_KEYWORDS.some((kw) => lower.includes(kw));
}
