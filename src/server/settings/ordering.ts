import 'server-only';
import type { OrderingSettingsView, PatchOrderingSettingsInput, ApiErrorCode } from '@contracts';
import type { OwnerContext } from '@/server/auth/verify-owner';
import { ApiFault, validate } from '@/server/security/api';
import { patchOrderingSettingsInput } from '@/lib/validations/ordering-settings';
import { getServiceRoleSupabaseClient } from '@/server/supabase/service-role';

const known = new Set<ApiErrorCode>(['FORBIDDEN', 'VALIDATION_ERROR', 'INVALID_STATE_TRANSITION', 'DUPLICATE_REQUEST_CONFLICT', 'RATE_LIMITED']);
async function execute(owner: OwnerContext, action: 'get' | 'patch', command = {}): Promise<OrderingSettingsView> {
  try {
    const client = getServiceRoleSupabaseClient(15000);
    const { data, error } = await client.rpc('p6_ordering_execute', { action, input: { ...command, storeId: owner.storeId, ownerId: owner.authUserId } });
    if (error || !data || typeof data !== 'object') throw new ApiFault('INTERNAL_ERROR');
    if (data.error) throw new ApiFault(known.has(data.error) ? data.error : 'INTERNAL_ERROR', data.error === 'RATE_LIMITED'
      ? { retryAfterSeconds: Math.max(1, Math.min(60, Number(data.retryAfterSeconds) || 60)) } : undefined);
    if (!data.data || data.data.storeId !== owner.storeId) throw new ApiFault('INTERNAL_ERROR');
    return data.data;
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    throw new ApiFault('INTERNAL_ERROR');
  }
}
export const getOrderingSettings = (owner: OwnerContext) => execute(owner, 'get');
export const patchOrderingSettings = (owner: OwnerContext, input: PatchOrderingSettingsInput) => execute(owner, 'patch', validate(patchOrderingSettingsInput, input));
