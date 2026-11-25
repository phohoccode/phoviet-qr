import "server-only";

import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { kitchenSnapshot } from "@/features/kitchen/schemas";
import type { SnapshotRealtimeAuthorization } from "@/features/realtime/types";
import { ApiFault } from "@/server/security/api";

const scope = z.strictObject({
  storeId: z.uuid(),
  grantExpiresAt: z.iso.datetime({ offset: true }),
  realtimeEnabled: z.boolean(),
});
const fault = z.object({
  error: z.enum(["FORBIDDEN", "UNAUTHORIZED", "RATE_LIMITED"]),
  retryAfterSeconds: z.number().int().positive().max(60).optional(),
});

function createKitchenClient(cookieMode: "read-only" | "write" = "write") {
  return createServerSupabaseClient({ cookieMode, cookieName: "pv-kitchen-auth" });
}

type KitchenClient = Awaited<ReturnType<typeof createKitchenClient>>;

async function kitchenRead<T>(client: KitchenClient, action: "snapshot" | "authorize", schema: z.ZodType<T>) {
  const { data, error } = await client.rpc("kds_b01_execute", { action }).abortSignal(AbortSignal.timeout(12000));
  if (error) {
    const isUnauthenticated =
      error.code === "PGRST301" || error.code === "PGRST302" || error.code === "42501";
    throw new ApiFault(isUnauthenticated ? "UNAUTHORIZED" : "INTERNAL_ERROR");
  }
  const rejected = fault.safeParse(data);
  if (rejected.success) {
    const { error: code, retryAfterSeconds } = rejected.data;
    throw new ApiFault(code, code === "RATE_LIMITED" ? { retryAfterSeconds } : undefined);
  }
  const result = z.strictObject({ data: schema }).safeParse(data);
  if (!result.success) throw new ApiFault("INTERNAL_ERROR");
  return result.data.data;
}

function authFailure(status: number | undefined): never {
  if (status === 429) throw new ApiFault("RATE_LIMITED", { retryAfterSeconds: 60 });
  throw new ApiFault(status && status < 500 ? "UNAUTHORIZED" : "INTERNAL_ERROR");
}

async function verifyDevice(client: KitchenClient) {
  const { data, error } = await client.auth.getUser();
  if (error) authFailure(error.status);
  if (!data.user) throw new ApiFault("UNAUTHORIZED");
  return data.user;
}

export async function signInKitchenDevice(email: string, password: string) {
  const client = await createKitchenClient("read-only");
  const { data: { session }, error } = await client.auth.signInWithPassword({ email, password });
  if (error) authFailure(error.status);
  if (!session) throw new ApiFault("UNAUTHORIZED");
  try {
    const { storeId } = await kitchenRead(client, "authorize", scope);
    const writable = await createKitchenClient();
    const { error: persistError } = await writable.auth.setSession(session);
    if (persistError) authFailure(persistError.status);
    return { storeId };
  } catch (error) {
    await client.auth.signOut({ scope: "local" });
    throw error;
  }
}

export async function getKitchenSnapshot() {
  const client = await createKitchenClient();
  const {
    data: { session },
    error,
  } = await client.auth.getSession();
  if (error) authFailure(error.status);
  if (!session) throw new ApiFault("UNAUTHORIZED");
  return kitchenRead(client, "snapshot", kitchenSnapshot);
}

export async function authorizeKitchenRealtime(): Promise<SnapshotRealtimeAuthorization> {
  const client = await createKitchenClient();
  const user = await verifyDevice(client);
  const grant = await kitchenRead(client, "authorize", scope);
  if (!grant.realtimeEnabled || process.env.OWNER_REALTIME_ENABLED !== "true") {
    return { enabled: false, reason: "DISABLED" };
  }
  const { data: { session }, error } = await client.auth.getSession();
  if (error || !session?.expires_at || session.user.id !== user.id) throw new ApiFault("UNAUTHORIZED");
  const expiresAt = Math.min(session.expires_at, Math.floor(Date.parse(grant.grantExpiresAt) / 1000));
  if (expiresAt <= Date.now() / 1000) throw new ApiFault("FORBIDDEN");
  return {
    enabled: true, principalId: user.id, storeId: grant.storeId, topic: `kitchen:${grant.storeId}`,
    accessToken: session.access_token, expiresAt,
  };
}
