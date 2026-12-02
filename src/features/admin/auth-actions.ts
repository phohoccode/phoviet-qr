"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { validateOwnerLogin } from "@/server/auth/login-validation";
import { verifyPlatformAdmin } from "@/server/auth/verify-platform-admin";
import { logAuthEvent } from "@/server/auth/log";

export type AdminLoginActionState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: { email?: string; password?: string };
};

const LOGIN_ERROR =
  "Không thể đăng nhập cổng quản trị nền tảng. Vui lòng kiểm tra thông tin hoặc quyền Super Admin.";

export async function signInPlatformAdminAction(
  _previousState: AdminLoginActionState,
  formData: FormData,
): Promise<AdminLoginActionState> {
  const input = validateOwnerLogin(formData);
  if (!input.success) {
    return {
      status: "error",
      message: "Vui lòng kiểm tra thông tin đăng nhập.",
      fieldErrors: input.fieldErrors,
    };
  }

  try {
    const client = await createServerSupabaseClient({ cookieMode: "write" });
    const { error } = await client.auth.signInWithPassword(input.data);
    if (error) {
      logAuthEvent("auth.login_rejected");
      return { status: "error", message: LOGIN_ERROR };
    }

    try {
      const admin = await verifyPlatformAdmin(client);
      if (!admin) throw new Error("Platform admin authentication required");
    } catch {
      const { error: signOutError } = await client.auth.signOut({
        scope: "local",
      });
      if (signOutError) logAuthEvent("auth.logout_failed");
      return { status: "error", message: LOGIN_ERROR };
    }
  } catch {
    logAuthEvent("auth.login_failed");
    return { status: "error", message: LOGIN_ERROR };
  }

  redirect("/admin");
}

export async function signOutPlatformAdminAction(): Promise<void> {
  try {
    const client = await createServerSupabaseClient({ cookieMode: "write" });
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw new Error("Sign-out failed");
  } catch {
    logAuthEvent("auth.logout_failed");
    throw new Error("Không thể đăng xuất. Vui lòng thử lại.");
  }
  redirect("/admin/login");
}
