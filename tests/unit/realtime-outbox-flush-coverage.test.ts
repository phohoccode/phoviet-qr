import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";

const rpcMock = vi.fn().mockResolvedValue({ data: { enabled: true, published: 1 }, error: null });

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  after: (cb: () => unknown) => {
    void cb();
  },
}));
vi.mock("@/server/supabase/service-role", () => ({
  getServiceRoleSupabaseClient: () => ({ rpc: rpcMock }),
}));

describe("Realtime outbox flush coverage & pg_cron bloat guardrails", () => {
  afterEach(() => {
    rpcMock.mockClear();
    vi.unstubAllEnvs();
  });

  const outboxMutationRoutes = [
    "src/app/api/internal/payments/reconcile/route.ts",
    "src/app/api/owner/menu/route.ts",
    "src/app/api/owner/menu/[id]/route.ts",
    "src/app/api/owner/menu/categories/route.ts",
    "src/app/api/owner/menu/categories/[id]/route.ts",
    "src/app/api/owner/orders/[id]/cancel/route.ts",
    "src/app/api/owner/orders/[id]/complete/route.ts",
    "src/app/api/owner/orders/[id]/confirm-cash-payment/route.ts",
    "src/app/api/owner/orders/[id]/ready/route.ts",
    "src/app/api/owner/orders/[id]/serve-items/route.ts",
    "src/app/api/owner/qr-codes/route.ts",
    "src/app/api/owner/qr-codes/[id]/rotate/route.ts",
    "src/app/api/owner/queue/claim-next/route.ts",
    "src/app/api/owner/settings/ordering/route.ts",
    "src/app/api/owner/table-sessions/[id]/close-empty/route.ts",
    "src/app/api/owner/table-sessions/[id]/orders/route.ts",
    "src/app/api/owner/table-sessions/[id]/pin/rotate/route.ts",
    "src/app/api/owner/table-sessions/[id]/settle/route.ts",
    "src/app/api/owner/tables/route.ts",
    "src/app/api/owner/tables/[id]/route.ts",
    "src/app/api/owner/tables/[id]/sessions/route.ts",
    "src/app/api/public/orders/route.ts",
    "src/app/api/public/orders/[id]/request-cash-payment/route.ts",
    "src/app/api/public/payments/[id]/renew/route.ts",
    "src/app/api/public/payments/[id]/sync-cancel/route.ts",
    "src/app/api/webhooks/payments/[provider]/route.ts",
  ];

  it("ensures every API route emitting outbox_events schedules an immediate realtime flush", () => {
    for (const relPath of outboxMutationRoutes) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");
      expect(content, `${relPath} must call scheduleRealtimeOutboxFlush`).toMatch(
        /scheduleRealtimeOutboxFlush\(/,
      );
    }
  });

  it("ensures async provisionPayment background hooks flush outbox via runWithRealtimeOutboxFlush", () => {
    const provisionRoutes = [
      "src/app/api/public/orders/route.ts",
      "src/app/api/public/payments/[id]/route.ts",
      "src/app/api/public/payments/[id]/renew/route.ts",
    ];
    for (const relPath of provisionRoutes) {
      const content = readFileSync(resolve(process.cwd(), relPath), "utf8");
      expect(content, `${relPath} must wrap provisionPayment in runWithRealtimeOutboxFlush`).toMatch(
        /runWithRealtimeOutboxFlush\(\(\) => provisionPayment\(/,
      );
    }
  });

  it("runWithRealtimeOutboxFlush flushes outbox after task finishes outside VITEST", async () => {
    const { runWithRealtimeOutboxFlush } = await import("@/server/realtime/outbox-publisher");
    vi.stubEnv("VITEST", "");

    const order: string[] = [];
    await runWithRealtimeOutboxFlush(async () => {
      order.push("task");
    });

    expect(order).toEqual(["task"]);
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith("realtime_publish_batch", { batch_size: 250 });
  });

  it("migration 20261212000100_fix_pg_cron_log_bloat.sql configures 1-minute sweep, hourly 24h cleanup, and never drops pg_cron", () => {
    const migration = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20261212000100_fix_pg_cron_log_bloat.sql"),
      "utf8",
    );

    expect(migration).toContain("'pv-realtime-outbox-sweep'");
    expect(migration).toContain("'* * * * *'");
    expect(migration).toContain("'pv-cron-runlog-cleanup'");
    expect(migration).toContain("'15 * * * *'");
    expect(migration).toContain("interval '24 hours'");
    expect(migration).not.toMatch(/['"]1 seconds?['"]/i);
    expect(migration).not.toMatch(/drop\s+extension/i);
  });

  it("realtime_scheduler.sql no longer schedules 1-second cron or 7-day retention", () => {
    const scheduler = readFileSync(
      resolve(process.cwd(), "supabase/operations/realtime_scheduler.sql"),
      "utf8",
    );

    expect(scheduler).toContain("'* * * * *'");
    expect(scheduler).toContain("interval '24 hours'");
    expect(scheduler).not.toMatch(/['"]1 seconds?['"]/i);
    expect(scheduler).not.toContain("interval '7 days'");
  });

  it("cleanup SQL scripts preserve safe defaults and guard DROP EXTENSION behind comments", () => {
    const stripSqlComments = (sql: string) =>
      sql.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--[^\r\n]*/g, "");

    const safeScript = readFileSync(
      resolve(process.cwd(), "supabase/operations/cron_bloat_diagnostics_and_safe_cleanup.sql"),
      "utf8",
    );
    expect(safeScript).toContain("from cron.job");
    expect(safeScript).toContain("pg_depend");
    expect(safeScript).toContain("VACUUM (VERBOSE, ANALYZE) cron.job_run_details;");
    expect(stripSqlComments(safeScript)).not.toMatch(/drop\s+extension/i);

    const reclaimScript = readFileSync(
      resolve(process.cwd(), "supabase/operations/cron_bloat_reclaim_extension_reset.sql"),
      "utf8",
    );
    expect(reclaimScript).toContain("TRUNCATE TABLE cron.job_run_details;");
    expect(reclaimScript).toContain("drop extension if exists pg_cron;");
    expect(reclaimScript).not.toMatch(/drop\s+extension\s+if\s+exists\s+pg_cron\s+cascade/i);
    // DROP EXTENSION must stay commented out by default so running the file cannot execute it accidentally.
    expect(stripSqlComments(reclaimScript)).not.toMatch(/drop\s+extension/i);
  });
});
