/**
 * Chuẩn hóa chuỗi và tạo payload VietQR (EMVCo / NAPAS 247) nội bộ để tự sinh
 * mã QR chuyển khoản ngân hàng theo từng hóa đơn bàn mà không cần gọi API ngoài.
 */

export interface VietQrBankOption {
  bin: string;
  shortName: string;
  name: string;
}

export const VIETQR_BANKS: readonly VietQrBankOption[] = [
  { bin: '970436', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  { bin: '970407', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  { bin: '970422', shortName: 'MB Bank', name: 'Ngân hàng TMCP Quân đội' },
  { bin: '970418', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển VN' },
  { bin: '970415', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam' },
  { bin: '970416', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu' },
  { bin: '970432', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { bin: '970423', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong' },
  { bin: '970403', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
  { bin: '970405', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp & PTNT VN' },
  { bin: '970441', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam' },
  { bin: '970437', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM' },
  { bin: '970448', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông' },
  { bin: '970426', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
  { bin: '970440', shortName: 'SeABank', name: 'Ngân hàng TMCP Đông Nam Á' },
  { bin: '970443', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
  { bin: '970449', shortName: 'LPBank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam' },
  { bin: '970431', shortName: 'Eximbank', name: 'Ngân hàng TMCP Xuất Nhập Khẩu VN' },
  { bin: '970428', shortName: 'Nam A Bank', name: 'Ngân hàng TMCP Nam Á' },
  { bin: '963388', shortName: 'Timo / BVBank', name: 'Ngân hàng số Timo by BVBank' },
  { bin: '546034', shortName: 'Cake by VPBank', name: 'Ngân hàng số Cake by VPBank' },
] as const;

export function findVietQrBankByBin(bin: string | null | undefined): VietQrBankOption | null {
  if (!bin) return null;
  return VIETQR_BANKS.find((bank) => bank.bin === bin) ?? null;
}

/**
 * Loại bỏ dấu tiếng Việt và ký tự đặc biệt để tương thích tất cả app ngân hàng.
 */
export function sanitizeVietQrText(value: string, maxLength = 50): string {
  const ascii = value
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 \-./]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
  return ascii.slice(0, maxLength).trim();
}

/**
 * Tạo nội dung chuyển khoản ngắn gọn, dễ đối chiếu theo tên bàn và mã phiên.
 */
export function buildTableTransferReference(tableLabel: string, sessionId?: string | null): string {
  const cleanLabel = sanitizeVietQrText(tableLabel, 18);
  const shortSession = sanitizeVietQrText((sessionId ?? '').slice(0, 8), 8);
  const base = cleanLabel.startsWith('BAN') ? cleanLabel : `BAN ${cleanLabel}`;
  const raw = shortSession ? `${base} ${shortSession}` : base;
  return raw.slice(0, 35).trim();
}

function tlv(tag: string, value: string): string {
  const length = value.length.toString().padStart(2, '0');
  return `${tag}${length}${value}`;
}

/**
 * Tính checksum CRC-16/CCITT-FALSE theo chuẩn EMVCo (poly 0x1021, init 0xFFFF).
 */
export function crc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface BuildVietQrInput {
  bankBin: string;
  accountNumber: string;
  amountVnd?: number;
  description?: string;
}

/**
 * Sinh chuỗi payload VietQR chuẩn NAPAS 247 (chuyển khoản nhanh 24/7 tới số tài khoản).
 */
export function buildVietQrPayload({
  bankBin,
  accountNumber,
  amountVnd = 0,
  description = '',
}: BuildVietQrInput): string {
  const cleanBin = bankBin.replace(/\D/g, '').slice(0, 6);
  const cleanAccount = accountNumber.replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
  if (cleanBin.length !== 6 || cleanAccount.length < 4) {
    throw new Error('Thông tin ngân hàng hoặc số tài khoản không hợp lệ để tạo mã VietQR.');
  }

  const normalizedAmount = Number.isFinite(amountVnd) && amountVnd > 0 ? Math.round(amountVnd) : 0;
  const cleanDescription = sanitizeVietQrText(description, 50);

  const beneficiary = tlv('00', cleanBin) + tlv('01', cleanAccount);
  const merchantAccountInfo =
    tlv('00', 'A000000727') +
    tlv('01', beneficiary) +
    tlv('02', 'QRIBFTTA');

  const segments = [
    tlv('00', '01'),
    tlv('01', normalizedAmount > 0 ? '12' : '11'),
    tlv('38', merchantAccountInfo),
    tlv('53', '704'),
    ...(normalizedAmount > 0 ? [tlv('54', String(normalizedAmount))] : []),
    tlv('58', 'VN'),
    ...(cleanDescription ? [tlv('62', tlv('08', cleanDescription))] : []),
  ];

  const payloadWithoutCrc = `${segments.join('')}6304`;
  return `${payloadWithoutCrc}${crc16CcittFalse(payloadWithoutCrc)}`;
}

export interface ParsedVietQrInfo {
  bankBin: string | null;
  bank: VietQrBankOption | null;
  accountNumber: string | null;
  amountVnd: number | null;
  description: string | null;
}

function parseEmvTlv(raw: string): Map<string, string> | null {
  const tags = new Map<string, string>();
  let cursor = 0;
  while (cursor + 4 <= raw.length) {
    const tag = raw.slice(cursor, cursor + 2);
    const lenStr = raw.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const valueStart = cursor + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > raw.length) return null;
    tags.set(tag, raw.slice(valueStart, valueEnd));
    cursor = valueEnd;
  }
  return cursor === raw.length ? tags : null;
}

/**
 * Trích xuất an toàn thông tin ngân hàng, số tài khoản, số tiền và nội dung chuyển khoản
 * từ chuỗi payload VietQR (EMVCo / NAPAS 247). Trả về null nếu payload không phải chuỗi EMVCo hợp lệ.
 */
export function parseVietQrPayload(payload: string | null | undefined): ParsedVietQrInfo | null {
  if (!payload || typeof payload !== 'string') return null;
  const trimmed = payload.trim();
  if (!trimmed.startsWith('000201') || trimmed.startsWith('http') || trimmed.startsWith('data:')) {
    return null;
  }

  const root = parseEmvTlv(trimmed);
  if (!root) return null;

  let bankBin: string | null = null;
  let accountNumber: string | null = null;

  // VietQR / NAPAS 247 sử dụng tag 38 (hoặc 26..51 có AID A000000727)
  const merchantRaw = root.get('38');
  if (merchantRaw) {
    const merchant = parseEmvTlv(merchantRaw);
    if (merchant && merchant.get('00') === 'A000000727') {
      const beneficiaryRaw = merchant.get('01');
      if (beneficiaryRaw) {
        const beneficiary = parseEmvTlv(beneficiaryRaw);
        if (beneficiary) {
          const bin = beneficiary.get('00')?.replace(/\D/g, '') ?? '';
          const acct = beneficiary.get('01')?.trim() ?? '';
          if (bin.length === 6) bankBin = bin;
          if (acct.length >= 4) accountNumber = acct;
        }
      }
    }
  }

  const amountRaw = root.get('54');
  const parsedAmount = amountRaw && /^\d+$/.test(amountRaw) ? Number(amountRaw) : null;
  const amountVnd = parsedAmount !== null && Number.isSafeInteger(parsedAmount) && parsedAmount > 0 ? parsedAmount : null;

  let description: string | null = null;
  const additionalRaw = root.get('62');
  if (additionalRaw) {
    const additional = parseEmvTlv(additionalRaw);
    const purpose = additional?.get('08')?.trim();
    if (purpose) description = purpose;
  }

  if (!bankBin && !accountNumber && !description && amountVnd === null) {
    return null;
  }

  return {
    bankBin,
    bank: findVietQrBankByBin(bankBin),
    accountNumber,
    amountVnd,
    description,
  };
}
