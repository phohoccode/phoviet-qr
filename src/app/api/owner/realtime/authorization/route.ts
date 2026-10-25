import { createServerSupabaseClient } from "@/lib/supabase/server";
import { verifyOwner, OwnerAccessError } from "@/server/auth/verify-owner";
import {
  apiFailure,
  apiSuccess,
  ApiFault,
  checkOrigin,
  noQuery,
} from "@/server/security/api";
import type { OwnerRealtimeAuthorization } from "@/features/realtime/types";
import { ownerRealtimeEnabled } from "@/server/realtime/policy";
import { withApiTrace } from "@/server/security/trace";

export const runtime = "nodejs";

/** Native owner access JWT in memory only. Never return refresh/service tokens.
 * getSession is used for token extraction only AFTER remote user+membership
 * verification on the same request-scoped SSR client. No input store/topic.
 */
export async function POST(request: Request) {
  return withApiTrace(request, async () => {
    try {
      checkOrigin(request);
      noQuery(request);
      const client = await createServerSupabaseClient({ cookieMode: "write" });
      const owner = await verifyOwner(client);
      if (!owner) throw new ApiFault("UNAUTHORIZED");
      if (
        process.env.OWNER_REALTIME_ENABLED !== "true" ||
        !(await ownerRealtimeEnabled(owner.authUserId))
      ) {
        return apiSuccess<OwnerRealtimeAuthorization>({
          enabled: false,
          reason: "DISABLED",
        });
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
      return apiSuccess<OwnerRealtimeAuthorization>({
        enabled: true,
        principalId: owner.authUserId,
        storeId: owner.storeId,
        topic: `owner:${owner.storeId}`,
        accessToken: session.access_token,
        expiresAt: session.expires_at,
        voiceEnabled: process.env.SMART_VOICE_ENABLED === "true",
      });
    } catch (error) {
      if (error instanceof OwnerAccessError && error.code === "forbidden")
        return apiFailure(new ApiFault("FORBIDDEN"));
      return apiFailure(error);
    }
  });
}
