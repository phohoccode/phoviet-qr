import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { OwnerRealtimeAuthorization } from "@/features/realtime/types";
import type { Database } from "@/lib/supabase/database";
import type { OwnerContext } from "@/server/auth/verify-owner";
import { ApiFault } from "@/server/security/api";
import { ownerRealtimeEnabled } from "./policy";

/**
 * Builds the owner Realtime credential only after the route has verified the
 * request-scoped owner. Keeping session validation here makes the route a
 * transport adapter while preserving the native Supabase access-token flow.
 */
export async function getOwnerRealtimeAuthorization(
  client: SupabaseClient<Database>,
  owner: OwnerContext,
): Promise<OwnerRealtimeAuthorization> {
  if (
    process.env.OWNER_REALTIME_ENABLED !== "true" ||
    !(await ownerRealtimeEnabled(owner.authUserId))
  ) {
    return { enabled: false, reason: "DISABLED" };
  }

  const { data, error } = await client.auth.getSession();
  const session = data.session;
  if (
    error ||
    !session ||
    session.user.id !== owner.authUserId ||
    !session.expires_at ||
    session.expires_at <= Date.now() / 1000 + 10
  ) {
    throw new ApiFault("UNAUTHORIZED");
  }

  return {
    enabled: true,
    principalId: owner.authUserId,
    storeId: owner.storeId,
    topic: `owner:${owner.storeId}`,
    accessToken: session.access_token,
    expiresAt: session.expires_at,
    voiceEnabled: process.env.SMART_VOICE_ENABLED === "true",
  };
}
