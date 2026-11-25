import 'server-only';
import type { OwnerContext } from '@/server/auth/verify-owner';
import { ApiFault, validate } from '@/server/security/api';
import { getServiceRoleSupabaseClient } from '@/server/supabase/service-role';
import { findVietQrBankByBin } from '@/lib/qr/vietqr';
import {
  patchStoreBankTransferInput,
  type PatchStoreBankTransferInput,
  type StoreBankTransferSettingsView,
} from '@/lib/validations/bank-transfer-settings';

interface StoreBankRow {
  bank_bin: string | null;
  bank_account_number: string | null;
  bank_account_name: string | null;
  updated_at: string | null;
}

const UNCONFIGURED_SETTINGS: StoreBankTransferSettingsView = {
  configured: false,
  bankBin: null,
  bankName: null,
  accountNumber: null,
  accountName: null,
  updatedAt: null,
};

function toSettingsView(row: StoreBankRow | null): StoreBankTransferSettingsView {
  if (!row || !row.bank_bin || !row.bank_account_number) {
    return UNCONFIGURED_SETTINGS;
  }
  const bank = findVietQrBankByBin(row.bank_bin);
  return {
    configured: true,
    bankBin: row.bank_bin,
    bankName: bank?.shortName ?? row.bank_bin,
    accountNumber: row.bank_account_number,
    accountName: row.bank_account_name ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function isMissingBankColumnsError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    Boolean(error.message && /bank_bin|bank_account_number|bank_account_name/i.test(error.message))
  );
}

export async function getStoreBankTransferSettings(
  owner: OwnerContext,
): Promise<StoreBankTransferSettingsView> {
  const client = getServiceRoleSupabaseClient(15000);
  const { data, error } = await client
    .from('stores')
    .select('bank_bin, bank_account_number, bank_account_name, updated_at')
    .eq('id', owner.storeId)
    .maybeSingle<StoreBankRow>();

  if (error) {
    // Cho phép UI hoạt động an toàn nếu DB cục bộ chưa chạy migration mới nhất.
    if (isMissingBankColumnsError(error)) return UNCONFIGURED_SETTINGS;
    throw new ApiFault('INTERNAL_ERROR');
  }

  return toSettingsView(data);
}

export async function patchStoreBankTransferSettings(
  owner: OwnerContext,
  rawInput: PatchStoreBankTransferInput,
): Promise<StoreBankTransferSettingsView> {
  const input = validate(patchStoreBankTransferInput, rawInput);
  const client = getServiceRoleSupabaseClient(15000);

  const { data, error } = await client
    .from('stores')
    .update({
      bank_bin: input.bankBin,
      bank_account_number: input.accountNumber,
      bank_account_name: input.accountName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', owner.storeId)
    .select('bank_bin, bank_account_number, bank_account_name, updated_at')
    .maybeSingle<StoreBankRow>();

  if (error || !data) {
    throw new ApiFault('INTERNAL_ERROR');
  }

  return toSettingsView(data);
}
