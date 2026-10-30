import "server-only";
import { paymentDatabase } from "@/server/payments/database";
import { ApiFault } from "@/server/security/api";
import { PushFault } from "./errors";

export async function pushRpc<T>(name: "push_owner_execute" | "push_dispatch_execute", action: string, input: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await paymentDatabase().rpc(name, { action, input });
  if (error || !data || typeof data !== "object") throw new ApiFault("INTERNAL_ERROR");
  if (data.error) {
    if (["SUBSCRIPTION_INVALID", "PUSH_DISABLED", "SUBSCRIPTION_REQUIRED", "SUBSCRIPTION_CONFLICT", "DEVICE_LIMIT_REACHED", "RESUBSCRIBE_REQUIRED"].includes(data.error)) throw new PushFault(data.error);
    if (data.error === "RATE_LIMITED") throw new ApiFault("RATE_LIMITED", { retryAfterSeconds: 60 });
    throw new ApiFault(data.error === "FORBIDDEN" ? "FORBIDDEN" : data.error === "UNAUTHORIZED" ? "UNAUTHORIZED" : "INTERNAL_ERROR");
  }
  return data.data as T;
}
