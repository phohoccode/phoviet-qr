export interface CashSuggestionChip {
  amountVnd: number;
  label: string;
  isExact: boolean;
}

const STANDARD_VND_NOTES = [
  20_000,
  50_000,
  100_000,
  200_000,
  500_000,
  1_000_000,
  2_000_000,
] as const;

export function formatShortVndLabel(amountVnd: number): string {
  if (amountVnd >= 1_000_000 && amountVnd % 1_000_000 === 0) {
    return `${amountVnd / 1_000_000}tr`;
  }
  if (amountVnd >= 1_000 && amountVnd % 1_000 === 0) {
    return `${amountVnd / 1_000}k`;
  }
  return `${amountVnd.toLocaleString('vi-VN')} đ`;
}

/**
 * Gợi ý tối đa 5 chip chọn nhanh tiền khách đưa (tùy chọn), bắt đầu từ "Đủ tiền"
 * và các mệnh giá lớn hơn tổng hóa đơn để thu ngân tính tiền thối chỉ với 1 chạm.
 */
export function getCashDenominationSuggestions(totalVnd: number): CashSuggestionChip[] {
  const safeTotal = Number.isFinite(totalVnd) && totalVnd > 0 ? Math.round(totalVnd) : 0;
  if (safeTotal <= 0) return [];

  const suggestions: CashSuggestionChip[] = [
    {
      amountVnd: safeTotal,
      label: 'Đủ tiền',
      isExact: true,
    },
  ];

  for (const note of STANDARD_VND_NOTES) {
    if (note > safeTotal && suggestions.length < 5) {
      suggestions.push({
        amountVnd: note,
        label: formatShortVndLabel(note),
        isExact: false,
      });
    }
  }

  return suggestions;
}

export function parseCashInputVnd(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export interface CashChangeSummary {
  tenderedVnd: number;
  changeVnd: number;
  shortageVnd: number;
  isSufficient: boolean;
}

export function computeCashChange(
  totalVnd: number,
  tenderedVnd: number | null,
): CashChangeSummary | null {
  if (tenderedVnd === null || !Number.isFinite(tenderedVnd)) return null;
  const safeTotal = Math.max(0, Math.round(totalVnd));
  const safeTendered = Math.max(0, Math.round(tenderedVnd));
  const diff = safeTendered - safeTotal;
  return {
    tenderedVnd: safeTendered,
    changeVnd: Math.max(0, diff),
    shortageVnd: Math.max(0, -diff),
    isSufficient: diff >= 0,
  };
}
