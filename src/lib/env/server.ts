import "server-only";
import { z } from "zod";
import { traceEvent } from "@/server/security/trace";

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(1),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

const quickPinSchema = z.string().length(6).regex(/^[0-9]{6}$/);
let invalidQuickPinConfigurationWarned = false;

/** Optional secret: malformed opt-in disables only this verification method. */
export function getOwnerTakeawayQuickPin(): string | null {
  const enabled = process.env.OWNER_TAKEAWAY_QUICK_PIN_ENABLED;
  if (enabled === undefined || enabled === "" || enabled === "false") return null;
  const parsed = quickPinSchema.safeParse(process.env.OWNER_TAKEAWAY_QUICK_PIN);
  if (enabled === "true" && parsed.success) return parsed.data;
  if (!invalidQuickPinConfigurationWarned) {
    invalidQuickPinConfigurationWarned = true;
    traceEvent("pickup.quick_pin_config_invalid");
  }
  return null;
}

/** Explicit opt-in for future privileged server code; never called at module load. */
export function getServerEnv(): ServerEnv {
  const result = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!result.success) {
    throw new Error("Cấu hình server thiếu hoặc không hợp lệ: SUPABASE_SERVICE_ROLE_KEY. Xem .env.example.");
  }

  return result.data;
}
