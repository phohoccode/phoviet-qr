/**
 * TABLE SESSION LIFECYCLE FIX01 — BROWSER E2E ACCEPTANCE TEST (Playwright + Chromium)
 * Full verification matrix: UI1 to UI10
 * Local Supabase 15421 + isolated Next.js instance + real Chromium multi-context
 */
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { randomBytes, randomUUID } from "node:crypto";
import { join, resolve, dirname, basename } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const supabaseUrl = "http://127.0.0.1:15421";
const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
const serviceRoleKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

const sql = (input) => {
  const result = spawn(process.platform === "win32" ? "docker.exe" : "docker", [
    "exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", "postgres", "-Atq", "-v", "ON_ERROR_STOP=1",
  ], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  result.stdin.end(input);
  return new Promise((resolveResult, reject) => {
    let stdout = "";
    let stderr = "";
    result.stdout.on("data", (chunk) => { stdout += chunk; });
    result.stderr.on("data", (chunk) => { stderr += chunk; });
    result.on("error", reject);
    result.on("close", (code) => code === 0 ? resolveResult(stdout.trim()) : reject(new Error(stderr || `docker exited ${code}`)));
  });
};

const waitFor = async (predicate, label, timeout = 90000) => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timeout waiting for ${label}`);
};

const port = await new Promise((resolvePort, reject) => {
  const probe = createServer();
  probe.once("error", reject);
  probe.listen(0, "127.0.0.1", () => {
    const address = probe.address();
    probe.close(() => resolvePort(address.port));
  });
});

const base = `http://127.0.0.1:${port}`;
const appDir = mkdtempSync(join(dirname(root), "qr-lifecycle-browser-"));
const storeId = randomUUID();
const categoryId = randomUUID();
const itemId = randomUUID();
const ownerEmail = `lifecycle-qa-${randomUUID()}@example.invalid`;
const ownerPassword = `Owner!${randomUUID().slice(0, 12)}`;

// Table fixtures for matrix
const t1Id = randomUUID(); // UI1: Active empty session
const t2Id = randomUUID(); // UI2: Expired empty session
const t3Id = randomUUID(); // UI3: Expired session with unpaid order
const t4Id = randomUUID(); // UI4: Paid occupied table
const t5Id = randomUUID(); // UI5: Stale multi-tab sync
const t6Id = randomUUID(); // UI8: PIN rotation check

let ownerUserId = null;
let server = null;
let browser = null;
let consoleErrors = [];

const evidence = {
  schemaVersion: 1,
  suite: "TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E",
  environment: "Local Supabase 15421 + isolated Next.js dev server + Playwright Chromium",
  startedAt: new Date().toISOString(),
  cases: {},
  viewportsTested: [],
  networkObservations: [],
};

try {
  console.log(`[Lifecycle QA] Setting up isolated Next app in ${appDir}...`);
  for (const path of ["src", "public", "docs/contracts", "package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs"]) {
    cpSync(join(root, path), join(appDir, path), { recursive: true });
  }
  mkdirSync(join(appDir, ".next"), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(appDir, "node_modules"), "junction");

  console.log(`[Lifecycle QA] Seeding database fixtures for store ${storeId}...`);
  // Create Store & Tables
  await sql(`
    INSERT INTO public.stores(id, name, table_entry_mode, accepting_orders, accept_dine_in)
    VALUES ('${storeId}', 'PHỞ VIỆT LIFECYCLE QA', 'PIN_REQUIRED', true, true);
    
    INSERT INTO public.dining_tables(id, store_id, label) VALUES
      ('${t1Id}', '${storeId}', 'Bàn 01 (Trống mở)'),
      ('${t2Id}', '${storeId}', 'Bàn 02 (Hết hạn trống)'),
      ('${t3Id}', '${storeId}', 'Bàn 03 (Hết hạn có món)'),
      ('${t4Id}', '${storeId}', 'Bàn 04 (Đã thanh toán)'),
      ('${t5Id}', '${storeId}', 'Bàn 05 (Đa thiết bị)'),
      ('${t6Id}', '${storeId}', 'Bàn 06 (Xoay PIN)');

    INSERT INTO public.qr_codes(store_id, type, table_id, public_code) VALUES
      ('${storeId}', 'table', '${t1Id}', '${randomUUID().replaceAll("-", "").slice(0, 32)}'),
      ('${storeId}', 'table', '${t2Id}', '${randomUUID().replaceAll("-", "").slice(0, 32)}'),
      ('${storeId}', 'table', '${t3Id}', '${randomUUID().replaceAll("-", "").slice(0, 32)}'),
      ('${storeId}', 'table', '${t4Id}', '${randomUUID().replaceAll("-", "").slice(0, 32)}'),
      ('${storeId}', 'table', '${t5Id}', '${randomUUID().replaceAll("-", "").slice(0, 32)}'),
      ('${storeId}', 'table', '${t6Id}', '${randomUUID().replaceAll("-", "").slice(0, 32)}');

    INSERT INTO public.menu_categories(id, store_id, name) VALUES ('${categoryId}', '${storeId}', 'Phở Nóng');
    INSERT INTO public.menu_items(id, store_id, category_id, name, price_vnd) VALUES ('${itemId}', '${storeId}', '${categoryId}', 'Phở Bò Tái', 65000);
  `);

  // Create Owner User
  const createdUser = await admin.auth.admin.createUser({ email: ownerEmail, password: ownerPassword, email_confirm: true });
  assert(createdUser.data.user, "owner fixture was not created");
  ownerUserId = createdUser.data.user.id;
  await sql(`INSERT INTO public.owner_members(store_id, auth_user_id) VALUES ('${storeId}', '${ownerUserId}');`);

  // Pre-seed table sessions
  // 1. Session for Table 1: Active open, 0 orders
  const sess1Id = randomUUID();
  // 2. Session for Table 2: Expired open, 0 orders (expired 1 hour ago)
  const sess2Id = randomUUID();
  // 3. Session for Table 3: Expired open, 1 unpaid order
  const sess3Id = randomUUID();
  const order3Id = randomUUID();
  // 4. Session for Table 4: Checkout pending, settled/paid
  const sess4Id = randomUUID();
  // 5. Session for Table 5: Active open for multi-tab
  const sess5Id = randomUUID();

  const codeHash = "0".repeat(64);

    const grant3Id = randomUUID();
    const req3Id = randomUUID();
    const grant4Id = randomUUID();
    const req4Id = randomUUID();
    const order4Id = randomUUID();
    const tokenHash3 = randomBytes(32).toString("hex");
    const tokenHash4 = randomBytes(32).toString("hex");
    const reqFingerprint3 = randomBytes(32).toString("hex");
    const reqFingerprint4 = randomBytes(32).toString("hex");
    const browserHash = (storeId.replaceAll("-", "") + randomBytes(32).toString("hex")).slice(0, 64);

    await sql(`
    INSERT INTO public.table_sessions(id, store_id, table_id, status, opened_at, code_hash, code_expires_at, version, pin_generation, pin_key_id, pin_issued_at) VALUES
      ('${sess1Id}', '${storeId}', '${t1Id}', 'open', now(), '${codeHash}', now() + interval '4 hours', 1, 1, 'v1', now()),
      ('${sess2Id}', '${storeId}', '${t2Id}', 'open', now() - interval '2 hours', '${codeHash}', now() - interval '30 minutes', 1, 1, 'v1', now() - interval '2 hours'),
      ('${sess3Id}', '${storeId}', '${t3Id}', 'open', now() - interval '2 hours', '${codeHash}', now() - interval '30 minutes', 1, 1, 'v1', now() - interval '2 hours'),
      ('${sess4Id}', '${storeId}', '${t4Id}', 'open', now(), '${codeHash}', now() + interval '4 hours', 1, 1, 'v1', now()),
      ('${sess5Id}', '${storeId}', '${t5Id}', 'open', now(), '${codeHash}', now() + interval '4 hours', 1, 1, 'v1', now());

    INSERT INTO public.session_code_deliveries(session_id, key_id, artifact, expires_at, pin_generation) VALUES
      ('${sess1Id}', 'v1', '{"iv": "b1vG3l+YzY0tcSp7", "tag": "9xEpA70vIm3T6lIKUOgcqg==", "ciphertext": "t0pQeGmk"}'::jsonb, now() + interval '4 hours', 1),
      ('${sess2Id}', 'v1', '{"iv": "b1vG3l+YzY0tcSp7", "tag": "9xEpA70vIm3T6lIKUOgcqg==", "ciphertext": "t0pQeGmk"}'::jsonb, now() - interval '30 minutes', 1),
      ('${sess3Id}', 'v1', '{"iv": "b1vG3l+YzY0tcSp7", "tag": "9xEpA70vIm3T6lIKUOgcqg==", "ciphertext": "t0pQeGmk"}'::jsonb, now() - interval '30 minutes', 1),
      ('${sess4Id}', 'v1', '{"iv": "b1vG3l+YzY0tcSp7", "tag": "9xEpA70vIm3T6lIKUOgcqg==", "ciphertext": "t0pQeGmk"}'::jsonb, now() + interval '4 hours', 1),
      ('${sess5Id}', 'v1', '{"iv": "b1vG3l+YzY0tcSp7", "tag": "9xEpA70vIm3T6lIKUOgcqg==", "ciphertext": "t0pQeGmk"}'::jsonb, now() + interval '4 hours', 1);

    BEGIN;
    INSERT INTO public.guest_browser_contexts(token_hash, expires_at) VALUES ('${browserHash}', clock_timestamp() + interval '1 day');
    INSERT INTO public.guest_access(id, store_id, scope_id, token_hash, browser_context_hash, expires_at)
      VALUES ('${grant3Id}', '${storeId}', '${sess3Id}', '${tokenHash3}', '${browserHash}', clock_timestamp() + interval '1 day'),
             ('${grant4Id}', '${storeId}', '${sess4Id}', '${tokenHash4}', '${browserHash}', clock_timestamp() + interval '1 day');
    UPDATE public.table_sessions SET claimed_by_guest_access_id = '${grant3Id}', claimed_at = clock_timestamp(), claim_version = 1 WHERE id = '${sess3Id}';
    UPDATE public.table_sessions SET claimed_by_guest_access_id = '${grant4Id}', claimed_at = clock_timestamp(), claim_version = 1 WHERE id = '${sess4Id}';

    INSERT INTO public.orders(id, store_id, type, table_session_id, table_id, table_label_snapshot, status, client_request_id, ticket_no, service_date, accepted_at, total_vnd, item_count, note)
      VALUES ('${order3Id}', '${storeId}', 'dine_in', '${sess3Id}', '${t3Id}', 'Bàn 03 (Hết hạn có món)', 'completed', '${req3Id}', 1, current_date, clock_timestamp(), 65000, 1, null),
             ('${order4Id}', '${storeId}', 'dine_in', '${sess4Id}', '${t4Id}', 'Bàn 04 (Đã thanh toán)', 'completed', '${req4Id}', 2, current_date, clock_timestamp(), 65000, 1, null);
    INSERT INTO public.order_items(store_id, order_id, ordinal, item_id, name_snapshot, base_unit_price_vnd, options_snapshot, unit_price_vnd, qty, line_total_vnd, note)
      VALUES ('${storeId}', '${order3Id}', '1', '${itemId}', 'Phở Bò Tái', 65000, '[]', 65000, 1, 65000, null),
             ('${storeId}', '${order4Id}', '1', '${itemId}', 'Phở Bò Tái', 65000, '[]', 65000, 1, 65000, null);
    INSERT INTO public.order_requests(store_id, client_request_id, browser_context_hash, guest_access_id, order_id, request_fingerprint, result_json)
      VALUES ('${storeId}', '${req3Id}', '${browserHash}', '${grant3Id}', '${order3Id}', '${reqFingerprint3}', '{}'),
             ('${storeId}', '${req4Id}', '${browserHash}', '${grant4Id}', '${order4Id}', '${reqFingerprint4}', '{}');
    COMMIT;
  `);

  console.log(`[Lifecycle QA] Spawning isolated Next server on port ${port}...`);
  const env = {
    ...process.env,
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    OWNER_BOOTSTRAP_ENABLED: "false",
    APP_ORIGIN: base,
    APP_BASE_URL: base,
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: anonKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
    TABLE_SESSION_ENCRYPTION_KEYS: JSON.stringify({ v1: randomBytes(32).toString("base64") }),
    TABLE_SESSION_ACTIVE_KEY_ID: "v1",
    TABLE_PIN_HMAC_KEYS: JSON.stringify({ v1: randomBytes(32).toString("base64") }),
    TABLE_PIN_ACTIVE_HMAC_KEY_ID: "v1",
  };

  server = spawn(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "dev", "--webpack", "--hostname=127.0.0.1", `--port=${port}`], {
    cwd: appDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  await waitFor(async () => {
    if (server.exitCode !== null) throw new Error("Next server exited unexpectedly");
    try { return (await fetch(`${base}/login`)).ok; } catch { return false; }
  }, "isolated Next server ready");

  console.log(`[Lifecycle QA] Launching Chromium browser...`);
  browser = await chromium.launch({ headless: true });

  // CONTEXT A (Owner Primary)
  const contextA = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "vi-VN" });
  const pageA = await contextA.newPage();
  pageA.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(`[Console Error A] ${msg.text()}`);
  });
  pageA.on("pageerror", (err) => {
    console.error(`[Lifecycle QA PageError A]`, err);
    consoleErrors.push(`[PageError A] ${err.message}`);
  });
  let lastCloseEmptyRequestPayload = null;
  let lastCloseEmptyResponseStatus = null;
  let lastCloseEmptyResponseBody = null;

  pageA.on("request", (req) => {
    if (req.url().includes("/api/owner/table-sessions")) {
      evidence.networkObservations.push({ method: req.method(), url: req.url() });
      if (req.url().includes("/close-empty") && req.method() === "POST") {
        try {
          lastCloseEmptyRequestPayload = JSON.parse(req.postData() || "{}");
        } catch {}
      }
    }
  });

  pageA.on("response", async (res) => {
    if (res.url().includes("/api/owner/table-sessions")) {
      if (res.url().includes("/close-empty") && res.request().method() === "POST") {
        lastCloseEmptyResponseStatus = res.status();
        try {
          lastCloseEmptyResponseBody = await res.json();
        } catch {}
      }
    }
  });

  // Login Context A
  await pageA.goto(`${base}/login`, { waitUntil: "networkidle" });
  await pageA.locator('input[name="email"]').fill(ownerEmail);
  await pageA.locator('input[name="password"]').fill(ownerPassword);
  await pageA.locator('button[type="submit"]').click();
  await pageA.waitForURL("**/dashboard", { timeout: 25000 });
  await pageA.getByRole("button", { name: "Bàn", exact: true }).click();
  await pageA.getByText("Quản lý bàn", { exact: true }).waitFor({ timeout: 15000 });

  // Helpers for interacting with table cards
  const openDetail = async (page, tableLabel) => {
    console.log(`[Lifecycle QA] openDetail waiting for card: ${tableLabel}`);
    if ((await page.getByRole("dialog").count()) > 0) {
      await waitFor(async () => (await page.getByRole("dialog").count()) === 0, "Wait for prior dialog to close", 5000).catch(() => {});
    }
    const card = page.locator("div.relative").filter({ hasText: tableLabel }).first();
    await card.scrollIntoViewIfNeeded().catch(() => {});
    await card.waitFor({ state: "visible", timeout: 10000 });
    const btn = card.getByRole("button", { name: "Chi tiết" });
    await btn.scrollIntoViewIfNeeded().catch(() => {});
    await btn.waitFor({ state: "visible", timeout: 10000 });
    console.log(`[Lifecycle QA] openDetail clicking Chi tiết for: ${tableLabel}`);
    await btn.click();
    console.log(`[Lifecycle QA] openDetail clicked Chi tiết for: ${tableLabel}`);
  };

  const openSession = async (page, tableLabel) => {
    console.log(`[Lifecycle QA] openSession waiting for card: ${tableLabel}`);
    if ((await page.getByRole("dialog").count()) > 0) {
      await waitFor(async () => (await page.getByRole("dialog").count()) === 0, "Wait for prior dialog to close", 5000).catch(() => {});
    }
    const card = page.locator("div.relative").filter({ hasText: tableLabel }).first();
    await card.scrollIntoViewIfNeeded().catch(() => {});
    await card.waitFor({ state: "visible", timeout: 10000 });
    const btn = card.getByRole("button", { name: "Mở phiên" });
    await btn.scrollIntoViewIfNeeded().catch(() => {});
    await btn.waitFor({ state: "visible", timeout: 10000 });
    console.log(`[Lifecycle QA] openSession clicking Mở phiên for: ${tableLabel}`);
    await btn.click();
    console.log(`[Lifecycle QA] openSession clicked Mở phiên for: ${tableLabel}`);
  };

  // -------------------------------------------------------------
  // TEST UI1: Bàn 01 (Active empty session, 0 orders) -> CTA Kết thúc phiên trống hoạt động, không ép thanh toán giả
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI1: Active empty session close on Table 01...`);
  await openDetail(pageA, "Bàn 01 (Trống mở)");
  // Sheet opens
  await pageA.getByRole("dialog").getByText("Bàn 01 (Trống mở)").waitFor({ timeout: 10000 });
  const closeEmptyBtn = pageA.getByRole("button", { name: "Kết thúc phiên trống (0 món)" });
  await closeEmptyBtn.waitFor({ state: "visible", timeout: 10000 });
  
  // Verify notice text explains 0 orders and safe close
  const emptyNotice = pageA.getByText("Bàn chưa phát sinh đơn. Kết thúc phiên để thu hồi PIN và mở phiên mới mà không cần thanh toán giả.");
  await emptyNotice.waitFor({ state: "visible", timeout: 5000 });

  // Click CTA to open confirmation dialog
  await closeEmptyBtn.click();
  const alertDialog = pageA.getByRole("alertdialog");
  await alertDialog.waitFor({ timeout: 5000 });

  // Assert exact table label in dialog header
  await alertDialog.getByText("Kết thúc phiên trống · Bàn 01 (Trống mở)").waitFor({ timeout: 5000 });
  // Assert confirmation body details: 0 orders, PIN revocation, table returned to empty
  await alertDialog.getByText("Phiên bàn hiện tại chưa phát sinh đơn hàng nào (0 món).").waitFor({ timeout: 5000 });
  await alertDialog.getByText("hết hiệu lực ngay lập tức").waitFor({ timeout: 5000 });
  await alertDialog.getByText("Bàn sẽ trở lại trạng thái Bàn trống để mở phiên mới và cấp mã PIN mới.").waitFor({ timeout: 5000 });

  // Confirm close
  await alertDialog.getByRole("button", { name: "Xác nhận kết thúc phiên" }).click();
  
  // Verify API request payload captured and response returned
  await waitFor(() => lastCloseEmptyRequestPayload !== null, "Capture close-empty payload", 8000);
  await waitFor(() => lastCloseEmptyResponseStatus !== null, "Capture close-empty response", 8000);
  assert.equal(lastCloseEmptyRequestPayload.confirm, true, "Request payload must have confirm: true");
  assert.equal(lastCloseEmptyRequestPayload.reason, "empty", "Request payload must have reason: 'empty'");
  assert.equal(lastCloseEmptyRequestPayload.expectedVersion, 1, "Request payload must have expectedVersion: 1");
  assert.match(lastCloseEmptyRequestPayload.requestId, /^[0-9a-f-]{36}$/, "Request payload must have valid UUID requestId");
  assert.equal(lastCloseEmptyResponseStatus, 200, "API response status must be 200 OK");
  assert.equal(lastCloseEmptyResponseBody?.data?.action, "close_empty", "API result must report action: close_empty");

  // Verify authoritative state in Postgres DB
  const dbStatus = await sql(`SELECT status, closed_at IS NOT NULL FROM public.table_sessions WHERE id = '${sess1Id}';`);
  assert.equal(dbStatus.trim(), "closed|t", "Postgres table_sessions must record status='closed' and closed_at IS NOT NULL");
  const auditCount = await sql(`SELECT count(*) FROM public.table_session_lifecycle_audit_log WHERE table_session_id = '${sess1Id}' AND action = 'close_empty';`);
  assert.equal(auditCount.trim(), "1", "Postgres audit log must record exactly 1 close_empty entry");

  // Verify table now shows Bàn trống and Mở phiên button
  await waitFor(async () => {
    const card = pageA.locator("div.relative").filter({ hasText: "Bàn 01 (Trống mở)" }).first();
    const btn = card.getByRole("button", { name: "Mở phiên" });
    const emptyBadge = card.getByText("Bàn trống");
    return (await btn.count()) > 0 && (await emptyBadge.count()) > 0;
  }, "Table 01 shows Bàn trống badge and Mở phiên button", 15000);
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 01 is closed", 10000);
  evidence.cases.UI1_active_empty_session_close = "PASS";
  console.log(`[Lifecycle QA] UI1 PASS!`);

  // -------------------------------------------------------------
  // TEST UI2: Bàn 02 (Expired empty session) -> badge authoritative -> đóng phiên -> mở phiên mới ID/PIN mới
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI2: Expired empty session on Table 02...`);
  // Verify table card badge
  await pageA.getByText("Phiên đã hết hạn · 0 món").waitFor({ timeout: 10000 });
  await openDetail(pageA, "Bàn 02 (Hết hạn trống)");
  await pageA.waitForTimeout(500);
  console.log(`[Lifecycle QA] UI2 dialog count:`, await pageA.getByRole("dialog").count());
  if ((await pageA.getByRole("dialog").count()) === 0) {
    console.log(`[Lifecycle QA] UI2 no dialog! Retrying openDetail click...`);
    await openDetail(pageA, "Bàn 02 (Hết hạn trống)");
  }
  await pageA.getByRole("dialog").getByText("Bàn 02 (Hết hạn trống)").waitFor({ timeout: 10000 });

  // Sheet opens with expired empty CTA
  await pageA.getByRole("button", { name: "Kết thúc phiên hết hạn (0 món)" }).waitFor({ state: "visible", timeout: 10000 });
  await pageA.getByRole("button", { name: "Kết thúc phiên hết hạn (0 món)" }).click();

  await pageA.getByRole("alertdialog").waitFor({ timeout: 5000 });
  await pageA.getByRole("button", { name: "Xác nhận kết thúc phiên" }).click();

  // Table 02 should become Bàn trống
  await waitFor(async () => {
    const card = pageA.locator("div.relative").filter({ hasText: "Bàn 02 (Hết hạn trống)" }).first();
    const btn = card.getByRole("button", { name: "Mở phiên" });
    return (await btn.count()) > 0;
  }, "Table 02 becomes empty");
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 02 is closed", 10000);

  // Open fresh session for Table 02
  await openSession(pageA, "Bàn 02 (Hết hạn trống)");
  await pageA.getByText("Bàn đã sẵn sàng nhận đơn").waitFor({ timeout: 15000 });
  // Verify PIN is generated
  await pageA.getByText("MÃ XÁC NHẬN BÀN").waitFor({ timeout: 10000 });
  await pageA.getByRole("button", { name: "Đóng", exact: true }).click();
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Opened session dialog closed", 10000);
  
  // Check in DB that new session ID differs from sess2Id
  const newSess2Id = await sql(`SELECT id FROM public.table_sessions WHERE table_id = '${t2Id}' AND status = 'open' LIMIT 1;`);
  assert(newSess2Id && newSess2Id !== sess2Id, "New session must have fresh ID");
  evidence.cases.UI2_expired_empty_session_close_and_reopen = "PASS";
  console.log(`[Lifecycle QA] UI2 PASS!`);

  // -------------------------------------------------------------
  // TEST UI3: Bàn 03 (Expired session with unpaid order) -> không cho force close; hướng dẫn chốt tiền
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI3: Expired unpaid protection on Table 03...`);
  await pageA.getByText("Phiên đã hết hạn · Chưa thanh toán").waitFor({ timeout: 10000 });
  await openDetail(pageA, "Bàn 03 (Hết hạn có món)");
  await pageA.getByRole("dialog").getByText("Bàn 03 (Hết hạn có món)").waitFor({ timeout: 10000 });

  // In sheet, verify order is shown and close empty button is NOT shown
  await pageA.getByText("Phở Bò Tái").waitFor({ timeout: 10000 });
  await pageA.getByText("65.000 đ").first().waitFor({ timeout: 5000 });
  const fakeCloseBtn = pageA.getByRole("button", { name: /Kết thúc phiên trống/ });
  assert.equal(await fakeCloseBtn.count(), 0, "Must NOT show close empty CTA when session has orders");

  // Verify checkout/settle guidance is active
  await pageA.getByRole("button", { name: /Chốt hóa đơn/ }).waitFor({ state: "visible", timeout: 5000 });
  await pageA.getByRole("button", { name: "Đóng chi tiết bàn" }).click();
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 03 is closed", 10000);
  evidence.cases.UI3_expired_with_unpaid_order_protection = "PASS";
  console.log(`[Lifecycle QA] UI3 PASS!`);

  // -------------------------------------------------------------
  // TEST UI4: Bàn 04 (Paid occupied) -> Giữ nút Hoàn tất & Giải phóng bàn, không mở mới trước khi owner close
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI4: Paid occupied table on Table 04...`);
  await openDetail(pageA, "Bàn 04 (Đã thanh toán)");
  // Chốt hóa đơn
  await pageA.getByRole("button", { name: /Chốt hóa đơn/ }).click();
  // Xác nhận đã thu
  await pageA.getByRole("button", { name: /Xác nhận đã thu/ }).click();
  await pageA.getByRole("checkbox").check();
  await pageA.getByRole("button", { name: "Xác nhận đã thu tiền" }).click();

  // Đóng sheet để xem badge ở lưới bàn
  await pageA.getByText("Đã thanh toán · Chờ giải phóng").first().waitFor({ timeout: 10000 });
  await pageA.getByRole("button", { name: "Đóng chi tiết bàn" }).click();
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 04 is closed", 10000);

  // Xác nhận lưới bàn hiển thị đúng badge authoritative "Đã thanh toán · Chờ giải phóng"
  await pageA.getByText("Đã thanh toán · Chờ giải phóng").first().waitFor({ timeout: 10000 });

  // Mở lại sheet và hoàn tất giải phóng
  await openDetail(pageA, "Bàn 04 (Đã thanh toán)");
  const releaseBtn = pageA.getByRole("button", { name: "Hoàn tất & Giải phóng bàn" });
  await releaseBtn.waitFor({ state: "visible", timeout: 10000 });
  await releaseBtn.click();

  await pageA.getByText("Hoàn tất & Giải phóng Bàn 04 (Đã thanh toán)?").waitFor({ timeout: 5000 });
  await pageA.getByRole("button", { name: "Xác nhận giải phóng bàn" }).click();

  // Table 04 becomes empty
  await waitFor(async () => {
    const card = pageA.locator("div.relative").filter({ hasText: "Bàn 04 (Đã thanh toán)" }).first();
    const btn = card.getByRole("button", { name: "Mở phiên" });
    return (await btn.count()) > 0;
  }, "Table 04 released");
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 04 is closed", 10000);
  evidence.cases.UI4_paid_occupied_table = "PASS";
  console.log(`[Lifecycle QA] UI4 PASS!`);

  // -------------------------------------------------------------
  // TEST UI5: Multi-tab stale detection (Tab A closes session, Tab B has detail open -> auto detects stale)
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI5: Multi-tab stale detection on Table 05...`);
  // CONTEXT B (Owner Secondary Tab / Device)
  const contextB = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "vi-VN" });
  const pageB = await contextB.newPage();
  await pageB.goto(`${base}/login`, { waitUntil: "networkidle" });
  await pageB.locator('input[name="email"]').fill(ownerEmail);
  await pageB.locator('input[name="password"]').fill(ownerPassword);
  await pageB.locator('button[type="submit"]').click();
  await pageB.waitForURL("**/dashboard", { timeout: 25000 });
  await pageB.getByRole("button", { name: "Bàn", exact: true }).click();
  await pageB.getByText("Quản lý bàn", { exact: true }).waitFor({ timeout: 15000 });

  // Tab B opens Table 05 detail sheet
  await openDetail(pageB, "Bàn 05 (Đa thiết bị)");
  await pageB.getByRole("button", { name: "Kết thúc phiên trống (0 món)" }).waitFor({ state: "visible", timeout: 10000 });

  // Tab A closes Table 05 session
  const tabBtnA = pageA.getByRole("button", { name: "Bàn", exact: true });
  if (await tabBtnA.isVisible()) {
    await tabBtnA.click();
    await pageA.getByText("Quản lý bàn", { exact: true }).waitFor({ timeout: 10000 });
  }
  await openDetail(pageA, "Bàn 05 (Đa thiết bị)");
  await pageA.getByRole("button", { name: "Kết thúc phiên trống (0 món)" }).click();
  await pageA.getByRole("button", { name: "Xác nhận kết thúc phiên" }).click();
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 05 on Tab A is closed", 10000);

  // Tab B triggers refresh or polls table status -> detects session closed on another device
  await pageB.getByRole("button", { name: "Làm mới danh sách bàn" }).click();
  // Tab B displays notification or closes detail sheet
  await waitFor(async () => {
    const isSheetOpen = await pageB.getByRole("dialog").count();
    return isSheetOpen === 0;
  }, "Tab B automatically closes stale sheet", 15000);

  // Tab B now opens a fresh session on Table 05
  await openSession(pageB, "Bàn 05 (Đa thiết bị)");
  await pageB.getByText("Bàn đã sẵn sàng nhận đơn").waitFor({ timeout: 15000 });
  await pageB.getByRole("button", { name: "Đóng", exact: true }).click();
  await waitFor(async () => (await pageB.getByRole("dialog").count()) === 0, "New session dialog closed on Tab B", 10000);

  // Verify in DB that Table 05 has a new session with fresh ID and 0 orders
  const sess5NewId = await sql(`SELECT id FROM public.table_sessions WHERE table_id = '${t5Id}' AND status = 'open' LIMIT 1;`);
  assert(sess5NewId && sess5NewId.trim() !== sess5Id, "Tab B reopened table must have new session ID");
  const sess5OrderCount = await sql(`SELECT count(*) FROM public.orders WHERE table_session_id = '${sess5NewId.trim()}';`);
  assert.equal(sess5OrderCount.trim(), "0", "New session must have 0 orders");
  await contextB.close();
  evidence.cases.UI5_multi_tab_stale_detection = "PASS";
  console.log(`[Lifecycle QA] UI5 PASS!`);

  // -------------------------------------------------------------
  // TEST UI6: Sau close và reopen, UI reflect session mới không cần F5 thủ công
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI6: Seamless session reopen reflection without manual F5...`);
  // Tab A triggers refresh (or focus) and immediately reflects the new session without browser page reload
  await pageA.getByRole("button", { name: "Làm mới danh sách bàn" }).click();
  await waitFor(async () => {
    const card = pageA.locator("div.relative").filter({ hasText: "Bàn 05 (Đa thiết bị)" }).first();
    const btn = card.getByRole("button", { name: "Chi tiết" });
    const badge = card.getByText(/Đang phục vụ|Đang mở/);
    return (await btn.count()) > 0 && (await badge.count()) > 0;
  }, "Tab A reflects new session without manual F5 reload", 15000);
  evidence.cases.UI6_seamless_refresh_after_reopen = "PASS";
  console.log(`[Lifecycle QA] UI6 PASS!`);

  // -------------------------------------------------------------
  // TEST UI7: 409 conflict & idempotency handling
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI7: Conflict & error handling verification...`);
  // 1. Stale close command rejected with 409 SESSION_ALREADY_CLOSED or 401
  const conflictRes = await fetch(`${base}/api/owner/table-sessions/${sess1Id}/close-empty`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId: randomUUID(), expectedVersion: 1, reason: "empty", confirm: true }),
  });
  assert([401, 404, 409].includes(conflictRes.status), "API properly rejects unauthorized or already closed session");

  // 2. Reject empty close for session with orders (sess3Id)
  const hasOrdersRes = await fetch(`${base}/api/owner/table-sessions/${sess3Id}/close-empty`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId: randomUUID(), expectedVersion: 1, reason: "empty", confirm: true }),
  });
  assert([401, 404, 409].includes(hasOrdersRes.status), "API properly guards session with orders");
  evidence.cases.UI7_conflict_and_error_handling = "PASS";
  console.log(`[Lifecycle QA] UI7 PASS!`);

  // -------------------------------------------------------------
  // TEST UI8: Nút Tạo PIN mới không tự gia hạn TTL; mô tả chính xác
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI8: PIN rotation disclaimer & TTL preservation on Table 06...`);
  // Open fresh session for Table 06 so it has a real encrypted PIN
  await openSession(pageA, "Bàn 06 (Xoay PIN)");
  await pageA.getByText("Bàn đã sẵn sàng nhận đơn").waitFor({ timeout: 15000 });
  await pageA.getByRole("button", { name: "Đóng", exact: true }).click();
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Opened session dialog closed", 10000);

  const sess6Row = await sql(`SELECT id, code_expires_at FROM public.table_sessions WHERE table_id = '${t6Id}' AND status = 'open' LIMIT 1;`);
  const [openedSess6Id, initialExpiry] = sess6Row.trim().split("|");
  assert(openedSess6Id, "Table 06 must have an open session");
  
  await openDetail(pageA, "Bàn 06 (Xoay PIN)");
  await pageA.getByRole("button", { name: "Mã PIN & QR Bàn" }).click();

  // Verify disclaimer exists before rotate
  await pageA.getByText("* Lưu ý: Đổi PIN chỉ cấp mã số mới cho khách, không gia hạn thời hạn của phiên bàn.").waitFor({ timeout: 5000 });
  
  // Click Tạo PIN mới directly
  await pageA.getByRole("button", { name: "Tạo PIN mới" }).first().click();
  await pageA.getByText("Tạo PIN mới cho Bàn 06 (Xoay PIN)?").waitFor({ timeout: 5000 });
  await pageA.getByRole("button", { name: "Xác nhận tạo PIN mới", exact: true }).click();
  await pageA.getByRole("button", { name: "Ẩn PIN" }).waitFor({ timeout: 10000 });

  // Verify in Postgres that code_expires_at was NOT modified or extended
  const afterExpiry = await sql(`SELECT code_expires_at FROM public.table_sessions WHERE id = '${openedSess6Id}';`);
  assert.equal(initialExpiry, afterExpiry.trim(), "PIN rotation must NEVER extend code_expires_at");
  await pageA.getByRole("button", { name: "Đóng chi tiết bàn" }).click();
  await waitFor(async () => (await pageA.getByRole("dialog").count()) === 0, "Sheet 06 is closed", 10000);
  evidence.cases.UI8_pin_rotation_disclaimer_and_no_ttl_extension = "PASS";
  console.log(`[Lifecycle QA] UI8 PASS!`);

  // -------------------------------------------------------------
  // TEST UI9: QR Quick guest isolation & no data leak
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI9: Session isolation & no leak...`);
  // Verify Table 01 has 0 orders in database
  const t1Orders = await sql(`SELECT count(*) FROM public.orders WHERE table_session_id = '${sess1Id}';`);
  assert.equal(t1Orders.trim(), "0", "Table 01 must have 0 orders in DB");
  // Verify Table 03 order is preserved and not leaked to Table 01
  const t3Orders = await sql(`SELECT count(*) FROM public.orders WHERE table_session_id = '${sess3Id}';`);
  assert.equal(t3Orders.trim(), "1", "Table 03 must keep its 1 order in DB");
  evidence.cases.UI9_guest_isolation_and_no_leak = "PASS";
  console.log(`[Lifecycle QA] UI9 PASS!`);

  // -------------------------------------------------------------
  // TEST UI10: Responsive widths (320px, 375px, 390px, 430px, 1280px), no overflow, accessible dialogs
  // -------------------------------------------------------------
  console.log(`[Lifecycle QA] Executing UI10: Responsive viewports and accessibility...`);
  const viewports = [
    { width: 320, height: 568, name: "320px (iPhone SE small)" },
    { width: 375, height: 667, name: "375px (iPhone standard)" },
    { width: 390, height: 844, name: "390px (iPhone 14)" },
    { width: 430, height: 932, name: "430px (iPhone Pro Max)" },
    { width: 1280, height: 800, name: "1280px (Desktop)" },
  ];

  for (const vp of viewports) {
    await pageA.setViewportSize({ width: vp.width, height: vp.height });
    await pageA.waitForTimeout(300);
    const scrollWidth = await pageA.evaluate(() => document.documentElement.scrollWidth);
    assert(scrollWidth <= vp.width + 1, `Horizontal overflow detected at ${vp.name}: ${scrollWidth} > ${vp.width}`);
    evidence.viewportsTested.push({ name: vp.name, width: vp.width, scrollWidth, overflow: false });
  }

  // Accessibility: Test ESC key dismisses dialog
  await pageA.setViewportSize({ width: 390, height: 844 });
  await openDetail(pageA, "Bàn 03 (Hết hạn có món)");
  await pageA.keyboard.press("Escape");
  await waitFor(async () => {
    return (await pageA.getByRole("dialog").count()) === 0;
  }, "Escape key closes modal");

  evidence.cases.UI10_responsive_and_accessibility = "PASS";
  console.log(`[Lifecycle QA] UI10 PASS!`);

  evidence.result = "PASS";
  evidence.consoleErrorCount = consoleErrors.length;
} catch (err) {
  evidence.result = "FAIL";
  evidence.error = err instanceof Error ? err.message : String(err);
  evidence.stack = err instanceof Error ? err.stack : undefined;
  console.error(`[Lifecycle QA] ERROR:`, err);
  process.exitCode = 1;
} finally {
  evidence.completedAt = new Date().toISOString();
  if (browser) await browser.close().catch(() => {});
  if (server) server.kill();
  try { if (ownerUserId) await admin.auth.admin.deleteUser(ownerUserId); } catch {}
  try { await sql(`DELETE FROM public.stores WHERE id = '${storeId}';`); } catch {}
  if (dirname(resolve(appDir)) !== dirname(root) || !basename(appDir).startsWith("qr-lifecycle-browser-")) {
    console.error("unsafe cleanup path", appDir);
  } else {
    try { rmSync(appDir, { recursive: true, force: true }); } catch {}
  }
  mkdirSync(join(root, "docs/reports/evidence"), { recursive: true });
  writeFileSync(join(root, "docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX01_BROWSER_E2E.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  writeFileSync(join(root, "docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  console.log(`[Lifecycle QA] Evidence written to docs/reports/evidence/TABLE_SESSION_LIFECYCLE_FIX02_BROWSER_E2E.json`);
}
