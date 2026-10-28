import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getOwnerTakeawayQuickPin } from "@/lib/env/server";
const QUICK_PIN_DOMAIN = "owner-takeaway-quick-pin-v1";

/** Startup hook: malformed opt-in configuration is deliberately fail-closed. */
export function validateQuickPinConfiguration(): void {
  void getOwnerTakeawayQuickPin();
}

/**
 * Compare a server-provided candidate against the configured owner PIN without
 * exposing the configured value or putting it in a request, log, or response.
 */
export function matchesOwnerTakeawayQuickPin(candidate: string): boolean {
  const configured = getOwnerTakeawayQuickPin();
  if (configured === null) return false;
  const expected = createHmac("sha256", QUICK_PIN_DOMAIN).update(configured, "utf8").digest();
  const actual = createHmac("sha256", QUICK_PIN_DOMAIN).update(candidate, "utf8").digest();
  return timingSafeEqual(expected, actual);
}

