import { createServerSupabaseClient } from "@/lib/supabase/server";
import { verifyOwner, OwnerAccessError } from "@/server/auth/verify-owner";
import {
  apiFailure,
  apiSuccess,
  ApiFault,
  checkOrigin,
  noQuery,
} from "@/server/security/api";
import { getOwnerRealtimeAuthorization } from "@/server/realtime/authorization";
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
      return apiSuccess(await getOwnerRealtimeAuthorization(client, owner));
    } catch (error) {
      if (error instanceof OwnerAccessError && error.code === "forbidden")
        return apiFailure(new ApiFault("FORBIDDEN"));
      return apiFailure(error);
    }
  });
}
