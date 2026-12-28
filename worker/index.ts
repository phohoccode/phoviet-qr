import type {
  ExecutionContext,
  ScheduledController,
} from "@cloudflare/workers-types";
import handler from "vinext/server/fetch-handler";
import { cleanupMenuImages } from "@/server/menu/storage";
import { reconcilePayments } from "@/server/payments/service";
import { dispatchPushBatch } from "@/server/push/dispatcher";
import { flushRealtimeOutbox } from "@/server/realtime/outbox-publisher";

async function runMinuteCron(): Promise<void> {
  try {
    const result = await reconcilePayments();
    await flushRealtimeOutbox();
    console.log(
      JSON.stringify({
        event: "cron.payments_reconcile.ok",
        retried: result.retried,
        checked: result.checked,
        failedEvents: result.failedEvents,
        failedIntents: result.failedIntents,
      }),
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "cron.payments_reconcile.failed",
        error: error instanceof Error ? error.name : "UnknownError",
      }),
    );
  }

  if (process.env.WEB_PUSH_ENABLED === "true") {
    try {
      const push = await dispatchPushBatch();
      console.log(
        JSON.stringify({
          event: "cron.push_dispatch.ok",
          claimed: push.claimed,
          providerAccepted: push.providerAccepted,
          retry: push.retry,
          terminal: push.terminal,
        }),
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "cron.push_dispatch.failed",
          error: error instanceof Error ? error.name : "UnknownError",
        }),
      );
    }
  }
}

async function runDailyCleanupCron(): Promise<void> {
  try {
    let removed = 0;
    let pending = 0;
    for (let batch = 0; batch < 3; batch++) {
      const result = await cleanupMenuImages();
      removed += result.removed;
      pending += result.pending;
      if (result.removed + result.pending < 10) break;
    }
    console.log(
      JSON.stringify({
        event: "cron.menu_images_cleanup.ok",
        removed,
        pending,
      }),
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "cron.menu_images_cleanup.failed",
        error: error instanceof Error ? error.name : "UnknownError",
      }),
    );
  }
}

const worker = {
  async fetch(
    request: Request,
    env: Cloudflare.Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return handler.fetch(request, env, ctx);
  },

  async scheduled(
    controller: ScheduledController,
    _env: Cloudflare.Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    switch (controller.cron) {
      case "* * * * *":
        ctx.waitUntil(runMinuteCron());
        break;
      case "0 3 * * *":
        ctx.waitUntil(runDailyCleanupCron());
        break;
      default:
        console.log(
          JSON.stringify({
            event: "cron.unhandled",
            cron: controller.cron,
          }),
        );
    }
  },
};

export default worker;
