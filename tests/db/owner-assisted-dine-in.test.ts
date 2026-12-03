import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createOwnerDineInOrder } from "@/server/orders/owner-table-order";
import { markOwnerOrderReady, completeOwnerOrder } from "@/server/orders/owner-service";
import { openTableSession } from "@/server/table-sessions/service";
import { settleSession } from "@/server/table-sessions/billing";
import { getDailyRevenue } from "@/server/reports/daily-revenue";

const status = JSON.parse(
  execFileSync(
    process.execPath,
    ["node_modules/supabase/dist/supabase.js", "status", "-o", "json"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ),
);
if (status.API_URL !== "http://127.0.0.1:15421") {
  throw Error("Requires disposable local Supabase only");
}

function sql(input: string) {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_qr-ordering-p1c02-local",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-Atq",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
}

const storeId = randomUUID();
const otherStoreId = randomUUID();
const ownerId = randomUUID();
const outsiderId = randomUUID();
const tableId = randomUUID();
const categoryId = randomUUID();
const drinkItemId = randomUUID();
const noodleItemId = randomUUID();
const variantMediumId = randomUUID();
const optionEggId = randomUUID();

const owner = { storeId, authUserId: ownerId };
const outsider = { storeId: otherStoreId, authUserId: outsiderId };

describe("Owner Assisted Dine-In Orders (real local PostgreSQL)", () => {
  beforeAll(() => {
    for (const [k, v] of Object.entries({
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
        status.PUBLISHABLE_KEY || status.ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
      TABLE_SESSION_ENCRYPTION_KEYS: JSON.stringify({
        v1: randomBytes(32).toString("base64"),
      }),
      TABLE_PIN_HMAC_KEYS: JSON.stringify({
        v1: randomBytes(32).toString("base64"),
      }),
    })) {
      vi.stubEnv(k, String(v));
    }

    sql(`
      begin;
      insert into public.stores(id, name, status) values
        ('${storeId}', 'Owner Assist Store', 'active'),
        ('${otherStoreId}', 'Foreign Store', 'active');
      insert into auth.users(id, email) values
        ('${ownerId}', '${ownerId}@example.invalid'),
        ('${outsiderId}', '${outsiderId}@example.invalid');
      insert into public.owner_members(store_id, auth_user_id) values
        ('${storeId}', '${ownerId}'),
        ('${otherStoreId}', '${outsiderId}');
      insert into public.dining_tables(id, store_id, label, active) values
        ('${tableId}', '${storeId}', 'Bàn 05', true);
      insert into public.qr_codes(store_id, table_id, type, public_code, active) values
        ('${storeId}', '${tableId}', 'table', 'assist_${storeId.slice(0, 8)}', true);
      insert into public.menu_categories(id, store_id, name, active) values
        ('${categoryId}', '${storeId}', 'Món chính', true);
      insert into public.menu_items(id, store_id, category_id, name, price_vnd, price_mode, available) values
        ('${drinkItemId}', '${storeId}', '${categoryId}', 'Trà đá', 5000, 'single', true),
        ('${noodleItemId}', '${storeId}', '${categoryId}', 'Phở tái', 0, 'variants', true);
      insert into public.menu_item_variants(id, store_id, menu_item_id, name, price_vnd, is_active, is_default, sort_order) values
        ('${variantMediumId}', '${storeId}', '${noodleItemId}', 'Tô vừa', 55000, true, true, 1);
      insert into public.menu_item_options(id, store_id, item_id, name, price_delta_vnd) values
        ('${optionEggId}', '${storeId}', '${noodleItemId}', 'Trứng chần', 10000);
      commit;
    `);
  });

  afterAll(() => {
    vi.restoreAllMocks();
    sql(`
      begin;
      set local session_replication_role = 'replica';
      delete from public.outbox_events where aggregate_id in (select id from public.orders where store_id = '${storeId}')
        or aggregate_id in (select id from public.table_sessions where store_id = '${storeId}');
      do $$
      declare rec record;
      begin
        for rec in
          select table_name from information_schema.columns
          where table_schema = 'public' and column_name = 'store_id'
        loop
          execute format('delete from public.%I where store_id in (%L::uuid, %L::uuid)', rec.table_name, '${storeId}', '${otherStoreId}');
        end loop;
      end $$;
      delete from public.stores where id in ('${storeId}', '${otherStoreId}');
      delete from auth.users where id in ('${ownerId}', '${outsiderId}');
      commit;
    `);
    vi.unstubAllEnvs();
  });

  it("adds kitchen & served rounds to an open session, enforces checkout lock, settles & reconciles revenue", async () => {
    const opened = await openTableSession(owner, tableId, {
      requestId: randomUUID(),
    });
    const sessionId = opened.session.id;

    // 1. Kitchen mode on an unclaimed open session (walk-in / no QR scan yet)
    const kitchenKey = randomUUID();
    const kitchenRes = await createOwnerDineInOrder(owner, sessionId, {
      requestId: kitchenKey,
      fulfillmentMode: "kitchen",
      items: [
        {
          menuItemId: noodleItemId,
          variantId: variantMediumId,
          quantity: 1,
          optionIds: [optionEggId],
          note: "Ít hành",
        },
      ],
      note: "Khách lớn tuổi gọi trực tiếp",
    });

    expect(kitchenRes.order.status).toBe("preparing");
    expect(kitchenRes.order.totalVnd).toBe(65000);
    expect(kitchenRes.order.ticketNo).toBe(1);
    expect(kitchenRes.bill.totalVnd).toBe(65000);
    expect(kitchenRes.bill.outstandingOrders).toBe(1);
    expect(
      sql(`select order_source from public.orders where id='${kitchenRes.order.id}'`),
    ).toBe("owner_dine_in");

    // Idempotent replay returns exact same order without creating a second order
    const replay = await createOwnerDineInOrder(owner, sessionId, {
      requestId: kitchenKey,
      fulfillmentMode: "kitchen",
      items: [
        {
          menuItemId: noodleItemId,
          variantId: variantMediumId,
          quantity: 1,
          optionIds: [optionEggId],
          note: "Ít hành",
        },
      ],
      note: "Khách lớn tuổi gọi trực tiếp",
    });
    expect(replay.order.id).toBe(kitchenRes.order.id);
    expect(
      sql(`select count(*) from public.orders where table_session_id='${sessionId}'`),
    ).toBe("1");

    // 2. Served mode (e.g. 2x Trà đá already brought to table -> straight to bill, no KDS queue)
    const servedRes = await createOwnerDineInOrder(owner, sessionId, {
      requestId: randomUUID(),
      fulfillmentMode: "served",
      items: [
        {
          menuItemId: drinkItemId,
          quantity: 2,
          optionIds: [],
        },
      ],
    });
    expect(servedRes.order.status).toBe("completed");
    expect(servedRes.order.totalVnd).toBe(10000);
    expect(servedRes.bill.totalVnd).toBe(75000);
    expect(servedRes.bill.outstandingOrders).toBe(1);
    expect(
      sql(
        `select count(*) from public.order_item_fulfillments where order_id='${servedRes.order.id}'`,
      ),
    ).toBe("1");

    // 3. Cross-store owner cannot inject orders into this table
    await expect(
      createOwnerDineInOrder(outsider, sessionId, {
        requestId: randomUUID(),
        fulfillmentMode: "served",
        items: [{ menuItemId: drinkItemId, quantity: 1, optionIds: [] }],
      }),
    ).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });

    // 4. Complete kitchen order -> begin_checkout blocks new owner add-ons
    const ready = await markOwnerOrderReady(owner, kitchenRes.order.id, {
      requestId: randomUUID(),
      expectedVersion: kitchenRes.order.version,
    });
    await completeOwnerOrder(owner, ready.id, {
      type: "dine_in",
      requestId: randomUUID(),
      expectedVersion: ready.version,
    });

    const beginRes = await settleSession(owner, sessionId, {
      action: "begin_checkout",
      requestId: randomUUID(),
      expectedVersion: servedRes.bill.session.version,
      expectedBillVersion: servedRes.bill.billVersion,
    });

    await expect(
      createOwnerDineInOrder(owner, sessionId, {
        requestId: randomUUID(),
        fulfillmentMode: "served",
        items: [{ menuItemId: drinkItemId, quantity: 1, optionIds: [] }],
      }),
    ).rejects.toMatchObject({ code: "SESSION_CHECKOUT_PENDING" });

    // 5. Cancel checkout -> add 1 more Trà đá -> settle -> close -> verify revenue = 80,000đ
    await settleSession(owner, sessionId, {
      action: "cancel_checkout",
      requestId: randomUUID(),
      expectedVersion: beginRes.bill.session.version,
    });

    const lateAdd = await createOwnerDineInOrder(owner, sessionId, {
      requestId: randomUUID(),
      fulfillmentMode: "served",
      items: [{ menuItemId: drinkItemId, quantity: 1, optionIds: [] }],
    });
    expect(lateAdd.bill.totalVnd).toBe(80000);

    const beginFinal = await settleSession(owner, sessionId, {
      action: "begin_checkout",
      requestId: randomUUID(),
      expectedVersion: lateAdd.bill.session.version,
      expectedBillVersion: lateAdd.bill.billVersion,
    });
    const paidFinal = await settleSession(owner, sessionId, {
      action: "confirm_received",
      requestId: randomUUID(),
      expectedVersion: beginFinal.bill.session.version,
      expectedBillVersion: beginFinal.bill.billVersion,
      paymentMethod: "cash",
      receivedConfirmed: true,
    });
    await settleSession(owner, sessionId, {
      action: "close",
      requestId: randomUUID(),
      expectedVersion: paidFinal.bill.session.version,
      confirm: true,
    });

    // Closed session rejects further owner add-ons
    await expect(
      createOwnerDineInOrder(owner, sessionId, {
        requestId: randomUUID(),
        fulfillmentMode: "served",
        items: [{ menuItemId: drinkItemId, quantity: 1, optionIds: [] }],
      }),
    ).rejects.toMatchObject({ code: "SESSION_EXPIRED" });

    const today = sql(
      "select to_char(clock_timestamp() at time zone 'Asia/Ho_Chi_Minh','YYYY-MM-DD')",
    );
    const revenue = await getDailyRevenue(owner, today, "dine_in");
    expect(revenue.totals.netCollected).toBe(80000);
    expect(revenue.reconciliation.difference).toBe(0);
  });
});
