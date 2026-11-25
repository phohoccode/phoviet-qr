import { z } from 'zod';

export interface StoreBankTransferSettingsView {
  configured: boolean;
  bankBin: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountName: string | null;
  updatedAt: string | null;
}

export interface PatchStoreBankTransferInput {
  bankBin: string | null;
  accountNumber: string | null;
  accountName: string | null;
}

const optionalTrimmedString = (maxLength: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== 'string') return value ?? null;
      const trimmed = value.trim();
      return trimmed.length === 0 ? null : trimmed;
    },
    z.string().max(maxLength).nullable(),
  );

export const patchStoreBankTransferInput = z
  .strictObject({
    bankBin: optionalTrimmedString(6),
    accountNumber: optionalTrimmedString(32),
    accountName: optionalTrimmedString(120),
  })
  .superRefine((data, ctx) => {
    const isClearing = data.bankBin === null && data.accountNumber === null;
    if (isClearing) return;

    if (!data.bankBin || !/^[0-9]{6}$/.test(data.bankBin)) {
      ctx.addIssue({
        code: 'custom',
        path: ['bankBin'],
        message: 'Vui lòng chọn ngân hàng nhận chuyển khoản.',
      });
    }

    const cleanedAccount = data.accountNumber?.replace(/\s+/g, '') ?? '';
    if (!/^[A-Za-z0-9]{4,32}$/.test(cleanedAccount)) {
      ctx.addIssue({
        code: 'custom',
        path: ['accountNumber'],
        message: 'Số tài khoản phải gồm 4 đến 32 ký tự chữ hoặc số.',
      });
    }
  })
  .transform((data): PatchStoreBankTransferInput => {
    if (data.bankBin === null && data.accountNumber === null) {
      return { bankBin: null, accountNumber: null, accountName: null };
    }
    return {
      bankBin: data.bankBin,
      accountNumber: data.accountNumber ? data.accountNumber.replace(/\s+/g, '') : null,
      accountName: data.accountName ? data.accountName.toUpperCase() : null,
    };
  });
