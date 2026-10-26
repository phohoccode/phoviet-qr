import { NextResponse } from "next/server";
import { apiFailure, apiSuccess, validate, ApiFault } from "@/server/security/api";
import { requireApiOwner } from "@/server/security/owner";
import { dailyRevenueQuery } from "@/lib/validations/daily-revenue";
import { dailyRevenueCsv, getDailyRevenue } from "@/server/reports/daily-revenue";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const owner = await requireApiOwner();
    const entries = [...new URL(request.url).searchParams];
    if (entries.length > 2 || new Set(entries.map(([key]) => key)).size !== entries.length) throw new ApiFault("VALIDATION_ERROR");
    const query = validate(dailyRevenueQuery, Object.fromEntries(entries));
    const report = await getDailyRevenue(owner, query.date, query.channel);
    if (query.format === "csv") {
      const response = new NextResponse(dailyRevenueCsv(report), { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8" } });
      response.headers.set("Content-Disposition", `attachment; filename="daily-revenue-${report.businessDate}.csv"`);
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("X-Content-Type-Options", "nosniff");
      return response;
    }
    return apiSuccess(report);
  } catch (error) {
    return apiFailure(error);
  }
}
