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

export type KitchenTimerTier = 'new' | 'normal' | 'attention' | 'critical';

export interface KitchenTimerInfo {
  timeStr: string;
  elapsedSeconds: number;
  elapsedMinutes: number;
  elapsedLabel: string;
  durationLabel: string;
  tier: KitchenTimerTier;
  isNew: boolean;
}

/** Formats total seconds into duration string e.g. "08m 45s" or "14m 34s" */
export function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export interface KitchenSlaStyle {
  cardClass: string;
  topBarClass: string;
  timerBadgeClass: string;
  isNew: boolean;
}

/**
 * Returns visual styles according to SLA rules:
 * - isNew: Sky blue pulse border and "Mới" badge
 * - waitMins >= 10: Overdue (Red top bar and badge)
 * - waitMins >= 5: Warning (Amber top bar and badge)
 * - waitMins < 5: Normal (Emerald top bar and badge)
 */
export function getKitchenSlaStyle(
  totalSeconds: number,
  isExplicitNew = false
): KitchenSlaStyle {
  const waitMins = Math.floor(totalSeconds / 60);

  if (isExplicitNew) {
    return {
      cardClass:
        'bg-white dark:bg-[#0F1623] border border-sky-300 dark:border-sky-500/50 animate-new-ring',
      topBarClass: 'bg-sky-500',
      timerBadgeClass:
        'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30',
      isNew: true,
    };
  }

  // Quá hạn (>= 10 phút)
  if (waitMins >= 10) {
    return {
      cardClass:
        'bg-white dark:bg-[#0F1623] border border-red-200 dark:border-red-900/60 shadow-[0_1px_3px_rgba(220,38,38,0.06)]',
      topBarClass: 'bg-red-500',
      timerBadgeClass:
        'bg-[#FEF2F2] dark:bg-red-500/15 text-[#DC2626] dark:text-red-400 border border-red-200/90 dark:border-red-500/30',
      isNew: false,
    };
  }

  // Cảnh báo (5 - 10 phút)
  if (waitMins >= 5) {
    return {
      cardClass:
        'bg-white dark:bg-[#0F1623] border border-amber-200/90 dark:border-amber-800/50 shadow-[0_1px_3px_rgba(0,0,0,0.03)]',
      topBarClass: 'bg-amber-500',
      timerBadgeClass:
        'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200/90 dark:border-amber-500/30',
      isNew: false,
    };
  }

  // Bình thường (< 5 phút)
  return {
    cardClass:
      'bg-white dark:bg-[#0F1623] border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_3px_rgba(0,0,0,0.03)]',
    topBarClass: 'bg-emerald-500',
    timerBadgeClass:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/25',
    isNew: false,
  };
}

let sharedChimeAudioCtx: AudioContext | null = null;

/**
 * Âm báo chuông hai nốt êm dịu (Web Audio API C6 -> E6).
 * Hoạt động offline, không cần tệp âm thanh bên ngoài, tái sử dụng 1 AudioContext duy nhất.
 */
export function playNotificationChime(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedChimeAudioCtx || sharedChimeAudioCtx.state === 'closed') {
      sharedChimeAudioCtx = new AudioCtx();
    }
    const ctx = sharedChimeAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(1046.5, now); // C6
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.36);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318.51, now + 0.14); // E6
    gain2.gain.setValueAtTime(0.001, now + 0.14);
    gain2.gain.exponentialRampToValueAtTime(0.2, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.14);
    osc2.stop(now + 0.62);
  } catch {
    // Bỏ qua nếu trình duyệt chưa kích hoạt user gesture
  }
}

/**
 * Formats time from ISO string for kitchen display.
 */
export function formatClaimedTime(
  isoString: string | null | undefined,
  isExplicitNew = false
): KitchenTimerInfo {
  if (!isoString) {
    return {
      timeStr: 'Vừa nhận',
      elapsedSeconds: 0,
      elapsedMinutes: 0,
      elapsedLabel: '00 phút',
      durationLabel: '00m 00s',
      tier: 'normal',
      isNew: isExplicitNew,
    };
  }

  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return {
        timeStr: 'Vừa nhận',
        elapsedSeconds: 0,
        elapsedMinutes: 0,
        elapsedLabel: '00 phút',
        durationLabel: '00m 00s',
        tier: 'normal',
        isNew: isExplicitNew,
      };
    }

    const timeStr = date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const elapsedMs = Math.max(0, Date.now() - date.getTime());
    const elapsedSeconds = Math.floor(elapsedMs / 1000);
    const elapsedMinutes = Math.floor(elapsedMs / 60000);

    let tier: KitchenTimerTier = 'normal';
    if (isExplicitNew) {
      tier = 'new';
    } else if (elapsedMinutes >= 15) {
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

    const durationLabel = formatDuration(elapsedSeconds);

    return {
      timeStr,
      elapsedSeconds,
      elapsedMinutes,
      elapsedLabel,
      durationLabel,
      tier,
      isNew: isExplicitNew,
    };
  } catch {
    return {
      timeStr: 'Vừa nhận',
      elapsedSeconds: 0,
      elapsedMinutes: 0,
      elapsedLabel: '00 phút',
      durationLabel: '00m 00s',
      tier: 'normal',
      isNew: isExplicitNew,
    };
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
