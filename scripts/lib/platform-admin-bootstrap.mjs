import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  bootstrapConnection,
  createBootstrapClient,
  getOrCreateBootstrapUser,
} from "./bootstrap-auth.mjs";

export class PlatformAdminBootstrapError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "PlatformAdminBootstrapError";
    this.code = code;
  }
}

const fail = (code, message) => {
  throw new PlatformAdminBootstrapError(code, message);
};

const schema = z.object({
  ...bootstrapConnection,
  PLATFORM_ADMIN_BOOTSTRAP_EMAIL: z.email().trim().toLowerCase(),
  PLATFORM_ADMIN_BOOTSTRAP_PASSWORD: z.string().min(12).max(72),
  PLATFORM_ADMIN_BOOTSTRAP_LABEL: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional(),
});

export function readPlatformAdminBootstrapEnv(env) {
  if (
    !env.PLATFORM_ADMIN_BOOTSTRAP_ENABLED ||
    env.PLATFORM_ADMIN_BOOTSTRAP_ENABLED === "false"
  ) {
    return null;
  }
  if (env.PLATFORM_ADMIN_BOOTSTRAP_ENABLED !== "true") {
    fail(
      "config_invalid",
      "PLATFORM_ADMIN_BOOTSTRAP_ENABLED phải là true hoặc false.",
    );
  }
  const result = schema.safeParse(env);
  if (!result.success) {
    const fields = [
      ...new Set(result.error.issues.map((issue) => issue.path.join("."))),
    ];
    fail(
      "config_invalid",
      `Cấu hình bootstrap platform admin thiếu hoặc không hợp lệ: ${fields.join(", ")}. Xem .env.example.`,
    );
  }
  return result.data;
}

/** Trusted Node startup/CLI task only. Never imported into the Next app/client bundle. */
export async function bootstrapPlatformAdmin(env, makeClient = createClient) {
  const config = readPlatformAdminBootstrapEnv(env);
  if (!config) return { status: "disabled" };
  const client = createBootstrapClient(config, makeClient);

  const preflight = await client
    .from("platform_admins")
    .select("auth_user_id")
    .limit(0);
  if (preflight.error) {
    if (preflight.error.code === "42501") {
      fail(
        "database_permission_denied",
        "Service-role chưa có quyền đọc platform_admins. Chạy migration Phase 1 trước khi thử lại.",
      );
    }
    fail(
      "migration_required",
      "Chưa có bảng platform_admins. Chạy migration 20261202000100_multi_store_config_foundation.sql trước.",
    );
  }

  const { user, created } = await getOrCreateBootstrapUser(
    client.auth.admin,
    config.PLATFORM_ADMIN_BOOTSTRAP_EMAIL,
    config.PLATFORM_ADMIN_BOOTSTRAP_PASSWORD,
    fail,
  );

  const existingOwner = await client
    .from("owner_members")
    .select("auth_user_id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (existingOwner.error) {
    fail(
      "database_unavailable",
      "Không thể kiểm tra xung đột tài khoản owner_members.",
    );
  }
  if (existingOwner.data) {
    fail(
      "role_conflict",
      "Email platform admin đang là tài khoản chủ quán (owner_members). Hãy dùng email riêng.",
    );
  }

  const existingAdmin = await client
    .from("platform_admins")
    .select("auth_user_id, active")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (existingAdmin.error) {
    fail(
      "database_unavailable",
      "Không thể đọc platform_admins. Kiểm tra migration và quyền service-role.",
    );
  }

  if (existingAdmin.data) {
    if (!existingAdmin.data.active) {
      fail(
        "admin_disabled",
        "Tài khoản platform admin đã bị vô hiệu hóa (active=false).",
      );
    }
    return { status: "existing" };
  }

  const insertResult = await client.from("platform_admins").insert({
    auth_user_id: user.id,
    label: config.PLATFORM_ADMIN_BOOTSTRAP_LABEL ?? "Platform Owner",
    active: true,
  });

  if (insertResult.error) {
    const check = await client
      .from("platform_admins")
      .select("auth_user_id, active")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    if (!check.data || !check.data.active) {
      fail(
        "admin_create_failed",
        "Không thể cấp quyền platform admin trong DB.",
      );
    }
  }

  return { status: created ? "created" : "linked" };
}
