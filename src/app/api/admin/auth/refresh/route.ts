import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getClientEnv } from "@/lib/env/client";
import type { Database } from "@/lib/supabase/database";
import {
  PlatformAdminAccessError,
  verifyPlatformAdmin,
} from "@/server/auth/verify-platform-admin";
import { logAuthEvent } from "@/server/auth/log";

/** Cookie refresh transport for /admin; authorization runs in the admin guard. */
export async function GET(request: NextRequest) {
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/admin" },
  });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");

  try {
    const env = getClientEnv();
    const client = createServerClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        cookieOptions: {
          path: "/",
          sameSite: "lax",
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
        },
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (values, cacheHeaders) => {
            for (const { name, value, options } of values) {
              request.cookies.set(name, value);
              response.cookies.set(name, value, options);
            }
            for (const [name, value] of Object.entries(cacheHeaders)) {
              response.headers.set(name, value);
            }
          },
        },
      },
    );
    const admin = await verifyPlatformAdmin(client);
    if (!admin) response.headers.set("Location", "/admin/login");
  } catch (error) {
    if (!(error instanceof PlatformAdminAccessError)) {
      logAuthEvent("auth.refresh_failed");
    }
    const reason =
      error instanceof PlatformAdminAccessError && error.code === "forbidden"
        ? "access_denied"
        : "service_unavailable";
    response.headers.set("Location", `/admin/login?reason=${reason}`);
  }

  return response;
}
