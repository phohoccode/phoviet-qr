import "server-only";

import { cache } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  PlatformAdminAccessError,
  verifyPlatformAdmin,
  type PlatformAdminContext,
} from "./verify-platform-admin";
import { logAuthEvent } from "./log";

export async function getCurrentPlatformAdmin(): Promise<PlatformAdminContext | null> {
  let refreshRequired = false;
  try {
    const client = await createServerSupabaseClient({
      cookieMode: "read-only",
      onRefreshRequired: () => {
        refreshRequired = true;
      },
    });
    const admin = await verifyPlatformAdmin(client);
    if (admin && refreshRequired) {
      throw new PlatformAdminAccessError("refresh_required");
    }
    return admin;
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof PlatformAdminAccessError) throw error;
    logAuthEvent("auth.guard_failed");
    throw new PlatformAdminAccessError("unavailable");
  }
}

/** Page/layout guard for /admin. API routes must authorize independently via requireApiPlatformAdmin(). */
export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  let admin: PlatformAdminContext | null = null;
  let destination: string | undefined;
  try {
    admin = await getCurrentPlatformAdmin();
  } catch (error) {
    unstable_rethrow(error);
    destination =
      error instanceof PlatformAdminAccessError &&
      error.code === "refresh_required"
        ? "/api/admin/auth/refresh"
        : error instanceof PlatformAdminAccessError &&
            error.code === "forbidden"
          ? "/admin/login?reason=access_denied"
          : "/admin/login?reason=service_unavailable";
  }
  if (destination) redirect(destination);
  if (!admin) redirect("/admin/login");
  return admin;
}

export const requirePlatformAdminCached = cache(requirePlatformAdmin);
