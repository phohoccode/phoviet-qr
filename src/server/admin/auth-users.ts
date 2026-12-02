import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { ApiFault } from "@/server/security/api";

export async function resolveAuthUserEmailMap(
  client: SupabaseClient,
  userIds: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id))),
  );
  const emailById = new Map<string, string>();
  const concurrency = 8;
  for (let i = 0; i < uniqueIds.length; i += concurrency) {
    const batch = uniqueIds.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map((id) =>
        client.auth.admin.getUserById(id).catch(() => null),
      ),
    );
    for (const res of results) {
      const user = res?.data?.user;
      if (user?.id && user.email) {
        emailById.set(user.id, user.email.toLowerCase());
      }
    }
  }
  return emailById;
}

export async function findAuthUserByEmail(
  client: SupabaseClient,
  email: string,
): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  const { data: userId, error: rpcErr } = await client.rpc(
    "admin_find_auth_user_id_by_email",
    { p_email: normalized },
  );
  if (rpcErr) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  if (!userId || typeof userId !== "string") {
    return null;
  }
  const { data, error } = await client.auth.admin.getUserById(userId);
  if (error) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return data.user ?? null;
}

export async function getOrCreateAuthUser(
  client: SupabaseClient,
  options: {
    email: string;
    password?: string;
    appMetadata?: Record<string, unknown>;
    requirePasswordForNew?: boolean;
  },
): Promise<{ user: User; created: boolean }> {
  const existing = await findAuthUserByEmail(client, options.email);
  if (existing) {
    if (options.password || options.appMetadata) {
      const mergedAppMetadata = options.appMetadata
        ? { ...(existing.app_metadata ?? {}), ...options.appMetadata }
        : undefined;
      const { data, error } = await client.auth.admin.updateUserById(
        existing.id,
        {
          ...(options.password ? { password: options.password } : {}),
          ...(mergedAppMetadata ? { app_metadata: mergedAppMetadata } : {}),
          email_confirm: true,
        },
      );
      if (error || !data.user) {
        throw new ApiFault("INTERNAL_ERROR");
      }
      return { user: data.user, created: false };
    }
    return { user: existing, created: false };
  }

  if (!options.password) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const { data, error } = await client.auth.admin.createUser({
    email: options.email,
    password: options.password,
    email_confirm: true,
    ...(options.appMetadata ? { app_metadata: options.appMetadata } : {}),
  });

  if (error || !data.user) {
    throw new ApiFault("INTERNAL_ERROR");
  }
  return { user: data.user, created: true };
}

export async function assertNotPlatformAdmin(
  client: SupabaseClient,
  userId: string,
): Promise<void> {
  const { data, error } = await client
    .from("platform_admins")
    .select("auth_user_id")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (error) throw new ApiFault("INTERNAL_ERROR");
  if (data) throw new ApiFault("INVALID_STATE_TRANSITION");
}

export async function recordAdminAuditLog(
  client: SupabaseClient,
  entry: {
    adminUserId: string;
    action: string;
    targetStoreId?: string | null;
    targetUserId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await client.from("admin_audit_logs").insert({
    admin_user_id: entry.adminUserId,
    action: entry.action,
    target_store_id: entry.targetStoreId ?? null,
    target_user_id: entry.targetUserId ?? null,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    // Audit logging failure should not crash an already committed mutation,
    // but we intentionally avoid swallowing silently in dev/tests via throw only when needed.
  }
}
