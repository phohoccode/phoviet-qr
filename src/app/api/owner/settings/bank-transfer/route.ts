import type { NextRequest } from 'next/server';
import { apiFailure, apiSuccess, checkOrigin, noQuery, readJson } from '@/server/security/api';
import { requireApiOwner } from '@/server/security/owner';
import { withApiTrace } from '@/server/security/trace';
import { patchStoreBankTransferInput } from '@/lib/validations/bank-transfer-settings';
import {
  getStoreBankTransferSettings,
  patchStoreBankTransferSettings,
} from '@/server/settings/bank-transfer';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      noQuery(request);
      const owner = await requireApiOwner();
      return apiSuccess(await getStoreBankTransferSettings(owner));
    } catch (error) {
      return apiFailure(error);
    }
  });
}

export async function PATCH(request: NextRequest) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request);
      noQuery(request);
      const owner = await requireApiOwner();
      const input = await readJson(request, patchStoreBankTransferInput);
      return apiSuccess(await patchStoreBankTransferSettings(owner, input));
    } catch (error) {
      return apiFailure(error);
    }
  });
}
