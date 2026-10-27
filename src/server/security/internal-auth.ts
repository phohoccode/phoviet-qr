import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { ApiFault } from "./api";

export type InternalBearerSecret = "CRON_SECRET" | "PAYMENT_RECONCILE_SECRET";

/** Validate a configured internal Bearer secret without exposing its value. */
export function verifyInternalBearerSecret(
  request: Request,
  variable: InternalBearerSecret,
): void {
  const secret = process.env[variable];
  const supplied = request.headers.get("authorization") ?? "";
  if (
    !secret ||
    secret.length < 32 ||
    !timingSafeEqual(
      createHash("sha256").update(supplied).digest(),
      createHash("sha256").update(`Bearer ${secret}`).digest(),
    )
  ) {
    throw new ApiFault("UNAUTHORIZED");
  }
}
