import { z } from "zod";

function isAdminKey(value) {
  if (value.startsWith("sb_secret_")) return value.length > "sb_secret_".length;
  try {
    const parts = value.split(".");
    return (
      parts.length === 3 &&
      JSON.parse(Buffer.from(parts[1], "base64url").toString()).role ===
        "service_role"
    );
  } catch {
    return false;
  }
}

export const bootstrapConnection = {
  NEXT_PUBLIC_SUPABASE_URL: z.url().refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    );
  }),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().refine(isAdminKey),
};

export function createBootstrapClient(config, makeClient) {
  return makeClient(
    config.NEXT_PUBLIC_SUPABASE_URL,
    config.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init = {}) => {
          const timeout = AbortSignal.timeout(15000);
          return fetch(input, {
            ...init,
            signal: init.signal
              ? AbortSignal.any([init.signal, timeout])
              : timeout,
          });
        },
      },
    },
  );
}

export const kdsBootstrapStoreKey = "qr_kds_bootstrap_store_id";

async function findUser(admin, email, fail) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 1000 });
    if (error || !data)
      fail(
        "auth_unavailable",
        "Không thể đọc Auth users. Kiểm tra service-role key và project Supabase.",
      );
    const user = data.users.find(
      (candidate) => candidate.email?.toLowerCase() === email,
    );
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
}

export async function getOrCreateBootstrapUser(
  admin,
  email,
  password,
  fail,
  appMetadata,
) {
  let user = await findUser(admin, email, fail);
  let created = false;
  if (!user) {
    const result = await admin.createUser({
      email,
      password,
      email_confirm: true,
      ...(appMetadata && { app_metadata: appMetadata }),
    });
    user = result.data?.user;
    created = !result.error && !!user;
    if (!created) {
      // Reconcile only a duplicate-email race. Other Auth errors are real failures.
      const duplicate =
        ["email_exists", "user_already_exists"].includes(result.error?.code) ||
        /already exists|email exists|duplicate/i.test(
          result.error?.message ?? "",
        );
      user = duplicate ? await findUser(admin, email, fail) : null;
      if (!user)
        fail(
          "auth_create_failed",
          "Không tạo được Auth user. Kiểm tra chính sách mật khẩu của Supabase và quyền admin.",
        );
    }
  }
  if (!user.email_confirmed_at)
    fail(
      "email_unconfirmed",
      "User đã tồn tại nhưng email chưa xác nhận. Xác nhận trong Supabase Auth trước khi bootstrap.",
    );
  return { user, created };
}
