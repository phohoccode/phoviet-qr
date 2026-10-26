import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ApiErrorCode } from "@contracts";
import type { OwnerContext } from "@/server/auth/verify-owner";
import type { GuestRequestContext } from "@/server/security/request-context";
import { getClientEnv } from "@/lib/env/client";
import { getServerEnv } from "@/lib/env/server";
import { publicQrCode, resourceId } from "@/lib/validations/table-sessions";
import { ApiFault, validate } from "@/server/security/api";

export const recoveryChallengeInput = z.strictObject({ qrCode: publicQrCode });
export const recoverSessionInput = z.strictObject({
  challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/), requestId: z.uuid(),
  expectedVersion: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(5).max(500), confirm: z.literal(true),
});
const known = new Set<ApiErrorCode>(["SESSION_REQUIRED", "SESSION_EXPIRED", "GUEST_GRANT_EXPIRED", "FORBIDDEN",
  "RESOURCE_NOT_FOUND", "INVALID_STATE_TRANSITION", "DUPLICATE_REQUEST_CONFLICT", "VALIDATION_ERROR", "RATE_LIMITED"]);
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
async function execute<T>(action: string, input: Record<string, unknown>): Promise<T> {
  const client = createClient(getClientEnv().NEXT_PUBLIC_SUPABASE_URL, getServerEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15000) }) },
  });
  const { data, error } = await client.rpc("i01_recovery_execute", { action, input });
  if (error || !data || typeof data !== "object") throw new ApiFault("INTERNAL_ERROR");
  if (data.error) throw new ApiFault(known.has(data.error) ? data.error : "INTERNAL_ERROR",
    data.error === "RATE_LIMITED" ? { retryAfterSeconds: Math.max(1, Math.min(60, Number(data.retryAfterSeconds) || 60)) } : undefined);
  if (!data.data || typeof data.data !== "object") throw new ApiFault("INTERNAL_ERROR");
  return data.data as T;
}
export async function createRecoveryChallenge(input: z.infer<typeof recoveryChallengeInput>, context: GuestRequestContext) {
  const command = validate(recoveryChallengeInput, input), challenge = randomBytes(32).toString("base64url");
  const result = await execute<{ expiresAt: string }>("challenge", {
    ...command, browserHash: context.browserHash, grantProof: context.grantProof, challengeHash: digest(challenge),
  });
  return { challenge, expiresAt: result.expiresAt };
}
export async function recoverSession(owner: OwnerContext, sessionId: string, input: z.infer<typeof recoverSessionInput>) {
  const { challenge, ...command } = validate(recoverSessionInput, input);
  return execute<{ sessionId: string; sessionVersion: number; revokedOldDevice: boolean; transferredAt: string }>("recover", {
    ...command, sessionId: validate(resourceId, sessionId), storeId: owner.storeId, ownerId: owner.authUserId, challengeHash: digest(challenge),
  });
}
