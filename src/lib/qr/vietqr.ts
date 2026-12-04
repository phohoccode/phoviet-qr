/**
 * Chuẩn hóa chuỗi và tạo payload VietQR (EMVCo / NAPAS 247) nội bộ để tự sinh
 * mã QR chuyển khoản ngân hàng theo từng hóa đơn bàn mà không cần gọi API ngoài.
 */

export interface VietQrBankOption {
  bin: string;
  code: string;
  shortName: string;
  name: string;
  logoPath: string;
  brandColor: string;
  aliases?: readonly string[];
}

export const VIETQR_BANKS: readonly VietQrBankOption[] = [
  { bin: '970436', code: 'VCB', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại thương Việt Nam', logoPath: '/banks/970436.png', brandColor: '#006E3A', aliases: ['VCB', 'VIETCOMBANK'] },
  { bin: '970407', code: 'TCB', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam', logoPath: '/banks/970407.png', brandColor: '#E51937', aliases: ['TCB', 'TECHCOMBANK'] },
  { bin: '970422', code: 'MB', shortName: 'MB Bank', name: 'Ngân hàng TMCP Quân đội', logoPath: '/banks/970422.png', brandColor: '#141ED2', aliases: ['MB', 'MBBANK', 'MB BANK'] },
  { bin: '970418', code: 'BIDV', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển VN', logoPath: '/banks/970418.png', brandColor: '#005A4B', aliases: ['BIDV'] },
  { bin: '970415', code: 'ICB', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam', logoPath: '/banks/970415.png', brandColor: '#00539F', aliases: ['ICB', 'VIETINBANK', 'VIETIN BANK'] },
  { bin: '970416', code: 'ACB', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu', logoPath: '/banks/970416.png', brandColor: '#0060AE', aliases: ['ACB'] },
  { bin: '970432', code: 'VPB', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', logoPath: '/banks/970432.png', brandColor: '#008C45', aliases: ['VPB', 'VPBANK'] },
  { bin: '970423', code: 'TPB', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong', logoPath: '/banks/970423.png', brandColor: '#662D91', aliases: ['TPB', 'TPBANK'] },
  { bin: '970403', code: 'STB', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín', logoPath: '/banks/970403.png', brandColor: '#005DAA', aliases: ['STB', 'SACOMBANK'] },
  { bin: '970405', code: 'VBA', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp & PTNT VN', logoPath: '/banks/970405.png', brandColor: '#AE1C3F', aliases: ['VBA', 'AGRIBANK'] },
  { bin: '970441', code: 'VIB', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam', logoPath: '/banks/970441.png', brandColor: '#0066B3', aliases: ['VIB'] },
  { bin: '970437', code: 'HDB', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM', logoPath: '/banks/970437.png', brandColor: '#D71921', aliases: ['HDB', 'HDBANK'] },
  { bin: '970448', code: 'OCB', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông', logoPath: '/banks/970448.png', brandColor: '#008C44', aliases: ['OCB'] },
  { bin: '970426', code: 'MSB', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam', logoPath: '/banks/970426.png', brandColor: '#F37021', aliases: ['MSB', 'MARITIME BANK'] },
  { bin: '970440', code: 'SEAB', shortName: 'SeABank', name: 'Ngân hàng TMCP Đông Nam Á', logoPath: '/banks/970440.png', brandColor: '#E31837', aliases: ['SEAB', 'SEABANK'] },
  { bin: '970443', code: 'SHB', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội', logoPath: '/banks/970443.png', brandColor: '#F37021', aliases: ['SHB'] },
  { bin: '970449', code: 'LPB', shortName: 'LPBank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam', logoPath: '/banks/970449.png', brandColor: '#F7941D', aliases: ['LPB', 'LPBANK', 'LIENVIETPOSTBANK'] },
  { bin: '970431', code: 'EIB', shortName: 'Eximbank', name: 'Ngân hàng TMCP Xuất Nhập Khẩu VN', logoPath: '/banks/970431.png', brandColor: '#0072BC', aliases: ['EIB', 'EXIMBANK'] },
  { bin: '970428', code: 'NAB', shortName: 'Nam A Bank', name: 'Ngân hàng TMCP Nam Á', logoPath: '/banks/970428.png', brandColor: '#0054A6', aliases: ['NAB', 'NAMABANK', 'NAM A BANK'] },
  { bin: '963388', code: 'TIMO', shortName: 'Timo / BVBank', name: 'Ngân hàng số Timo by BVBank', logoPath: '/banks/963388.png', brandColor: '#5B2D90', aliases: ['TIMO', 'TIMO BY BVBANK'] },
  { bin: '546034', code: 'CAKE', shortName: 'Cake by VPBank', name: 'Ngân hàng số Cake by VPBank', logoPath: '/banks/546034.png', brandColor: '#FF2D87', aliases: ['CAKE', 'CAKE BY VPBANK'] },
  { bin: '970425', code: 'ABB', shortName: 'ABBANK', name: 'Ngân hàng TMCP An Bình', logoPath: '/banks/970425.png', brandColor: '#008C8C', aliases: ['ABB', 'ABBANK', 'AN BINH'] },
  { bin: '970409', code: 'BAB', shortName: 'Bac A Bank', name: 'Ngân hàng TMCP Bắc Á', logoPath: '/banks/970409.png', brandColor: '#F37021', aliases: ['BAB', 'BACABANK', 'BAC A BANK'] },
  { bin: '970454', code: 'VCCB', shortName: 'BVBank', name: 'Ngân hàng TMCP Bản Việt', logoPath: '/banks/970454.png', brandColor: '#004A8F', aliases: ['VCCB', 'BVBANK', 'VIETCAPITALBANK', 'BAN VIET'] },
  { bin: '970412', code: 'PVCB', shortName: 'PVcomBank', name: 'Ngân hàng TMCP Đại Chúng Việt Nam', logoPath: '/banks/970412.png', brandColor: '#F39200', aliases: ['PVCB', 'PVCOMBANK'] },
  { bin: '970424', code: 'SHBVN', shortName: 'Shinhan Bank', name: 'Ngân hàng TNHH MTV Shinhan Việt Nam', logoPath: '/banks/970424.png', brandColor: '#0046FF', aliases: ['SHBVN', 'SHINHAN', 'SHINHANBANK'] },
  { bin: '970452', code: 'KLB', shortName: 'KienlongBank', name: 'Ngân hàng TMCP Kiên Long', logoPath: '/banks/970452.png', brandColor: '#005A9C', aliases: ['KLB', 'KIENLONGBANK'] },
  { bin: '970433', code: 'VIETBANK', shortName: 'VietBank', name: 'Ngân hàng TMCP Việt Nam Thương Tín', logoPath: '/banks/970433.png', brandColor: '#00539B', aliases: ['VIETBANK'] },
  { bin: '970427', code: 'VAB', shortName: 'VietABank', name: 'Ngân hàng TMCP Việt Á', logoPath: '/banks/970427.png', brandColor: '#004B8D', aliases: ['VAB', 'VIETABANK'] },
  { bin: '970438', code: 'BVB', shortName: 'BaoViet Bank', name: 'Ngân hàng TMCP Bảo Việt', logoPath: '/banks/970438.png', brandColor: '#0068B3', aliases: ['BVB', 'BAOVIETBANK', 'BAOVIET BANK'] },
  { bin: '970419', code: 'NCB', shortName: 'NCB', name: 'Ngân hàng TMCP Quốc Dân', logoPath: '/banks/970419.png', brandColor: '#00549E', aliases: ['NCB'] },
  { bin: '970430', code: 'PGB', shortName: 'PGBank', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển', logoPath: '/banks/970430.png', brandColor: '#006CB7', aliases: ['PGB', 'PGBANK'] },
  { bin: '970400', code: 'SGICB', shortName: 'SaigonBank', name: 'Ngân hàng TMCP Sài Gòn Công Thương', logoPath: '/banks/970400.png', brandColor: '#005BAA', aliases: ['SGICB', 'SAIGONBANK'] },
  { bin: '970446', code: 'COOPBANK', shortName: 'Co-opBank', name: 'Ngân hàng Hợp tác xã Việt Nam', logoPath: '/banks/970446.png', brandColor: '#006EB8', aliases: ['COOPBANK', 'CO-OPBANK'] },
  { bin: '970429', code: 'SCB', shortName: 'SCB', name: 'Ngân hàng TMCP Sài Gòn', logoPath: '/banks/970429.png', brandColor: '#00579E', aliases: ['SCB'] },
  { bin: '970406', code: 'VIKKI', shortName: 'Vikki', name: 'Ngân hàng số Vikki by HDBank', logoPath: '/banks/970406.png', brandColor: '#5C2D91', aliases: ['VIKKI', 'DONGABANK', 'DOB'] },
  { bin: '546035', code: 'UBANK', shortName: 'Ubank', name: 'Ngân hàng số Ubank by VPBank', logoPath: '/banks/546035.png', brandColor: '#008C45', aliases: ['UBANK'] },
  { bin: '963326', code: 'TNEX', shortName: 'TNEX', name: 'Ngân hàng số TNEX by MSB', logoPath: '/banks/963326.png', brandColor: '#00A79D', aliases: ['TNEX'] },
  { bin: '971025', code: 'MOMO', shortName: 'MoMo', name: 'Ví điện tử MoMo', logoPath: '/banks/971025.png', brandColor: '#A50064', aliases: ['MOMO'] },
  { bin: '971101', code: 'ZALOPAY', shortName: 'ZaloPay', name: 'Ví điện tử ZaloPay', logoPath: '/banks/971101.png', brandColor: '#0068FF', aliases: ['ZALOPAY'] },
  { bin: '971005', code: 'VTLMONEY', shortName: 'ViettelMoney', name: 'Viettel Money', logoPath: '/banks/971005.png', brandColor: '#EE0033', aliases: ['VTLMONEY', 'VIETTELMONEY', 'VIETTEL MONEY'] },
  { bin: '971011', code: 'VNPTMONEY', shortName: 'VNPTMoney', name: 'VNPT Money', logoPath: '/banks/971011.png', brandColor: '#0066B3', aliases: ['VNPTMONEY', 'VNPT MONEY'] },
  { bin: '458761', code: 'HSBC', shortName: 'HSBC', name: 'Ngân hàng TNHH MTV HSBC Việt Nam', logoPath: '/banks/458761.png', brandColor: '#DB0011', aliases: ['HSBC'] },
  { bin: '970410', code: 'SCVN', shortName: 'Standard Chartered', name: 'Ngân hàng Standard Chartered Việt Nam', logoPath: '/banks/970410.png', brandColor: '#0072AA', aliases: ['SCVN', 'STANDARDCHARTERED'] },
  { bin: '970457', code: 'WVN', shortName: 'Woori', name: 'Ngân hàng TNHH MTV Woori Việt Nam', logoPath: '/banks/970457.png', brandColor: '#0067AC', aliases: ['WVN', 'WOORI', 'WOORI BANK'] },
  { bin: '422589', code: 'CIMB', shortName: 'CIMB', name: 'Ngân hàng TNHH MTV CIMB Việt Nam', logoPath: '/banks/422589.png', brandColor: '#790008', aliases: ['CIMB'] },
  { bin: '668888', code: 'KBANK', shortName: 'KBank', name: 'Ngân hàng Đại chúng TNHH Kasikornbank', logoPath: '/banks/668888.png', brandColor: '#138F2D', aliases: ['KBANK'] },
  { bin: '970458', code: 'UOB', shortName: 'UOB', name: 'Ngân hàng United Overseas Bank Việt Nam', logoPath: '/banks/970458.png', brandColor: '#0B3A82', aliases: ['UOB', 'UNITEDOVERSEAS'] },
  { bin: '970439', code: 'PBVN', shortName: 'Public Bank', name: 'Ngân hàng TNHH MTV Public Việt Nam', logoPath: '/banks/970439.png', brandColor: '#CF142B', aliases: ['PBVN', 'PUBLICBANK', 'PUBLIC BANK'] },
  { bin: '970442', code: 'HLBVN', shortName: 'Hong Leong', name: 'Ngân hàng TNHH MTV Hong Leong Việt Nam', logoPath: '/banks/970442.png', brandColor: '#002D72', aliases: ['HLBVN', 'HONGLEONG', 'HONG LEONG'] },
  { bin: '970444', code: 'CBB', shortName: 'VCBNeo', name: 'Ngân hàng TMCP Ngoại thương Công nghệ số', logoPath: '/banks/970444.png', brandColor: '#006E3A', aliases: ['CBB', 'CBBANK', 'VCBNEO'] },
  { bin: '970408', code: 'GPB', shortName: 'GPBank', name: 'Ngân hàng Dầu khí Toàn cầu', logoPath: '/banks/970408.png', brandColor: '#004C97', aliases: ['GPB', 'GPBANK'] },
  { bin: '970414', code: 'MBV', shortName: 'MBV', name: 'Ngân hàng Việt Nam Hiện Đại (MBV)', logoPath: '/banks/970414.png', brandColor: '#141ED2', aliases: ['MBV', 'OCEANBANK'] },
] as const;

function normalizeBankLookupKey(value: string): string {
  return value
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function findVietQrBankByBin(bin: string | null | undefined): VietQrBankOption | null {
  if (!bin) return null;
  const cleanBin = bin.replace(/\D/g, '');
  return VIETQR_BANKS.find((bank) => bank.bin === cleanBin) ?? null;
}

export function findVietQrBank({
  bin,
  name,
}: {
  bin?: string | null;
  name?: string | null;
}): VietQrBankOption | null {
  const byBin = findVietQrBankByBin(bin);
  if (byBin) return byBin;
  if (!name) return null;

  const key = normalizeBankLookupKey(name);
  if (!key) return null;

  return (
    VIETQR_BANKS.find((bank) => {
      if (normalizeBankLookupKey(bank.code) === key) return true;
      if (normalizeBankLookupKey(bank.shortName) === key) return true;
      if (normalizeBankLookupKey(bank.name) === key) return true;
      return bank.aliases?.some((alias) => normalizeBankLookupKey(alias) === key) ?? false;
    }) ?? null
  );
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
