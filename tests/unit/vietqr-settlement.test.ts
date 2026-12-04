import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  VIETQR_BANKS,
  buildTableTransferReference,
  buildVietQrPayload,
  crc16CcittFalse,
  findVietQrBank,
  findVietQrBankByBin,
  sanitizeVietQrText,
} from '@/lib/qr/vietqr';
import {
  computeCashChange,
  getCashDenominationSuggestions,
  parseCashInputVnd,
} from '@/components/owner/tables/table-cash-suggestions';
import { patchStoreBankTransferInput } from '@/lib/validations/bank-transfer-settings';

describe('Self-issued VietQR EMVCo & Cash Settlement Helpers', () => {
  it('builds valid EMVCo NAPAS 247 VietQR payload with dynamic amount and CRC-16 checksum', () => {
    const payload = buildVietQrPayload({
      bankBin: '970407',
      accountNumber: '190368889999',
      amountVnd: 35000,
      description: 'Bàn 02 8bdede11',
    });

    expect(payload.startsWith('000201010212')).toBe(true);
    expect(payload).toContain('A000000727');
    expect(payload).toContain('970407');
    expect(payload).toContain('190368889999');
    expect(payload).toContain('5303704');
    expect(payload).toContain('540535000');
    expect(payload).toContain('5802VN');
    expect(payload).toContain('BAN 02 8BDEDE11');
    expect(payload).toContain('QRIBFTTA');

    // Verify trailing CRC tag 6304 + 4 hex chars matches recomputed CRC16
    const body = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(body.endsWith('6304')).toBe(true);
    expect(crc).toBe(crc16CcittFalse(body));
  });

  it('sanitizes Vietnamese diacritics and formats table transfer reference safely', () => {
    expect(sanitizeVietQrText('Phở Việt - Bàn Đặc Biệt!')).toBe('PHO VIET - BAN DAC BIET');
    expect(buildTableTransferReference('Bàn 02', '8bdede11-0000-4000-8000')).toBe('BAN 02 8BDEDE11');
    expect(buildTableTransferReference('VIP 1', '1234abcd')).toBe('BAN VIP 1 1234ABCD');
    expect(findVietQrBankByBin('970436')?.shortName).toBe('Vietcombank');
    expect(findVietQrBank({ name: 'MB Bank' })?.bin).toBe('970422');
    expect(findVietQrBank({ name: 'mbbank' })?.logoPath).toBe('/banks/970422.png');
    expect(findVietQrBank({ name: 'MoMo' })?.bin).toBe('971025');

    for (const bank of VIETQR_BANKS) {
      const logoFile = path.join(process.cwd(), 'public', bank.logoPath.replace(/^\//, ''));
      expect(existsSync(logoFile), `Missing logo file for ${bank.shortName}: ${bank.logoPath}`).toBe(true);
    }
  });

  it('generates cash denomination suggestion chips and calculates change accurately', () => {
    const chips35k = getCashDenominationSuggestions(35000);
    expect(chips35k.map((c) => c.label)).toEqual(['Đủ tiền', '50k', '100k', '200k', '500k']);
    expect(chips35k[0]).toEqual({ amountVnd: 35000, label: 'Đủ tiền', isExact: true });

    const chips135k = getCashDenominationSuggestions(135000);
    expect(chips135k.map((c) => c.label)).toEqual(['Đủ tiền', '200k', '500k', '1tr', '2tr']);

    expect(parseCashInputVnd('200.000 đ')).toBe(200000);
    expect(parseCashInputVnd('')).toBeNull();

    expect(computeCashChange(35000, 100000)).toEqual({
      tenderedVnd: 100000,
      changeVnd: 65000,
      shortageVnd: 0,
      isSufficient: true,
    });
    expect(computeCashChange(35000, 20000)).toEqual({
      tenderedVnd: 20000,
      changeVnd: 0,
      shortageVnd: 15000,
      isSufficient: false,
    });
  });

  it('validates bank transfer settings input for saving and clearing', () => {
    const valid = patchStoreBankTransferInput.parse({
      bankBin: '970422',
      accountNumber: ' 0987 654 321 ',
      accountName: 'pho viet',
    });
    expect(valid).toEqual({
      bankBin: '970422',
      accountNumber: '0987654321',
      accountName: 'PHO VIET',
    });

    const cleared = patchStoreBankTransferInput.parse({
      bankBin: null,
      accountNumber: null,
      accountName: null,
    });
    expect(cleared).toEqual({ bankBin: null, accountNumber: null, accountName: null });

    expect(() =>
      patchStoreBankTransferInput.parse({
        bankBin: '123',
        accountNumber: '0987654321',
        accountName: null,
      }),
    ).toThrow();
  });
});
