import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  PlatformAdminAccessError,
  verifyPlatformAdmin,
  type PlatformAdminContext,
} from "@/server/auth/verify-platform-admin";
import { ApiFault } from "./api";

/** API auth for /api/admin/* routes: returns JSON status, never redirects. */
export async function requireApiPlatformAdmin(): Promise<PlatformAdminContext> {
  try {
    const client = await createServerSupabaseClient({ cookieMode: "write" });
    const admin = await verifyPlatformAdmin(client);
    if (!admin) throw new ApiFault("UNAUTHORIZED");
    return admin;
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    if (error instanceof PlatformAdminAccessError && error.code === "forbidden") {
      throw new ApiFault("FORBIDDEN");
    }
    throw new ApiFault("INTERNAL_ERROR");
  }
}
