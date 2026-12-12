import "server-only";

import { after } from "next/server";
import { getServiceRoleSupabaseClient } from "@/server/supabase/service-role";

let inFlightFlush: Promise<void> | null = null;
let pendingTrailingFlush = false;

async function runSingleBatch(): Promise<void> {
  try {
    const client = getServiceRoleSupabaseClient(5000);
    await client.rpc("realtime_publish_batch", { batch_size: 250 });
  } catch {
    // Outbox rows remain safely persisted for the next flush or cron sweep.
  }
}

/**
 * Đẩy ngay hàng đợi outbox_events sang Supabase Realtime sau các thao tác ghi HTTP.
 * Tự động gộp xung nhịp (coalescing) trong tiến trình để khi có hàng chục đơn nổ đồng thời,
 * máy chủ chỉ chạy tối đa 1 RPC đang bay + 1 nhịp quét vét ngay sau đó.
 */
export function flushRealtimeOutbox(): Promise<void> {
  if (inFlightFlush) {
    pendingTrailingFlush = true;
    return inFlightFlush;
  }

  inFlightFlush = (async () => {
    try {
      do {
        pendingTrailingFlush = false;
        await runSingleBatch();
      } while (pendingTrailingFlush);
    } finally {
      inFlightFlush = null;
    }
  })();

  return inFlightFlush;
}

/**
 * Lên lịch đẩy Outbox sau khi HTTP response trả về.
 * An toàn cả trong môi trường Serverless (qua next/server after) lẫn khi gọi trực tiếp ngoài request scope.
 */
export function scheduleRealtimeOutboxFlush(): void {
  if (process.env.VITEST) return;
  try {
    after(() => flushRealtimeOutbox());
  } catch {
    void flushRealtimeOutbox();
  }
}

/**
 * Chạy một tác vụ nền (ví dụ provisionPayment trong next/server after) và
 * đẩy ngay các bản ghi outbox_events phát sinh sau khi tác vụ kết thúc.
 */
export async function runWithRealtimeOutboxFlush(
  task: () => Promise<unknown>,
): Promise<void> {
  try {
    await task();
  } finally {
    if (!process.env.VITEST) {
      await flushRealtimeOutbox();
    }
  }
}
