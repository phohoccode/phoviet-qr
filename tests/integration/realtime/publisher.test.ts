import { execFile, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, expect, it } from 'vitest';

// Faults, time travel, and cleanup only in this disposable database.
const db='rt_'+randomUUID().replaceAll('-','');
const sql=(q:string,database=db)=>execFileSync('docker',['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d',database,'-Atq','-v','ON_ERROR_STOP=1'],{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const migration=readFileSync('supabase/migrations/20261024002000_private_realtime_outbox.sql','utf8');
const sid=randomUUID(), foreign=randomUUID(), user=randomUUID();
const emit=(topic='store.updated',aggregate=sid)=>{
 const id=randomUUID();sql(`insert into public.outbox_events(id,topic,aggregate_id,version,payload) values('${id}','${topic}','${aggregate}',1,'{"secret":"NEVER_SEND"}')`);return id;
};
beforeAll(()=>{
 sql(`create database ${db}`,'postgres');
 sql(`create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 for(const f of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&f<'20261024001900').sort())sql(readFileSync('supabase/migrations/'+f,'utf8'));
 sql(`create schema realtime;create table realtime.messages(id uuid default gen_random_uuid(),topic text,extension text,event text,private boolean,payload jsonb,inserted_at timestamptz default clock_timestamp());alter table realtime.messages enable row level security;grant usage on schema realtime to anon,authenticated,service_role;grant all on realtime.messages to anon,authenticated,service_role;create function realtime.topic() returns text language sql as $$select current_setting('realtime.topic',true)$$;`);
 sql(migration.replace(/commit;\s*$/,'rollback;'));expect(sql("select to_regclass('public.realtime_delivery_config') is null")).toBe('t');
 sql(migration);sql(migration);
 sql(`insert into auth.users values('${user}');insert into public.stores(id,name) values('${sid}','RT TEST'),('${foreign}','FOREIGN');insert into public.owner_members(store_id,auth_user_id) values('${sid}','${user}');`);
},60000);
afterAll(()=>sql(`drop database ${db} with(force)`,'postgres'));

it('defaults OFF, no business triggers/definitions changed, configuration private',()=>{
 const id=emit();expect(JSON.parse(sql('select public.realtime_publish_batch(100)')).enabled).toBe(false);
 expect(sql(`select published_at is null and attempt_count=0 from public.outbox_events where id='${id}'`)).toBe('t');
 expect(sql("select count(*) from pg_trigger where tgrelid='public.outbox_events'::regclass and not tgisinternal")).toBe('0');
 expect(sql("select has_function_privilege('authenticated','public.realtime_publish_batch(integer)','execute'),has_table_privilege('anon','public.realtime_delivery_config','select')")).toBe('f|f');
 sql('update public.realtime_delivery_config set owner_enabled=true');
});
it('allowlisted projection never copies payload; foreign/malformed cannot read or client-send',()=>{
 const id=emit();emit('store.updated',foreign);sql('select public.realtime_publish_batch(100)');
 const envelope=JSON.parse(sql(`select payload from realtime.messages where payload->>'eventId'='${id}'`));
 expect(Object.keys(envelope).sort()).toEqual(['aggregateId','aggregateType','eventId','occurredAt','type','version']);expect(JSON.stringify(envelope)).not.toContain('NEVER_SEND');
 const read=(topic:string)=>sql(`begin;set local role authenticated;select set_config('request.jwt.claim.sub','${user}',true);select set_config('realtime.topic','${topic}',true);select count(*) from realtime.messages;rollback;`).split('\n').at(-1);
 expect(Number(read('owner:'+sid))).toBeGreaterThan(0);expect(read('owner:'+foreign)).toBe('0');expect(read('owner:garbage')).toBe('0');
 // Even a preexisting overly broad permissive policy cannot widen the guard.
 sql('create policy test_permissive on realtime.messages for all to authenticated using(true) with check(true)');
 expect(read('owner:'+foreign)).toBe('0');
 expect(()=>sql(`set role authenticated;insert into realtime.messages(topic,extension,private) values('owner:${sid}','broadcast',true)`)).toThrow();
});
it('unsupported topic and missing relationship skip safely, with evidence preserved',()=>{
 const a=emit('payment.succeeded'),b=emit('store.updated',randomUUID());sql('select public.realtime_publish_batch(100)');
 expect(sql(`select count(*) from public.outbox_events where id in('${a}','${b}') and skipped_at is not null and publication_error='UNROUTABLE' and published_at is null`)).toBe('2');
});
it('publication fault records safe backoff; retry succeeds; rollback does not mark published',()=>{
 const id=emit();sql(`create function public.rt_fault() returns trigger language plpgsql as $$begin raise exception 'SECRET_ERROR_MUST_NOT_LOG';end;$$;create trigger rt_fault before insert on realtime.messages for each row execute function public.rt_fault();`);
 sql('select public.realtime_publish_batch(100)');
 expect(sql(`select published_at is null and attempt_count=1 and publication_error='PUBLISH_FAILED' and next_attempt_at>clock_timestamp() from public.outbox_events where id='${id}'`)).toBe('t');
 sql('drop trigger rt_fault on realtime.messages;drop function public.rt_fault()');
 sql(`update public.outbox_events set next_attempt_at=clock_timestamp() where id='${id}';begin;select public.realtime_publish_batch(100);rollback;`);
 expect(sql(`select published_at is null from public.outbox_events where id='${id}'`)).toBe('t');
 sql('select public.realtime_publish_batch(100)');expect(sql(`select published_at is not null and attempt_count=2 from public.outbox_events where id='${id}'`)).toBe('t');
});
it('archive preserves complete evidence and never removes a pending event',()=>{
 const old=emit(),pending=emit();sql(`update public.outbox_events set published_at=clock_timestamp()-interval '31 days' where id='${old}'`);
 const evidence=sql(`select row_to_json(o) from public.outbox_events o where id='${old}'`);
 expect(sql('select public.realtime_archive_batch(1000)')).toBe('1');
 expect(sql(`select row_to_json(o) from public.realtime_outbox_archive o where id='${old}'`)).toBe(evidence);
 expect(sql(`select count(*) from public.outbox_events where id='${pending}' and published_at is null`)).toBe('1');
 expect(sql(`select count(*) from public.outbox_events where id='${old}'`)).toBe('0');
});

it('competing publisher skips a locked row; terminated publisher rolls message and marker back without losing the event',async()=>{
 // This database is disposable and has no running Realtime/cron worker.
 sql('select public.realtime_publish_batch(500)');
 const id=emit(), app='qa01-publisher-'+randomUUID();
 const child=execFile('docker',['exec','-i','supabase_db_qr-ordering-p1c02-local','psql','-U','postgres','-d',db,'-Atq','-v','ON_ERROR_STOP=1'],{windowsHide:true});
 const completed=new Promise<number|null>(resolve=>child.once('exit',resolve));
 child.stdout!.resume();child.stderr!.resume();
 child.stdin!.end(`set application_name='${app}';begin;select public.realtime_publish_batch(1);select pg_sleep(30);commit;`);
 let pid='';
 try{
  for(let i=0;i<50;i++){
   pid=sql(`select pid from pg_stat_activity where application_name='${app}' and wait_event='PgSleep'`,'postgres');
   if(pid)break;
   await new Promise(r=>setTimeout(r,50));
  }
  expect(pid).toMatch(/^\d+$/);
  // Worker 2 must neither block on nor duplicate worker 1's uncommitted row.
  expect(JSON.parse(sql('select public.realtime_publish_batch(500)')).published).toBe(0);
  expect(sql(`select published_at is null from public.outbox_events where id='${id}'`)).toBe('t');
  expect(sql(`select count(*) from realtime.messages where payload->>'eventId'='${id}'`)).toBe('0');
  sql(`select pg_terminate_backend(${pid})`,'postgres');
  await completed;
  expect(sql(`select published_at is null and attempt_count=0 from public.outbox_events where id='${id}'`)).toBe('t');
  expect(JSON.parse(sql('select public.realtime_publish_batch(500)')).published).toBe(1);
  expect(sql(`select count(*) from realtime.messages where payload->>'eventId'='${id}'`)).toBe('1');
 }finally{
  if(pid)sql(`select pg_terminate_backend(pid) from pg_stat_activity where pid=${pid} and application_name='${app}'`,'postgres');
  child.kill();
 }
},30000);
