import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { randomBytes, randomUUID } from "node:crypto";
import { join, resolve, dirname, basename } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const b01 = process.argv.includes('--b01');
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
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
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
const appDir = mkdtempSync(join(dirname(root), "qr-a02-owner-browser-"));
const storeId = randomUUID();
const tableId = randomUUID();
const qrCode = randomUUID().replaceAll("-", "").slice(0, 32);
const categoryId = randomUUID();
const ownerEmail = `clean-code-a02-${randomUUID()}@example.invalid`;
const ownerPassword = `Owner!${randomUUID().slice(0, 12)}`;
let ownerUserId = null;
let server = null;
let browser = null;
let pageForEvidence = null;
let consoleErrors = [];
const uploadResponses = [];
const evidence = {
  schemaVersion: 1,
  suite: b01 ? "CLEAN_ARCH_B01_OWNER_UI_BROWSER" : "CLEAN_CODE_A02_OWNER_UI_BROWSER",
  environment: "Local Supabase 15421 + isolated Next.js server + Playwright Chromium",
  viewport: "390x844",
  cases: {},
};

try {
  for (const path of ["src", "public", "docs/contracts", "package.json", "tsconfig.json", "next.config.ts", "postcss.config.mjs"]) {
    cpSync(join(root, path), join(appDir, path), { recursive: true });
  }
  mkdirSync(join(appDir, ".next"), { recursive: true });
  symlinkSync(join(root, "node_modules"), join(appDir, "node_modules"), "junction");

  await sql(`
    INSERT INTO public.stores(id, name, table_entry_mode, accepting_orders, accept_dine_in)
    VALUES ('${storeId}', 'CLEAN CODE A02 TEST', 'PIN_REQUIRED', true, true);
    INSERT INTO public.dining_tables(id, store_id, label) VALUES ('${tableId}', '${storeId}', 'A02 Bàn 01');
    INSERT INTO public.qr_codes(store_id, type, table_id, public_code) VALUES ('${storeId}', 'table', '${tableId}', '${qrCode}');
    INSERT INTO public.menu_categories(id, store_id, name) VALUES ('${categoryId}', '${storeId}', 'A02 Món ăn');
  `);
  const createdUser = await admin.auth.admin.createUser({ email: ownerEmail, password: ownerPassword, email_confirm: true });
  assert(createdUser.data.user, "owner fixture was not created");
  ownerUserId = createdUser.data.user.id;
  await sql(`INSERT INTO public.owner_members(store_id, auth_user_id) VALUES ('${storeId}', '${ownerUserId}');`);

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
    if (server.exitCode !== null) throw new Error("isolated Next server exited");
    try { return (await fetch(`${base}/login`)).ok; } catch { return false; }
  }, "isolated Next server");

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "vi-VN" });
  const page = await context.newPage();
  pageForEvidence = page;
  consoleErrors = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("response", async (response) => {
    if (response.url().endsWith("/api/owner/menu/upload")) {
      uploadResponses.push({ status: response.status(), body: (await response.text().catch(() => "")).slice(0, 500) });
    }
  });
  await page.goto(`${base}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(ownerEmail);
  await page.locator('input[name="password"]').fill(ownerPassword);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/dashboard", { timeout: 25000 });
  evidence.cases.owner_login = "PASS";

  await page.getByRole("button", { name: "Bàn", exact: true }).click();
  await page.getByText("Quản lý bàn", { exact: true }).waitFor({ timeout: 15000 });
  await page.getByPlaceholder("Tìm theo tên bàn...").fill("A02");
  await page.getByRole("button", { name: "Tùy chọn cho A02 Bàn 01" }).click();
  await page.getByRole("menuitem", { name: "Mã QR bàn" }).click();
  await page.getByRole("button", { name: "Đóng hộp thoại" }).click();
  evidence.cases.table_search_and_qr_modal = "PASS";

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByText("Quản lý Thực đơn", { exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Thêm món" }).click();
  await page.locator("#item-name").fill("A02 Món thử");
  await page.locator("#item-category").selectOption(categoryId);
  await page.locator("#item-price").fill("35.000");
  await page.locator('button[role="radio"]').nth(1).click();
  await page.getByRole("button", { name: "Thêm size" }).click();
  await page.locator('input[placeholder="Ví dụ: Thường, Lớn, Đặc biệt..."]').last().fill("Lớn");
  await page.locator('input[placeholder="35.000"]').last().fill("35.000");
  await page.getByRole("button", { name: "Thêm vào thực đơn" }).click();
  await page.getByText("Đã lưu món", { exact: false }).waitFor({ timeout: 15000 });
  await page.locator("#item-image-file-input").waitFor({ state: "detached", timeout: 5000 });
  evidence.cases.menu_create_variant_submit = "PASS";

  await page.locator('button[aria-label="Chỉnh sửa A02 Món thử"]').click();
  const uploadResponsePromise = page.waitForResponse((response) => response.url().endsWith("/api/owner/menu/upload"), { timeout: 10000 });
  await page.locator("#item-image-file-input").setInputFiles({
    name: "a02.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
  });
  await uploadResponsePromise;
  await page.getByText("Đã tải lên", { exact: false }).waitFor({ timeout: 15000 });
  evidence.cases.menu_edit_and_image_upload = "PASS";
  if (b01) {
    // The B01 extension uses the same isolated owner/store; it never signs in
    // to a developer's existing server or intercepts backend responses.
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', { name: 'Thêm danh mục', exact: true }).click();
    await page.locator('#cat-name-input').fill('B01 Danh mục mới');
    const categoryWrite = page.waitForResponse(response => response.url().endsWith('/api/owner/menu/categories') && response.request().method() === 'POST');
    await page.getByRole('dialog').locator('button[type="submit"]').click();
    assert.equal((await categoryWrite).status(), 201);
    await page.locator('#cat-name-input').waitFor({ state: 'detached' });
    evidence.cases.category_create = 'PASS';

    await page.getByRole('button', { name: 'Bàn', exact: true }).click();
    await page.getByRole('button', { name: 'Thêm bàn', exact: true }).click();
    await page.locator('#table-label-input').fill('B01 Bàn mới');
    const tableWrite = page.waitForResponse(response => response.url().endsWith('/api/owner/tables') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tạo bàn', exact: true }).click();
    assert.equal((await tableWrite).status(), 201);
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng hộp thoại' }).click();
    await page.getByText('B01 Bàn mới', { exact: true }).waitFor();
    evidence.cases.table_create = 'PASS';

    const reportRead = page.waitForResponse(response => response.url().includes('/api/owner/reports/daily-revenue'));
    await page.getByRole('button', { name: 'Báo cáo', exact: true }).click();
    const reportResponse = await reportRead;
    assert.equal(reportResponse.status(), 200);
    const reportBody = await reportResponse.json();
    assert.equal(reportBody.data.totals.netCollected, 0);
    await page.getByRole('heading', { name: 'Báo cáo doanh thu cuối ngày', exact: true }).waitFor();
    const channelRead = page.waitForResponse(response => response.url().includes('/api/owner/reports/daily-revenue') && response.url().includes('channel=takeaway'));
    await page.getByRole('button', { name: 'Mang đi', exact: true }).click();
    assert.equal((await channelRead).status(), 200);
    const future = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    await page.getByLabel('Chọn ngày xem báo cáo').fill(future);
    await page.getByText('ở tương lai', { exact: false }).waitFor();
    assert.equal(await page.getByLabel('Xuất CSV báo cáo doanh thu').isDisabled(), true);
    evidence.cases.report_date_channel_future = 'PASS';
    await page.screenshot({ path: join(root, 'docs/reports/evidence/CLEAN_ARCH_B01_REPORT_MOBILE.png'), fullPage: true });

    await page.getByRole('button', { name: 'Cài đặt', exact: true }).click();
    await page.getByRole('button', { name: 'Tạo mã QR mang đi', exact: true }).waitFor();
    const qrWrite = page.waitForResponse(response => response.url().endsWith('/api/owner/qr-codes') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tạo mã QR mang đi', exact: true }).click();
    assert.equal((await qrWrite).status(), 201);
    await page.getByRole('button', { name: 'Tạo mã QR mang đi', exact: true }).waitFor({ state: 'detached' });
    evidence.cases.takeaway_qr_create = 'PASS';
    await page.screenshot({ path: join(root, 'docs/reports/evidence/CLEAN_ARCH_B01_SETTINGS_MOBILE.png'), fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    assert.equal(consoleErrors.length, 0, 'unexpected browser console errors');
  }
  evidence.consoleErrorCount = consoleErrors.length;
  evidence.uploadResponses = uploadResponses;
  evidence.result = "PASS";
} catch (error) {
  evidence.result = "BLOCKED";
  evidence.error = error instanceof Error ? error.message : String(error);
  evidence.consoleErrorCount = consoleErrors.length;
  evidence.uploadResponses = uploadResponses;
  if (pageForEvidence) evidence.bodyTail = (await pageForEvidence.locator("body").innerText().catch(() => "")).slice(-2000);
  process.exitCode = 2;
} finally {
  evidence.completedAt = new Date().toISOString();
  if (browser) await browser.close().catch(() => {});
  if (server) server.kill();
  for (const response of uploadResponses) {
    try {
      const payload = JSON.parse(response.body);
      const storagePath = payload?.data?.storagePath;
      if (typeof storagePath === "string") await admin.storage.from("menu-images").remove([storagePath]);
    } catch {}
  }
  try { if (ownerUserId) await admin.auth.admin.deleteUser(ownerUserId); } catch {}
  try { await sql(`DELETE FROM public.stores WHERE id = '${storeId}';`); } catch {}
  if (dirname(resolve(appDir)) !== dirname(root) || !basename(appDir).startsWith("qr-a02-owner-browser-")) throw new Error("unsafe cleanup path");
  try { rmSync(appDir, { recursive: true, force: true }); } catch {}
  mkdirSync(join(root, "docs/reports/evidence"), { recursive: true });
  writeFileSync(join(root, b01 ? "docs/reports/evidence/CLEAN_ARCH_B01_OWNER_BROWSER.json" : "docs/reports/evidence/CLEAN_CODE_A02_OWNER_BROWSER.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(evidence));
}
