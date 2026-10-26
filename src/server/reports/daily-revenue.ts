import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { DailyRevenueReport } from "@contracts";
import { getClientEnv } from "@/lib/env/client";
import { getServerEnv } from "@/lib/env/server";
import { dailyRevenueReportSchema } from "@/lib/validations/daily-revenue";
import { ApiFault } from "@/server/security/api";
import type { OwnerContext } from "@/server/auth/verify-owner";

export async function getDailyRevenue(owner: OwnerContext, date?: string, channel?: "dine_in" | "takeaway"): Promise<DailyRevenueReport> {
  const client = createClient(getClientEnv().NEXT_PUBLIC_SUPABASE_URL, getServerEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(15000) }) },
  });
  const { data, error } = await client.rpc("r01_owner_daily_revenue", {
    input: { storeId: owner.storeId, ownerId: owner.authUserId, ...(date ? { businessDate: date } : {}), ...(channel ? { channel: channel.toUpperCase() } : {}) },
  });
  if (error || !data || typeof data !== "object") throw new ApiFault("INTERNAL_ERROR");
  if (data.error === "FORBIDDEN") throw new ApiFault("FORBIDDEN");
  if (data.error === "VALIDATION_ERROR") throw new ApiFault("VALIDATION_ERROR");
  if (data.error === "RESOURCE_NOT_FOUND") throw new ApiFault("RESOURCE_NOT_FOUND");
  const parsed = dailyRevenueReportSchema.safeParse(data.data);
  if (!parsed.success) throw new ApiFault("INTERNAL_ERROR");
  return parsed.data as DailyRevenueReport;
}

function csvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
export function dailyRevenueCsv(report: DailyRevenueReport): string {
  const rows: unknown[][] = [
    ["businessDate", report.businessDate], ["timezone", report.timezone], ["currency", report.currency],
    ["grossItemSales", report.totals.grossItemSales], ["netCollected", report.totals.netCollected],
    ["attributedCategoryNet", report.totals.attributedCategoryNet], ["unallocatedAdjustments", report.totals.unallocatedAdjustments],
    ["paidOrderCount", report.totals.paidOrderCount], ["paidSessionCount", report.totals.paidSessionCount], ["quantitySold", report.totals.quantitySold],
    [], ["categoryId", "categoryName", "quantity", "grossItemSales", "attributedNet"],
    ...report.categories.map(x => [x.categoryId, x.categoryName, x.quantity, x.grossItemSales, x.attributedNet]),
    [], ["channel", "netCollected", "paidOrderCount"],
    ...report.channels.map(x => [x.channel, x.netCollected, x.paidOrderCount]),
  ];
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
