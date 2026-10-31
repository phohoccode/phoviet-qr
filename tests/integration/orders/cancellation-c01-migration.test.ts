import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';

it('C01 clean full chain, upgrade/rollback/rerun/CRLF, ACL, source-drift guard and no historical rewrite',()=>{
 const database='c01_migration_'+randomUUID().replaceAll('-','');
 const sql=(input:string,db=database)=>execFileSync('docker',['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d',db,'-Atq','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],windowsHide:true}).trim();
 sql(`create database ${database}`,'postgres');
 try {
  sql(`create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
    create function auth.uid() returns uuid language sql as $$select null::uuid$$;
    create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key,bucket_id text);alter table storage.objects enable row level security;
    create schema realtime;create table realtime.messages(id uuid default gen_random_uuid(),topic text,extension text,event text,private boolean,payload jsonb,inserted_at timestamptz default clock_timestamp());
    alter table realtime.messages enable row level security;grant usage on schema realtime to anon,authenticated,service_role;grant all on realtime.messages to anon,authenticated,service_role;
    create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;`);
  for(const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&f<'20261031000200').sort()){
   sql(readFileSync('supabase/migrations/'+file,'utf8'));
   if(file.includes('foundation'))sql('revoke all on public.stores,public.owner_members,public.dining_tables,public.qr_codes from service_role;');
  }
  const store=randomUUID();sql(`insert into public.stores(id,name) values('${store}','C01 upgrade preserved')`);
  const before=sql(`select md5(string_agg(proname||prosrc,',' order by oid)) from pg_proc where pronamespace='public'::regnamespace`);
  const migration=readFileSync('supabase/migrations/20261031000200_order_cancellation_c01.sql','utf8').replaceAll('\r','');
  sql(migration.replace(/commit;\s*$/,'rollback;'));
  expect(sql(`select md5(string_agg(proname||prosrc,',' order by oid)) from pg_proc where pronamespace='public'::regnamespace`)).toBe(before);
  expect(sql(`select to_regprocedure('public.p3_owner_order_cancel(jsonb)') is null`)).toBe('t');
  const original=sql(`select pg_get_functiondef('public.p02_owner_orders_sync(jsonb)'::regprocedure)`);
  sql(`create or replace function public.p02_owner_orders_sync(input jsonb) returns jsonb language sql as $$select '{}'::jsonb$$`);
  expect(()=>sql(migration)).toThrow();expect(sql(`select to_regprocedure('public.p3_owner_order_cancel(jsonb)') is null`)).toBe('t');sql(original);
  sql(migration.replaceAll('\n','\r\n'));sql(migration);
  expect(sql(`select name from public.stores where id='${store}'`)).toBe('C01 upgrade preserved');
  expect(sql(`select has_function_privilege('anon','public.p3_owner_order_cancel(jsonb)','execute'),has_function_privilege('authenticated','public.p3_owner_order_cancel(jsonb)','execute'),has_function_privilege('service_role','public.p3_owner_order_cancel(jsonb)','execute'),prosecdef from pg_proc where oid='public.p3_owner_order_cancel(jsonb)'::regprocedure`)).toBe('f|f|t|f');
  expect(sql(`select count(*) from pg_constraint where connamespace='public'::regnamespace and not convalidated`)).toBe('0');
  expect(sql(`select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in('p3_owner_orders_execute','p02_owner_orders_sync') and prosrc like '%c01_owner_order_view(x)%'`)).toBe('2');
 }finally{sql(`drop database ${database} with(force)`,'postgres');}
},90000);
