/** Local integration coverage for Auth creation, KDS grant and safe restart behavior. */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { bootstrapKds } from "../../scripts/lib/kds-bootstrap.mjs";

const status = JSON.parse(execFileSync(process.execPath, [
  "node_modules/supabase/dist/supabase.js", "status", "-o", "json",
], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })) as Record<string, string>;
if (status.API_URL !== "http://127.0.0.1:15421") throw new Error("Refusing non-local KDS bootstrap integration");

const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const storeId = randomUUID();
const email = `kds-bootstrap-${randomUUID()}@example.invalid`;
const ownerEmail = `owner-existing-${randomUUID()}@example.invalid`;
const password = `${randomUUID()}aA!9`;
const env = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  KDS_BOOTSTRAP_EMAIL: email,
  KDS_BOOTSTRAP_PASSWORD: password,
  KDS_BOOTSTRAP_STORE_ID: storeId,
  KDS_BOOTSTRAP_TTL_DAYS: "30",
};
let userId: string | undefined;
let ownerId: string | undefined;

afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
  if (ownerId) await admin.auth.admin.deleteUser(ownerId);
  await admin.from("stores").delete().eq("id", storeId);
});

it("creates a KDS Auth user, grants only kitchen access, and is idempotent", async () => {
  expect((await admin.from("stores").insert({ id: storeId, name: "KDS bootstrap integration" })).error).toBeNull();
  const owner = await admin.auth.admin.createUser({ email: ownerEmail, password, email_confirm: true });
  expect(owner.error).toBeNull();
  ownerId = owner.data.user?.id;
  expect((await admin.from("owner_members").insert({ store_id: storeId, auth_user_id: ownerId!, role: "owner" })).error).toBeNull();
  // The configured Admin already exists. KDS provisioning must still run.
  expect(await bootstrapKds(env)).toEqual({ status: "created" });
  const browser = createClient(status.API_URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await browser.auth.signInWithPassword({ email, password });
  expect(login.error).toBeNull();
  userId = login.data.user?.id;
  expect(userId).toBeTruthy();
  const authorize = await browser.rpc("kds_b01_execute", { action: "authorize" });
  expect(authorize.error).toBeNull();
  expect(authorize.data?.data.storeId).toBe(storeId);
  expect(await bootstrapKds({ ...env, KDS_BOOTSTRAP_PASSWORD: `${randomUUID()}Changed!` })).toEqual({ status: "existing" });
  expect((await browser.auth.signInWithPassword({ email, password })).error).toBeNull();
});

it("rejects an email that belongs to an unrelated Auth account", async () => {
  const otherEmail = `unrelated-${randomUUID()}@example.invalid`;
  const created = await admin.auth.admin.createUser({ email: otherEmail, password, email_confirm: true });
  expect(created.error).toBeNull();
  const otherStore = randomUUID();
  expect((await admin.from("stores").insert({ id: otherStore, name: "KDS conflict" })).error).toBeNull();
  await expect(bootstrapKds({ ...env, KDS_BOOTSTRAP_EMAIL: otherEmail, KDS_BOOTSTRAP_STORE_ID: otherStore })).rejects.toMatchObject({ code: "identity_conflict" });
  await admin.auth.admin.deleteUser(created.data.user!.id);
  await admin.from("stores").delete().eq("id", otherStore);
});
