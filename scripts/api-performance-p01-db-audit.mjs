/** Read-only catalog/aggregate inspection of the verified local database. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const status = JSON.parse(execFileSync(process.execPath, [join(root, 'node_modules/supabase/dist/supabase.js'), 'status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }));
assert.equal(status.API_URL, 'http://127.0.0.1:15421');
const sql = input => JSON.parse(execFileSync('docker', ['exec', '-i', 'supabase_db_qr-ordering-p1c02-local', 'psql', '-U', 'postgres', '-d', 'postgres', '-Atq', '-v', 'ON_ERROR_STOP=1'], { input: 'begin read only;\n' + input + '\ncommit;', encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim());
const functions = sql(`select coalesce(json_agg(x order by name),'[]') from (select p.proname name, pg_get_function_identity_arguments(p.oid) arguments,
 p.prosecdef security_definer,p.proconfig config,has_function_privilege('anon',p.oid,'execute') anon_execute,
 has_function_privilege('authenticated',p.oid,'execute') authenticated_execute,
 (select coalesce(json_agg(distinct m[1]),'[]') from regexp_matches(p.prosrc,'public[.]([a-z_0-9]+)[[:space:]]*[(]','g') m) nested_public_references
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f') x;`);
const tables = sql(`select coalesce(json_agg(x order by name),'[]') from (select c.relname name,c.relrowsecurity rls,c.relforcerowsecurity force_rls,
 c.reltuples::bigint estimated_rows,pg_table_size(c.oid) table_bytes,pg_indexes_size(c.oid) index_bytes,
 coalesce(s.seq_scan,0) seq_scans,coalesce(s.idx_scan,0) index_scans,
 (select coalesce(json_agg(json_build_object('name',i.indexname,'definition',i.indexdef)),'[]') from pg_indexes i where i.schemaname='public' and i.tablename=c.relname) indexes
 from pg_class c join pg_namespace n on n.oid=c.relnamespace left join pg_stat_user_tables s on s.relid=c.oid where n.nspname='public' and c.relkind='r') x;`);
const policies = sql(`select coalesce(json_agg(json_build_object('table',tablename,'policy',policyname,'roles',roles,'command',cmd,'using',qual,'check',with_check) order by tablename,policyname),'[]') from pg_policies where schemaname in('public','realtime','storage');`);
const activity = sql(`select json_build_object('connections',(select count(*) from pg_stat_activity where datname=current_database()),'lock_waiters',(select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock'),'deadlocks',deadlocks,'temp_bytes',temp_bytes,'db_bytes',pg_database_size(current_database()),'pg_stat_statements',(select extversion from pg_extension where extname='pg_stat_statements')) from pg_stat_database where datname=current_database();`);
const scheduler = sql(`select json_build_object('config',(select json_build_object('owner_enabled',owner_enabled) from public.realtime_delivery_config where singleton),'jobs',(select coalesce(json_agg(json_build_object('name',jobname,'schedule',schedule,'active',active,'command',command)),'[]') from cron.job where jobname like 'qr-realtime-%'));`);
// SQL text, bound values, client addresses and user identities are not retained.
const aggregateStatements = activity.pg_stat_statements ? sql(`select json_build_object('track',current_setting('pg_stat_statements.track'),'entries',(select count(*) from extensions.pg_stat_statements),'calls',(select sum(calls) from extensions.pg_stat_statements),'total_exec_ms',(select sum(total_exec_time) from extensions.pg_stat_statements));`) : null;
const evidence = { generatedAt: new Date().toISOString(), environment: 'read-only local Docker PostgreSQL',
  limits: 'Current shared local catalog and cumulative statistics, not isolated workload deltas or before/after. Nested references are lexical public function references from current pg_proc bodies; dynamic dispatch/string rewrites and trigger calls require manual review. Row estimates can be stale. No row data or raw query text stored.',
  functions, tables, policies, activity, scheduler, aggregateStatements };
mkdirSync(join(root, 'docs/reports/evidence'), { recursive: true });
writeFileSync(join(root, 'docs/reports/evidence/API_PERFORMANCE_P01_DB_AUDIT.json'), JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify({ functions: functions.length, tables: tables.length, policies: policies.length, activity, scheduler }));
