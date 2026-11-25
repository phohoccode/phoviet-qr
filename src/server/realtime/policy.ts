import 'server-only';
import { ApiFault } from '@/server/security/api';
import { getServiceRoleSupabaseClient } from '@/server/supabase/service-role';

export async function ownerRealtimeEnabled(principalId: string): Promise<boolean> {
  const client = getServiceRoleSupabaseClient(10000);
  const config = await client.from('realtime_delivery_config').select('owner_enabled').eq('singleton', true).single();
  // Missing/uninstalled/disabled infrastructure safely stays on authorized GETs.
  if (config.error || !config.data?.owner_enabled) return false;
  const rate = await client.rpc('p2_rate', { p_key: 'realtime-auth:' + principalId, p_limit: 30 });
  if (rate.error) throw new ApiFault('INTERNAL_ERROR');
  if (rate.data > 0) throw new ApiFault('RATE_LIMITED', { retryAfterSeconds: Number(rate.data) });
  return true;
}
