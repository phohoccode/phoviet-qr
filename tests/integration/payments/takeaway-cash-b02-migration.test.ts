import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';

it('B02 clean chain, upgrade fixture, transactional rollback, CRLF, ACL and drift rejection', () => {
  const database = `b02_migration_${randomUUID().replaceAll('-', '')}`;
  const sql = (input: string, db = database) => execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', db, '-Atq', '-v', 'ON_ERROR_STOP=1'], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  sql(`create database ${database}`, 'postgres');
  try {
    // Minimal managed schemas only; all business DDL is replayed from source.
    // Real provider/Auth/Realtime services are exercised by separate local tests.
    sql(`create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select null::uuid$$;
      create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key,bucket_id text); alter table storage.objects enable row level security;
      create schema realtime; create table realtime.messages(id uuid default gen_random_uuid(),topic text,extension text,event text,private boolean,payload jsonb,inserted_at timestamptz default clock_timestamp());
      alter table realtime.messages enable row level security; grant usage on schema realtime to anon,authenticated,service_role;
      grant all on realtime.messages to anon,authenticated,service_role; create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;`);
    for (const file of readdirSync('supabase/migrations').filter(file => file.endsWith('.sql') && file < '20261030000200').sort()) {
      sql(readFileSync(`supabase/migrations/${file}`, 'utf8'));
      if (file.includes('foundation')) sql('revoke all on public.stores,public.owner_members,public.dining_tables,public.qr_codes from service_role;');
    }
    const fixture = randomUUID();
    sql(`insert into public.stores(id,name) values('${fixture}','B02 upgrade preserved')`);
    const before = sql(`select md5(string_agg(proname||prosrc,',' order by oid)) from pg_proc where pronamespace='public'::regnamespace`);
    const migration = readFileSync('supabase/migrations/20261030000200_existing_takeaway_cash_b02.sql', 'utf8').replaceAll('\r\n', '\n');
    sql(migration.replace(/commit;\s*$/, 'rollback;'));
    expect(sql(`select md5(string_agg(proname||prosrc,',' order by oid)) from pg_proc where pronamespace='public'::regnamespace`)).toBe(before);
    expect(sql(`select to_regclass('public.takeaway_cash_requests') is null`)).toBe('t');
    const original = sql(`select pg_get_functiondef('public.p3_order_summary(public.orders)'::regprocedure)`);
    sql(`create or replace function public.p3_order_summary(o public.orders) returns jsonb language sql stable set search_path=pg_catalog as $$select '{}'::jsonb$$`);
    expect(() => sql(migration)).toThrow();
    expect(sql(`select to_regclass('public.takeaway_cash_requests') is null`)).toBe('t');
    sql(original);
    sql(migration.replaceAll('\n', '\r\n'));
    expect(sql(`select name from public.stores where id='${fixture}'`)).toBe('B02 upgrade preserved');
    expect(sql(`select count(*) from pg_constraint where connamespace='public'::regnamespace and not convalidated`)).toBe('0');
    expect(sql(`select has_function_privilege('anon','public.b02_cash_execute(text,jsonb)','execute'),has_function_privilege('authenticated','public.b02_cash_execute(text,jsonb)','execute'),has_function_privilege('service_role','public.b02_cash_execute(text,jsonb)','execute')`)).toBe('f|f|t');
    expect(sql(`select relrowsecurity,has_table_privilege('anon','public.cash_receipts','select'),has_table_privilege('authenticated','public.cash_receipts','select'),has_table_privilege('service_role','public.cash_receipts','delete') from pg_class where oid='public.cash_receipts'::regclass`)).toBe('t|f|f|f');
  } finally { sql(`drop database ${database} with(force)`, 'postgres'); }
}, 60000);
