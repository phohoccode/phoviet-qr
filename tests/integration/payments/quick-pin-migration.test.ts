import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";

it("quick PIN forward migration is guarded, transactional, CRLF-safe and service-only in a disposable real DB", () => {
  const db = `quick_pin_migration_${randomUUID().replaceAll("-", "")}`;
  const sql = (database: string, input: string) => execFileSync("docker", ["exec", "-i", "supabase_db_qr-ordering-p1c02-local", "psql", "-U", "postgres", "-d", database, "-Atq", "-v", "ON_ERROR_STOP=1"], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], windowsHide: true }).trim();
  sql("postgres", `create database ${db}`);
  try {
    sql(db, "create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;");
    for (const file of readdirSync("supabase/migrations").filter(f => f.endsWith(".sql") && f < "20261028000200" && !f.includes("menu_images_bucket") && !f.includes("private_realtime_outbox")).sort()) {
      sql(db, readFileSync(`supabase/migrations/${file}`, "utf8"));
    }
    const migration = readFileSync("supabase/migrations/20261028000200_owner_takeaway_quick_pin_fix01.sql", "utf8");
    const definition = () => sql(db, "select pg_get_functiondef('public.p4_pickup_execute(text,jsonb)'::regprocedure)");
    const before = definition();
    sql(db, migration.replace(/commit;\s*$/, "rollback;"));
    expect(definition()).toBe(before);
    sql(db, before.replace("AS $function$", "AS $function$\n-- unexpected drift"));
    expect(() => sql(db, migration)).toThrow();
    sql(db, before);
    sql(db, migration.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"));
    expect(definition()).toContain("coalesce(input->>'ownerQuickPinVerified'='true',false)");
    expect(definition()).toContain("elsif not quick_pin and not public.p4_pickup_equal");
    expect(sql(db, "select has_function_privilege('anon','public.p4_pickup_execute(text,jsonb)','execute'),has_function_privilege('authenticated','public.p4_pickup_execute(text,jsonb)','execute'),has_function_privilege('service_role','public.p4_pickup_execute(text,jsonb)','execute')")).toBe("f|f|t");
    expect(sql(db, "set role service_role;select public.p4_pickup_execute('complete','{\"ownerQuickPinVerified\":true}')")).toBe('{"error": "FORBIDDEN"}');
    expect(sql(db, "select prosecdef,proconfig from pg_proc where oid='public.p4_pickup_execute(text,jsonb)'::regprocedure")).toBe("f|{search_path=pg_catalog,lock_timeout=3s}");
  } finally { sql("postgres", `drop database ${db} with (force)`); }
});
