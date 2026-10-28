import type { OwnerQrCode } from '@/types/contracts/table-qr';

export function publicQrUrl(qr: OwnerQrCode | null | undefined): string {
  return qr?.active && !qr.retiredAt ? qr.publicUrl || '' : '';
}

export function activeTakeawayQr(qrs: OwnerQrCode[]): OwnerQrCode | null {
  return qrs.find(qr => qr.type === 'takeaway' && qr.active && !qr.retiredAt) ?? null;
}
