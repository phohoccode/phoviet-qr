import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getClientEnv } from "@/lib/env/client";
import { getServerEnv } from "@/lib/env/server";

const clientCache = new Map<string, SupabaseClient>();

/**
 * Trả về singleton stateless SupabaseClient cho service_role theo cặp (url, key, timeoutMs).
 * Tránh cấp phát lại kết nối/client object trên mỗi HTTP request ở giờ cao điểm,
 * đồng thời vẫn tự động thích ứng khi kiểm thử dùng vi.stubEnv().
 */
export function getServiceRoleSupabaseClient(timeoutMs = 15000): SupabaseClient {
  const url = getClientEnv().NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = getServerEnv().SUPABASE_SERVICE_ROLE_KEY;
  const cacheKey = `${url}::${serviceKey}::${timeoutMs}`;

  const existing = clientCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const client = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          signal: init?.signal
            ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)])
            : AbortSignal.timeout(timeoutMs),
        }),
    },
  });

  if (clientCache.size >= 8) {
    clientCache.clear();
  }
  clientCache.set(cacheKey, client);
  return client;
}
