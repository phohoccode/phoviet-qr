import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getClientEnv } from '@/lib/env/client';
import { getServerEnv } from '@/lib/env/server';
import { ApiFault } from '@/server/security/api';

export async function ownerRealtimeEnabled(principalId: string): Promise<boolean> {
  const client = createClient(getClientEnv().NEXT_PUBLIC_SUPABASE_URL, getServerEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10000) }) },
  });
  const config = await client.from('realtime_delivery_config').select('owner_enabled').eq('singleton', true).single();
  // Missing/uninstalled/disabled infrastructure safely stays on authorized GETs.
  if (config.error || !config.data?.owner_enabled) return false;
  const rate = await client.rpc('p2_rate', { p_key: 'realtime-auth:' + principalId, p_limit: 30 });
  if (rate.error) throw new ApiFault('INTERNAL_ERROR');
  if (rate.data > 0) throw new ApiFault('RATE_LIMITED', { retryAfterSeconds: Number(rate.data) });
  return true;
}
