import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ApiErrorCode, CloseEmptySessionInput, SessionLifecycleResult } from "@contracts";
import type { OwnerContext } from "@/server/auth/verify-owner";
import { getClientEnv } from "@/lib/env/client";
import { getServerEnv } from "@/lib/env/server";
import { resourceId } from "@/lib/validations/table-sessions";
import { closeEmptySessionInput } from "@/lib/validations/session-billing";
import { ApiFault, validate } from "@/server/security/api";

const known = new Set<ApiErrorCode>([
  "FORBIDDEN", "UNAUTHORIZED", "RESOURCE_NOT_FOUND", "VALIDATION_ERROR", "DUPLICATE_REQUEST_CONFLICT",
  "RATE_LIMITED", "SESSION_CHECKOUT_PENDING", "SESSION_STATE_CHANGED", "SESSION_ALREADY_CLOSED",
  "SESSION_HAS_ORDERS", "PAYMENT_PENDING", "PAYMENT_REVIEW_REQUIRED", "INVALID_STATE_TRANSITION",
]);

const session = z.object({
  id: resourceId,
  status: z.literal("closed"),
  openedAt: z.iso.datetime({ offset: true }),
  closedAt: z.iso.datetime({ offset: true }),
  orderCount: z.number().int().nonnegative(),
  totalVnd: z.number().int().nonnegative(),
  paymentStatus: z.enum(["unpaid", "paid"]),
  version: z.number().int().positive(),
  pinState: z.enum(["legacy", "active", "expired"]).optional(),
});
const resultSchema = z.object({
  action: z.literal("close_empty"),
  table: z.object({ id: resourceId, label: z.string().min(1).max(80) }),
  session,
  closedAt: z.iso.datetime({ offset: true }),
});

type DbResult = { data?: unknown; error?: string; count?: number; currentStatus?: "open" | "checkout_pending" | "closed"; currentVersion?: number; tableSessionId?: string; retryAfterSeconds?: number };
const scope = (owner: OwnerContext) => ({ storeId: owner.storeId, ownerId: owner.authUserId });

async function execute(input: Record<string, unknown>): Promise<DbResult> {
  try {
    const env = getClientEnv();
    const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, getServerEnv().SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15000) }) },
    });
    const { data, error } = await client.rpc("p5_session_lifecycle_execute", { action: "close_empty", input });
    if (error || !data || typeof data !== "object") throw new ApiFault("INTERNAL_ERROR");
    const value = data as DbResult;
    if (value.error) {
      const code: ApiErrorCode = known.has(value.error as ApiErrorCode) ? value.error as ApiErrorCode : "INTERNAL_ERROR";
      throw new ApiFault(code, {
        ...(typeof value.count === "number" ? { count: value.count } : {}),
        ...(value.currentStatus ? { currentStatus: value.currentStatus } : {}),
        ...(typeof value.currentVersion === "number" ? { currentVersion: value.currentVersion } : {}),
        ...(typeof value.tableSessionId === "string" ? { tableSessionId: value.tableSessionId } : {}),
        ...(code === "RATE_LIMITED" ? { retryAfterSeconds: Math.max(1, Math.min(60, Number(value.retryAfterSeconds) || 60)) } : {}),
      });
    }
    return value;
  } catch (error) {
    if (error instanceof ApiFault) throw error;
    throw new ApiFault("INTERNAL_ERROR");
  }
}

export async function closeEmptySession(owner: OwnerContext, sessionId: string, input: CloseEmptySessionInput): Promise<SessionLifecycleResult> {
  const command = validate(closeEmptySessionInput, input);
  const data = await execute({ ...scope(owner), sessionId: validate(resourceId, sessionId), ...command });
  const parsed = resultSchema.safeParse(data.data);
  if (!parsed.success) throw new ApiFault("INTERNAL_ERROR");
  return parsed.data;
}
