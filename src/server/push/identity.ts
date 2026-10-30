import "server-only";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { verifyOwner, OwnerAccessError } from "@/server/auth/verify-owner";
import { ApiFault } from "@/server/security/api";

/** Remote user/membership verification followed by verified JWT session binding. */
export async function requirePushOwner() {
  try {
    const client = await createServerSupabaseClient({ cookieMode: "write" });
    const owner = await verifyOwner(client);
    if (!owner) throw new ApiFault("UNAUTHORIZED");
    const { data, error } = await client.auth.getClaims();
    if (error || data?.claims.sub !== owner.authUserId) throw new ApiFault("UNAUTHORIZED");
    const parsed = z.uuid().safeParse(data.claims.session_id);
    if (!parsed.success) throw new ApiFault("UNAUTHORIZED");
    return { ...owner, sessionId: parsed.data };
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    if (error instanceof OwnerAccessError && error.code === "forbidden") throw new ApiFault("FORBIDDEN");
    throw new ApiFault("INTERNAL_ERROR");
  }
}
