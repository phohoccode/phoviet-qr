import { execFileSync } from "node:child_process";
import { readFileSync,readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { expect,it } from "vitest";

it("clean chain/upgrade and rollback preserve business functions, enforce RLS/ACL and install no business trigger",()=>{
 const db=`p01_migration_${randomUUID().replaceAll("-","")}`;
 const sql=(input:string,database=db)=>execFileSync("docker",["exec","-i","supabase_db_qr-ordering-p1c02-local","psql","-U","postgres","-d",database,"-Atq","-v","ON_ERROR_STOP=1"],{input,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
 sql(`create database ${db}`,"postgres");
 try{
  sql(`create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);create function auth.uid() returns uuid language sql as $$select null::uuid$$;
   create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid primary key,bucket_id text);alter table storage.objects enable row level security;
   create schema realtime;create table realtime.messages(id uuid default gen_random_uuid(),topic text,extension text,event text,private boolean,payload jsonb,inserted_at timestamptz default clock_timestamp());alter table realtime.messages enable row level security;grant usage on schema realtime to anon,authenticated,service_role;grant all on realtime.messages to anon,authenticated,service_role;create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;`);
  for(const file of readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")&&f<"20261030000300").sort()){sql(readFileSync(`supabase/migrations/${file}`,"utf8"));if(file.includes("foundation"))sql("revoke all on public.stores,public.owner_members,public.dining_tables,public.qr_codes from service_role;");}
  const business=sql("select md5(string_agg(proname||prosrc,',' order by oid)) from pg_proc where pronamespace='public'::regnamespace");
  const triggers=sql("select md5(string_agg(pg_get_triggerdef(oid),',' order by oid)) from pg_trigger where not tgisinternal");
  const migration=readFileSync("supabase/migrations/20261030000300_web_push_p01.sql","utf8");
  sql(migration.replace(/commit;\s*$/,"rollback;"));expect(sql("select to_regclass('public.owner_push_subscriptions') is null")).toBe("t");
  expect(sql("select md5(string_agg(proname||prosrc,',' order by oid)) from pg_proc where pronamespace='public'::regnamespace")).toBe(business);
  sql(migration);
  expect(sql("select md5(string_agg(pg_get_triggerdef(oid),',' order by oid)) from pg_trigger where not tgisinternal")).toBe(triggers);
  expect(sql("select count(*) from pg_constraint where connamespace='public'::regnamespace and not convalidated")).toBe("0");
  expect(sql("select has_function_privilege('anon','public.push_owner_execute(text,jsonb)','execute'),has_function_privilege('authenticated','public.push_dispatch_execute(text,jsonb)','execute'),has_function_privilege('service_role','public.push_owner_execute(text,jsonb)','execute')")).toBe("f|f|t");
  expect(sql("select bool_and(relrowsecurity) from pg_class where oid in('public.owner_push_subscriptions'::regclass,'public.push_events'::regclass,'public.push_notification_deliveries'::regclass)")).toBe("t");
  expect(sql("select has_table_privilege('anon','public.owner_push_subscriptions','select'),has_table_privilege('authenticated','public.owner_push_subscriptions','insert'),has_table_privilege('service_role','public.owner_push_subscriptions','select')")).toBe("f|f|f");
 }finally{sql(`drop database ${db} with(force)`,"postgres");}
},60000);
