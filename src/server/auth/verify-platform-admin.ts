import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database";
import { logAuthEvent } from "./log";

export type PlatformAdminContext = {
  authUserId: string;
  label: string | null;
};

export class PlatformAdminAccessError extends Error {
  constructor(
    public readonly code: "forbidden" | "unavailable" | "refresh_required",
  ) {
    super("Không thể xác minh quyền quản trị nền tảng.");
    this.name = "PlatformAdminAccessError";
  }
}

/** Verify remotely with Auth, then query RLS-protected platform_admins; never getSession(). */
export async function verifyPlatformAdmin(
  client: SupabaseClient<Database>,
): Promise<PlatformAdminContext | null> {
  const { data, error } = await client.auth.getUser();
  if (error) {
    if (!error.status || error.status >= 500) {
      logAuthEvent("auth.provider_unavailable");
      throw new PlatformAdminAccessError("unavailable");
    }
    return null;
  }
  if (!data.user) return null;

  const admin = await client
    .from("platform_admins")
    .select("auth_user_id, label, active")
    .eq("auth_user_id", data.user.id)
    .eq("active", true)
    .maybeSingle();

  if (admin.error) {
    logAuthEvent("auth.membership_unavailable");
    throw new PlatformAdminAccessError("unavailable");
  }

  if (
    !admin.data ||
    admin.data.auth_user_id !== data.user.id ||
    admin.data.active !== true
  ) {
    logAuthEvent("auth.membership_denied");
    throw new PlatformAdminAccessError("forbidden");
  }

  return {
    authUserId: data.user.id,
    label: admin.data.label ?? null,
  };
}
