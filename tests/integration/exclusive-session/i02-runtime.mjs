// Real PostgreSQL/service_role RPCs. Uses a disposable database only; never resets
// or mutates the existing postgres database. No business/runtime mocks.
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const container = 'supabase_db_qr-ordering-p1c02-local';
const database = `i02_test_${randomUUID().replaceAll('-', '')}`;
if (!/^i02_test_[a-f0-9]{32}$/.test(database)) throw Error('Invalid disposable database');
const args = db => ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', db, '-Atq', '-v', 'ON_ERROR_STOP=1'];
const sql = (query, db = database) => execFileSync('docker', args(db), { input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }).trim();
const quote = value => `'${String(value).replaceAll("'", "''")}'`;
const asyncSql = query => new Promise((resolve, reject) => {
  const child = spawn('docker', args(database), { windowsHide: true }); let output = '', errors = '';
  child.stdout.on('data', data => output += data); child.stderr.on('data', data => errors += data);
  child.on('error', reject); child.on('close', code => code ? reject(Error(errors)) : resolve(output.trim())); child.stdin.end(query);
});
const sha = value => createHash('sha256').update(value).digest('hex');
const rpcQuery = (fn, action, input) => `set role service_role;select public.${fn}(${quote(action)},${quote(JSON.stringify(input))}::jsonb);`;
const rpc = (fn, action, input) => JSON.parse(sql(rpcQuery(fn, action, input)));
const records = [], evidence = { baseline: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), target: 'disposable PostgreSQL database in verified local Docker container; not remote', startedAt: new Date().toISOString(), tests: records };
const test = async (name, run) => { try { await run(); records.push({ name, status: 'PASS' }); console.log(`PASS ${name}`); } catch (error) { records.push({ name, status: 'FAIL', reason: error.message }); throw error; } };
const device = () => { const raw = randomBytes(32).toString('base64url'); return { browserHash: sha(raw), grantProof: sha(`qr-guest-grant-v1:${raw}`) }; };
function fixture(count = 2, mode) {
  const store = randomUUID(), table = randomUUID(), session = randomUUID(), owner = randomUUID(), item = randomUUID(), category = randomUUID(), qr = randomUUID();
  const people = Array.from({ length: count }, device), verifier = sha(randomUUID());
  sql(`insert into auth.users(id) values('${owner}');insert into public.stores(id,name) values('${store}','I01 synthetic');
   insert into public.owner_members(store_id,auth_user_id) values('${store}','${owner}');
   ${mode ? `update public.stores set table_entry_mode='${mode}'${mode==='QR_QUICK_WITH_LOCATION' ? `,table_entry_location_policy='{"latitude":10.75,"longitude":106.67,"radiusMeters":100,"maxAccuracyMeters":50}'::jsonb` : ''} where id='${store}';` : ''}
   insert into public.dining_tables(id,store_id,label) values('${table}','${store}','I01');
   insert into public.qr_codes(store_id,type,table_id,public_code) values('${store}','table','${table}','${qr}');
   insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at,pin_key_id,pin_generation,pin_issued_at)
    values('${session}','${store}','${table}','${verifier}',clock_timestamp()+interval '24 hours','test',1,clock_timestamp());
   insert into public.menu_categories(id,store_id,name) values('${category}','${store}','I01');
   insert into public.menu_items(id,store_id,category_id,name,price_vnd) values('${item}','${store}','${category}','Synthetic item',10000);
   insert into public.guest_browser_contexts(token_hash) values ${people.map(p => `('${p.browserHash}')`).join(',')};`);
  const verify = p => rpc('p2_pin_execute', 'verify', { ...p, qrCode: qr, sessionId: session, generation: 1, verifier });
  const grant = p => sql(`insert into public.guest_access(store_id,scope_id,token_hash,browser_context_hash,expires_at)
    values('${store}','${session}','${sha(`${p.grantProof}:${session}`)}','${p.browserHash}',clock_timestamp()+interval '6 hours')`);
  const command = () => ({ qrCode: qr, clientRequestId: randomUUID(), menuRevision: sql(`select menu_revision from public.stores where id='${store}'`), items: [{ menuItemId: item, variantId: null, quantity: 1, optionIds: [], note: null }], note: null });
  const create = (p, cmd = command()) => rpc('p3_order_execute', 'create', { ...p, command: cmd });
  const scope = { storeId: store, ownerId: owner, sessionId: session };
  const bill = () => rpc('p5_session_execute', 'owner_bill', scope).data;
  const current = () => JSON.parse(sql(`select to_jsonb(s) from public.table_sessions s where id='${session}'`));
  const countRows = () => JSON.parse(sql(`select jsonb_build_object('orders',(select count(*) from public.orders where store_id='${store}'), 'tickets',(select coalesce(sum(last_ticket),0) from public.ticket_counters where store_id='${store}'), 'outbox',(select count(*) from public.outbox_events where aggregate_id='${session}' or aggregate_id in(select id from public.orders where store_id='${store}')))`));
  return { store, table, session, owner, item, qr, verifier, people, verify, grant, command, create, scope, bill, current, countRows };
}

sql(`create database ${database}`, 'postgres');
try {
  // Infrastructure bootstrap mirrors existing migration tests. All business
  // functions/tables are loaded from repository SQL; Auth JWT HTTP is separate.
  sql('create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;');
  const migrations = readdirSync('supabase/migrations').filter(file => file.endsWith('.sql') && !file.includes('menu_images_bucket') && !file.includes('private_realtime_outbox')).sort();
  let legacySingle, legacyAmbiguous;
  for (const file of migrations) {
    if (file.includes('exclusive_table_session_i01')) {
      legacySingle = fixture(); legacySingle.people.forEach(legacySingle.grant); assert.ok(legacySingle.create(legacySingle.people[0]).data);
      legacyAmbiguous = fixture(); legacyAmbiguous.people.forEach(legacyAmbiguous.grant);
      assert.ok(legacyAmbiguous.create(legacyAmbiguous.people[0]).data); assert.ok(legacyAmbiguous.create(legacyAmbiguous.people[1]).data);
      // A drifted source body must not be overwritten; test the preflight in a rollback.
      const original = sql("select pg_get_functiondef('public.p5_session_execute(text,jsonb)'::regprocedure)");
      sql(original.replace('AS $function$', 'AS $function$\n-- TEST DRIFT'));
      assert.throws(() => sql(readFileSync(`supabase/migrations/${file}`, 'utf8')));
      assert.equal(sql("select exists(select 1 from information_schema.columns where table_schema='public' and table_name='table_sessions' and column_name='claimed_at')"), 'f');
      sql(original);
      assert.ok(sql(readFileSync(`supabase/migrations/${file}`, 'utf8').replace(/commit;\s*$/, 'rollback;')) === '');
      assert.equal(sql("select exists(select 1 from information_schema.columns where table_schema='public' and table_name='table_sessions' and column_name='claimed_at')"), 'f');
    }
    if (file.includes('qr_quick_exclusive_i02')) {
      const original=sql("select pg_get_functiondef('public.p5_session_execute(text,jsonb)'::regprocedure)");
      sql(original.replace('AS $function$', 'AS $function$\n-- I02 TEST DRIFT'));
      assert.throws(()=>sql(readFileSync(`supabase/migrations/${file}`,'utf8')));
      assert.equal(sql("select exists(select 1 from information_schema.columns where table_name='stores' and column_name='table_entry_mode')"),'f');
      sql(original);
      sql(readFileSync(`supabase/migrations/${file}`,'utf8').replace(/commit;\s*$/,'rollback;'));
      assert.equal(sql("select exists(select 1 from information_schema.columns where table_name='stores' and column_name='table_entry_mode')"),'f');
    }
    sql(readFileSync(`supabase/migrations/${file}`, 'utf8'));
  }
  evidence.migrations = migrations;
  evidence.excludedInfrastructureMigrations = ['20261024001900_menu_images_bucket.sql', '20261024002000_private_realtime_outbox.sql'];
  await test('owner policy defaults PIN; acknowledgement/auth/store/version/idempotency/audit; new sessions pin policy',()=>{
    const f=fixture(),other=fixture();
    const get=()=>rpc('p6_ordering_execute','get',f.scope).data;
    assert.equal(get().tableEntryMode,'PIN_REQUIRED');
    const input={...f.scope,requestId:randomUUID(),expectedVersion:get().version,tableEntryMode:'QR_QUICK',reason:'TET owner activation',acknowledgeRemoteQrRisk:true,acceptTakeaway:false};
    assert.equal(rpc('p6_ordering_execute','patch',{...input,acknowledgeRemoteQrRisk:false}).error,'VALIDATION_ERROR');
    assert.equal(rpc('p6_ordering_execute','patch',{...input,ownerId:other.owner}).error,'FORBIDDEN');
    assert.equal(rpc('p6_ordering_execute','get',{...f.scope,ownerId:other.owner}).error,'FORBIDDEN');
    const result=rpc('p6_ordering_execute','patch',input);assert.equal(result.data.tableEntryMode,'QR_QUICK');assert.equal(result.data.acceptTakeaway,false);
    assert.deepEqual(rpc('p6_ordering_execute','patch',input),result);
    assert.equal(rpc('p6_ordering_execute','patch',{...input,reason:'changed intent'}).error,'DUPLICATE_REQUEST_CONFLICT');
    assert.equal(rpc('p6_ordering_execute','patch',{...input,requestId:randomUUID()}).error,'INVALID_STATE_TRANSITION');
    assert.equal(get().tableEntryMode,'QR_QUICK');assert.equal(rpc('p6_ordering_execute','get',other.scope).data.tableEntryMode,'PIN_REQUIRED');
    assert.equal(f.current().effective_table_entry_mode,'PIN_REQUIRED');
    assert.equal(rpc('p2_execute','resolve',{...f.people[0],qrCode:f.qr}).data.requiresSessionCode,true);
    const newTable=randomUUID(),newSession=randomUUID();sql(`insert into public.dining_tables(id,store_id,label)values('${newTable}','${f.store}','NEW');insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at)values('${newSession}','${f.store}','${newTable}','${sha(randomUUID())}',clock_timestamp()+interval '24 hours')`);
    assert.equal(sql(`select effective_table_entry_mode from public.table_sessions where id='${newSession}'`),'QR_QUICK');
    assert.throws(()=>sql(`update public.table_sessions set effective_table_entry_mode='QR_QUICK' where id='${f.session}'`));
    assert.equal(sql(`select count(*) from public.table_entry_mode_audit where store_id='${f.store}' and actor_id='${f.owner}' and old_mode='PIN_REQUIRED' and new_mode='QR_QUICK' and acknowledged_remote_qr_risk`),'1');
    assert.equal(rpc('p6_ordering_execute','patch',{...f.scope,requestId:randomUUID(),expectedVersion:get().version,tableEntryMode:'PIN_REQUIRED',reason:'Disable quick new sessions'}).data.tableEntryMode,'PIN_REQUIRED');
    assert.equal(sql(`select effective_table_entry_mode from public.table_sessions where id='${newSession}'`),'QR_QUICK');
  });
  await test('Quick resolve/authorize issue attempt only, zero PIN, no private empty bill, holder refresh/add rounds and B isolation',()=>{
    const f=fixture(3,'QR_QUICK');const resolve=p=>rpc('p2_execute','resolve',{...p,qrCode:f.qr}).data;
    for(const p of f.people){const r=resolve(p);assert.equal(r.requiresSessionCode,false);assert.equal(r.canAttemptFirstOrder,true);assert.equal(r.isSessionHolder,false);assert.equal(r.canReadOwnOrders,false);assert.equal(r.entryAuthorized,true);assert.equal(r.effectiveTableEntryMode,'QR_QUICK');}
    assert.equal(f.current().claimed_by_guest_access_id,null);
    assert.equal(rpc('p5_session_execute','guest_bill',{...f.people[0],qrCode:f.qr}).error,'SESSION_REQUIRED');
    assert.equal(rpc('p2_execute','authorize',{...f.people[0],qrCode:f.qr}).data.canPlaceOrder,true);
    const order=f.create(f.people[0]);assert.ok(order.data);
    assert.equal(resolve(f.people[0]).isSessionHolder,true);assert.equal(resolve(f.people[0]).canReadOwnOrders,true);
    assert.ok(f.create(f.people[0]).data);
    const b=resolve(f.people[1]);assert.equal(b.orderingAccess,'table_in_use');assert.equal(b.session,null);assert.equal(b.canPlaceOrder,false);assert.equal(b.canReadOwnOrders,false);
    assert.equal(f.create(f.people[1]).error,'TABLE_IN_USE');assert.ok(f.verify(f.people[1]).data);assert.equal(f.create(f.people[1]).error,'TABLE_IN_USE');
    assert.ok(rpc('p2_menu_execute','public',{...f.people[1],qrCode:f.qr}).data.items.length);
    assert.equal(rpc('p3_order_execute','get',{...f.people[1],orderId:order.data.id}).error,'ORDER_NOT_FOUND');
    assert.equal(rpc('p5_session_execute','guest_bill',{...f.people[1],qrCode:f.qr}).error,'SESSION_REQUIRED');
    assert.equal(rpc('p5_session_execute','guest_receipt',{...f.people[1],sessionId:f.session}).error,'RECEIPT_ACCESS_DENIED');
  });
  await test('GPS assist validates server radius/accuracy; policy snapshot; no claim before valid order; holder needs no repeated GPS',()=>{
    const f=fixture(2,'QR_QUICK_WITH_LOCATION'),p=f.people[0],input={...p,qrCode:f.qr};
    const r=rpc('p2_execute','resolve',input).data;assert.equal(r.requiresSessionCode,false);assert.equal(r.locationRequired,true);assert.equal(r.canPlaceOrder,false);
    assert.equal(rpc('p2_execute','authorize',input).error,'LOCATION_REQUIRED');
    assert.equal(rpc('p2_execute','authorize',{...input,location:{latitude:10.75,longitude:106.67,accuracyMeters:100}}).error,'LOCATION_ACCURACY_INSUFFICIENT');
    assert.equal(rpc('p2_execute','authorize',{...input,location:{latitude:11,longitude:106,accuracyMeters:10}}).error,'LOCATION_OUTSIDE_ALLOWED_AREA');
    assert.equal(rpc('p2_execute','authorize',{...input,location:{latitude:1000,longitude:106,accuracyMeters:10}}).error,'VALIDATION_ERROR');
    sql(`update public.stores set table_entry_mode='PIN_REQUIRED',table_entry_location_policy=null where id='${f.store}'`);
    assert.equal(rpc('p2_execute','authorize',{...input,location:{latitude:10.75,longitude:106.67,accuracyMeters:10}}).data.canAttemptFirstOrder,true);
    assert.equal(f.current().claimed_by_guest_access_id,null);assert.ok(f.create(p).data);
    assert.equal(rpc('p2_execute','resolve',input).data.isSessionHolder,true);assert.ok(f.create(p).data);
  });
  await test('emergency admission stops resolve issuance and holder orders immediately without losing bill; grants never renew',()=>{
    const f=fixture(3,'QR_QUICK');rpc('p2_execute','resolve',{...f.people[0],qrCode:f.qr});assert.ok(f.create(f.people[0]).data);
    const view=rpc('p6_ordering_execute','get',f.scope).data;
    assert.equal(rpc('p6_ordering_execute','patch',{...f.scope,requestId:randomUUID(),expectedVersion:view.version,acceptDineIn:false}).data.acceptDineIn,false);
    assert.equal(f.create(f.people[0]).error,'STORE_NOT_ACCEPTING_ORDERS');
    assert.equal(rpc('p2_execute','authorize',{...f.people[1],qrCode:f.qr}).error,'STORE_NOT_ACCEPTING_ORDERS');
    const r=rpc('p2_execute','resolve',{...f.people[1],qrCode:f.qr}).data;assert.equal(r.entryAuthorized,false);assert.equal(r.canPlaceOrder,false);
    assert.equal(rpc('p5_session_execute','guest_bill',{...f.people[0],qrCode:f.qr}).data.orders.length,1);
    sql(`update public.stores set accept_dine_in=true where id='${f.store}';update public.guest_access set expires_at=clock_timestamp()-interval '1 second' where scope_id='${f.session}'`);
    assert.equal(rpc('p2_execute','resolve',{...f.people[0],qrCode:f.qr}).data.orderingAccess,'grant_expired');
    assert.equal(rpc('p2_execute','authorize',{...f.people[0],qrCode:f.qr}).error,'GUEST_GRANT_EXPIRED');
    assert.equal(f.create(f.people[0]).error,'GUEST_GRANT_EXPIRED');assert.ok(f.current().claimed_by_guest_access_id);
  });
  await test('multiple Quick tables concurrently accept one winner each; bounded latency/no deadlock',async()=>{
    const fixtures=Array.from({length:5},()=>fixture(2,'QR_QUICK'));for(const f of fixtures)for(const p of f.people)assert.ok(rpc('p2_execute','resolve',{...p,qrCode:f.qr}).data);
    const started=Date.now();const results=await Promise.all(fixtures.map(async f=>Promise.all(f.people.map(p=>asyncSql(rpcQuery('p3_order_execute','create',{...p,command:f.command()})).then(JSON.parse)))));
    for(let i=0;i<results.length;i++){assert.equal(results[i].filter(r=>r.data).length,1);assert.equal(results[i].filter(r=>r.error==='TABLE_IN_USE').length,1);assert.equal(fixtures[i].countRows().orders,1);}
    evidence.multitableLatencyMs=Date.now()-started;assert.ok(evidence.multitableLatencyMs<30000);
  });
  await test('migration drift abort/rollback; secure legacy single-holder backfill; ambiguous legacy quarantined', () => {
    assert.equal(legacySingle.current().claim_recovery_required, false); assert.ok(legacySingle.current().claimed_by_guest_access_id);
    assert.equal(legacySingle.create(legacySingle.people[1]).error, 'TABLE_IN_USE');
    assert.equal(legacyAmbiguous.current().claim_recovery_required, true); assert.equal(legacyAmbiguous.current().claimed_by_guest_access_id, null);
    for (const p of legacyAmbiguous.people) {
      assert.equal(legacyAmbiguous.create(p).error, 'TABLE_IN_USE');
      assert.ok(rpc('p5_session_execute', 'guest_bill', { ...p, qrCode: legacyAmbiguous.qr }).error);
    }
  });
  await test('A/B QR + PIN + public menu never claim', () => {
    const f = fixture();
    for (const p of f.people) {
      assert.equal(rpc('p2_execute', 'resolve', { ...p, qrCode: f.qr }).data.canPlaceOrder, false);
      assert.equal(f.verify(p).data.orderingAccess, 'eligible_unclaimed');
      assert.ok(rpc('p2_menu_execute', 'public', { ...p, qrCode: f.qr }).data);
    }
    assert.equal(f.current().claimed_by_guest_access_id, null); assert.equal(f.countRows().orders, 0);
  });
  await test('invalid menu/stale revision/empty cart/admission create no claim, ticket or outbox', () => {
    const f = fixture(); f.people.forEach(f.grant); const before = f.countRows();
    for (const patch of [{ items: [] }, { menuRevision: 'invalid' }, { items: [{ menuItemId: randomUUID(), quantity: 1, optionIds: [], note: null }] }]) assert.ok(f.create(f.people[0], { ...f.command(), ...patch }).error);
    sql(`update public.stores set accept_dine_in=false where id='${f.store}'`);
    assert.equal(f.create(f.people[0]).error, 'STORE_NOT_ACCEPTING_ORDERS');
    assert.equal(f.current().claimed_by_guest_access_id, null); assert.deepEqual(f.countRows(), before);
    sql(`update public.stores set accept_dine_in=true where id='${f.store}'`); assert.ok(f.create(f.people[1]).data);
  });
  await test('holder reload/additional rounds, private order/bill, idempotency and attacker replay', async () => {
    const f = fixture(); f.people.forEach(f.grant); const cmd = f.command(), winner = f.create(f.people[0], cmd); assert.ok(winner.data);
    const duplicates = await Promise.all(Array.from({ length: 20 }, () => asyncSql(rpcQuery('p3_order_execute', 'create', { ...f.people[0], command: cmd }))));
    duplicates.forEach(value => assert.equal(JSON.parse(value).data.id, winner.data.id)); assert.equal(f.countRows().orders, 1);
    assert.equal(f.create(f.people[1]).error, 'TABLE_IN_USE'); assert.equal(f.create(f.people[1], cmd).error, 'FORBIDDEN');
    assert.equal(rpc('p3_order_execute', 'get', { ...f.people[1], orderId: winner.data.id }).error, 'ORDER_NOT_FOUND');
    assert.equal(rpc('p3_order_execute', 'get', { ...f.people[0], orderId: winner.data.id }).data.id, winner.data.id);
    assert.ok(rpc('p5_session_execute', 'guest_bill', { ...f.people[1], qrCode: f.qr }).error);
    assert.equal(rpc('p5_session_execute', 'guest_bill', { ...f.people[0], qrCode: f.qr }).data.totalVnd, 10000);
    assert.equal(rpc('p2_execute', 'resolve', { ...f.people[0], qrCode: f.qr }).data.orderingAccess, 'claimed_by_me');
    assert.equal(rpc('p2_execute', 'resolve', { ...f.people[1], qrCode: f.qr }).data.orderingAccess, 'table_in_use');
    assert.ok(f.create(f.people[0]).data); assert.ok(f.create(f.people[0]).data); assert.equal(f.countRows().orders, 3);
    const ownerClaims = rpc('p2_execute', 'owner_claims', f.scope);
    assert.equal(ownerClaims.data[f.table].claimed, true);
    assert.equal(JSON.stringify(ownerClaims).includes(f.people[0].browserHash), false);
    assert.equal(rpc('p2_execute', 'owner_claims', { ...f.scope, ownerId: randomUUID() }).error, 'FORBIDDEN');
  });
  for (const size of [2, 5, 10, 20]) await test(`${size} QR Quick principals race: one order/holder/ticket, loser has no outbox`, async () => {
    const f = fixture(size, 'QR_QUICK'); f.people.forEach(p => assert.equal(rpc('p2_execute','resolve',{...p,qrCode:f.qr}).data.canPlaceOrder,true)); const commands = f.people.map(() => f.command());
    let index = 0; const results = [];
    await Promise.all(Array.from({ length: 12 }, async () => { for (;;) { const i = index++; if (i >= size) break; results.push(JSON.parse(await asyncSql(rpcQuery('p3_order_execute', 'create', { ...f.people[i], command: commands[i] })))); } }));
    assert.equal(results.filter(r => r.data).length, 1); assert.equal(results.filter(r => r.error === 'TABLE_IN_USE').length, size - 1);
    assert.equal(f.current().claim_version, 1); assert.deepEqual(f.countRows(), { orders: 1, tickets: 1, outbox: 3 });
  });
  await test('forced DB failure rolls back claim/order/FIFO/outbox', () => {
    const f = fixture(); f.people.forEach(f.grant); const before = f.countRows();
    sql(`create function public.i01_test_fault() returns trigger language plpgsql as $$begin if new.store_id='${f.store}'::uuid then raise exception 'TEST rollback';end if;return new;end;$$;create trigger i01_test_fault after insert on public.order_requests for each row execute function public.i01_test_fault();`);
    assert.throws(() => f.create(f.people[0])); assert.equal(f.current().claimed_by_guest_access_id, null); assert.deepEqual(f.countRows(), before);
    sql('drop trigger i01_test_fault on public.order_requests;drop function public.i01_test_fault()'); assert.ok(f.create(f.people[1]).data);
  });
  await test('checkout freezes new intents but permits winner replay; cancel reopens same holder', () => {
    const f = fixture(); f.people.forEach(f.grant); const cmd = f.command(); assert.ok(f.create(f.people[0], cmd).data);
    const b = f.bill(); const checkout = rpc('p5_session_execute', 'begin_checkout', { ...f.scope, requestId: randomUUID(), expectedVersion: b.session.version, expectedBillVersion: b.billVersion }); assert.ok(checkout.data);
    assert.equal(f.create(f.people[0]).error, 'SESSION_CHECKOUT_PENDING'); assert.ok(f.create(f.people[0], cmd).data);
    assert.ok(rpc('p5_session_execute', 'cancel_checkout', { ...f.scope, requestId: randomUUID(), expectedVersion: checkout.data.bill.session.version }).data);
    assert.ok(f.create(f.people[0]).data); assert.equal(f.create(f.people[1]).error, 'TABLE_IN_USE');
  });
  await test('order versus checkout real concurrent race preserves every committed bill item', async () => {
    for (let iteration = 0; iteration < 10; iteration++) {
      const f = fixture(); f.people.forEach(f.grant); assert.ok(f.create(f.people[0]).data);
      const b = f.bill();
      const tasks = [rpcQuery('p3_order_execute', 'create', { ...f.people[0], command: f.command() }),
        rpcQuery('p5_session_execute', 'begin_checkout', { ...f.scope, requestId: randomUUID(), expectedVersion: b.session.version, expectedBillVersion: b.billVersion })];
      if (iteration % 2) tasks.reverse();
      const values = (await Promise.all(tasks.map(asyncSql))).map(JSON.parse);
      const [order, checkout] = iteration % 2 ? values.reverse() : values;
      if (order.data) {
        assert.equal(checkout.error, 'BILL_CHANGED'); assert.equal(f.current().status, 'open'); assert.equal(f.bill().totalVnd, 20000);
      } else {
        assert.equal(order.error, 'SESSION_CHECKOUT_PENDING'); assert.ok(checkout.data); assert.equal(f.bill().totalVnd, 10000);
      }
      assert.equal(f.bill().totalVnd, f.countRows().orders * 10000);
    }
  });
  await test('expired/revoked holder grant never reassigns; browser expiry is authoritative', () => {
    const f = fixture(); f.people.forEach(f.grant); assert.ok(f.create(f.people[0]).data); const holder = f.current().claimed_by_guest_access_id;
    sql(`update public.guest_access set expires_at=clock_timestamp()-interval '1 second' where id='${holder}'`);
    assert.equal(f.create(f.people[0]).error, 'GUEST_GRANT_EXPIRED'); assert.equal(f.create(f.people[1]).error, 'TABLE_IN_USE');
    assert.equal(f.current().claimed_by_guest_access_id, holder);
    sql(`update public.guest_browser_contexts set expires_at=clock_timestamp()-interval '1 second' where token_hash='${f.people[0].browserHash}'`);
    assert.equal(f.create(f.people[0]).error, 'UNAUTHORIZED');
  });
  await test('owner recovery consumes scoped challenge, revokes old holder and audits; wrong-store/replay rejected', () => {
    const f = fixture(); f.people.forEach(f.grant); assert.ok(f.create(f.people[0]).data);
    const challengeHash = sha(randomUUID()); assert.ok(rpc('i01_recovery_execute', 'challenge', { ...f.people[1], qrCode: f.qr, challengeHash }).data);
    const input = { ...f.scope, challengeHash, requestId: randomUUID(), expectedVersion: f.current().version, reason: 'Verified synthetic receiver at table', confirm: true };
    assert.equal(rpc('i01_recovery_execute', 'recover', { ...input, ownerId: randomUUID() }).error, 'FORBIDDEN');
    const foreign = fixture();
    assert.equal(rpc('i01_recovery_execute', 'recover', { ...input, ownerId: foreign.owner }).error, 'FORBIDDEN');
    const result = rpc('i01_recovery_execute', 'recover', input); assert.ok(result.data); assert.deepEqual(rpc('i01_recovery_execute', 'recover', input), result);
    assert.equal(f.create(f.people[0]).error, 'GUEST_GRANT_EXPIRED'); assert.ok(f.create(f.people[1]).data);
    assert.ok(f.verify(f.people[0]).error); assert.equal(f.create(f.people[0]).error, 'GUEST_GRANT_EXPIRED');
    assert.equal(rpc('i01_recovery_execute', 'recover', { ...input, requestId: randomUUID(), expectedVersion: f.current().version }).error, 'INVALID_STATE_TRANSITION');
    assert.equal(sql(`select count(*) from public.table_session_recovery_audit where session_id='${f.session}'`), '1');
  });
  await test('Takeaway QR admits two independent buyers while dine-in claim stays empty', () => {
    const f = fixture(), takeawayQr = randomUUID();
    sql(`insert into public.qr_codes(store_id,type,public_code) values('${f.store}','takeaway','${takeawayQr}')`);
    const inputs = f.people.map(p => ({ ...p, configuredStoreId: f.store, channelHash: sha('TEST ONLY'), accountNumber: '12345678', command: { ...f.command(), qrCode: takeawayQr } }));
    const responses = inputs.map(input => JSON.parse(sql(`set role service_role;select public.p4_checkout(${quote(JSON.stringify(input))}::jsonb)`)));
    assert.ok(responses.every(r => r.data?.status === 'pending_payment')); assert.notEqual(responses[0].data.id, responses[1].data.id);
    assert.equal(f.current().claimed_by_guest_access_id, null); assert.equal(f.countRows().tickets, 0);
    assert.equal(sql(`select count(*) from public.payment_intents where store_id='${f.store}' and status='pending'`), '2');
  });
  await test('failed ownership claims are rate-limited without payload disclosure', () => {
    const f = fixture(); f.people.forEach(f.grant); assert.ok(f.create(f.people[0]).data);
    let result; for (let n = 0; n < 21; n++) result = f.create(f.people[1]);
    assert.equal(result.error, 'RATE_LIMITED'); assert.ok(result.retryAfterSeconds > 0); assert.equal(result.data, undefined);
    assert.equal(f.countRows().orders, 1);
  });
  await test('settlement/receipt real RPC avoids 42703; receipt only holder; reopen has new ownership', () => {
    const f = fixture(); f.people.forEach(f.grant); assert.ok(f.create(f.people[0]).data);
    // Test-only fulfillment fixture: production performs owner claim/ready/complete.
    sql(`update public.orders set status='preparing' where table_session_id='${f.session}';update public.orders set status='ready' where table_session_id='${f.session}';update public.orders set status='completed' where table_session_id='${f.session}'`);
    const b = f.bill(), c = rpc('p5_session_execute', 'begin_checkout', { ...f.scope, requestId: randomUUID(), expectedVersion: b.session.version, expectedBillVersion: b.billVersion }); assert.ok(c.data);
    const settled = rpc('p5_session_execute', 'confirm_received', { ...f.scope, requestId: randomUUID(), expectedVersion: c.data.bill.session.version, expectedBillVersion: c.data.bill.billVersion, paymentMethod: 'cash', receivedConfirmed: true }); assert.ok(settled.data);
    assert.equal(settled.data.bill.session.status,'checkout_pending');
    assert.equal(f.create(f.people[0]).error,'SESSION_CHECKOUT_PENDING');
    assert.equal(f.create(f.people[1]).error,'TABLE_IN_USE');
    assert.equal(rpc('p5_session_execute','guest_receipt',{...f.people[0],sessionId:f.session}).error,'RECEIPT_NOT_READY');
    assert.throws(()=>sql(`insert into public.table_sessions(store_id,table_id,code_hash,code_expires_at) values('${f.store}','${f.table}','${sha(randomUUID())}',clock_timestamp()+interval '24 hours')`));
    const closeCmd={...f.scope,requestId:randomUUID(),expectedVersion:settled.data.bill.session.version,confirm:true};
    const closed=rpc('p5_session_execute','close',closeCmd); assert.equal(closed.data.bill.session.status,'closed');
    assert.deepEqual(rpc('p5_session_execute','close',closeCmd),closed);
    assert.equal(rpc('p5_session_execute','close',{...closeCmd,confirm:false}).error,'VALIDATION_ERROR');
    assert.equal(rpc('p5_session_execute', 'guest_bill', { ...f.people[0], qrCode: f.qr }).data.kind, 'paid_receipt');
    assert.equal(rpc('p5_session_execute', 'guest_receipt', { ...f.people[0], sessionId: f.session }).data.kind, 'paid_receipt');
    assert.equal(rpc('p5_session_execute', 'guest_receipt', { ...f.people[1], sessionId: f.session }).error, 'RECEIPT_ACCESS_DENIED');
    assert.equal(f.create(f.people[0]).error, 'SESSION_EXPIRED');
    const next = randomUUID(); sql(`insert into public.table_sessions(id,store_id,table_id,code_hash,code_expires_at) values('${next}','${f.store}','${f.table}','${sha(randomUUID())}',clock_timestamp()+interval '24 hours')`);
    assert.equal(f.create(f.people[0]).error, 'SESSION_REQUIRED');
    assert.equal(sql(`select claimed_by_guest_access_id is null from public.table_sessions where id='${next}'`), 't');
    sql(`update public.session_receipt_access set expires_at=clock_timestamp()-interval '1 second' where table_session_id='${f.session}'`);
    assert.equal(rpc('p5_session_execute', 'guest_receipt', { ...f.people[0], sessionId: f.session }).error, 'RECEIPT_EXPIRED');
    sql(`update public.session_receipt_access set revoked_at=clock_timestamp() where table_session_id='${f.session}'`);
    assert.equal(rpc('p5_session_execute', 'guest_receipt', { ...f.people[0], sessionId: f.session }).error, 'RECEIPT_ACCESS_DENIED');
  });
  await test('RLS/ACL, cross-session FK and active-session uniqueness remain enforced', () => {
    const f = fixture(), other = fixture(); f.people.forEach(f.grant); other.people.forEach(other.grant);
    assert.equal(f.create(other.people[0]).error, 'SESSION_REQUIRED');
    assert.throws(() => sql(`update public.table_sessions set claimed_by_guest_access_id=(select id from public.guest_access where scope_id='${other.session}' limit 1),claimed_at=clock_timestamp(),claim_version=1 where id='${f.session}'`));
    assert.throws(() => sql(`insert into public.table_sessions(store_id,table_id,code_hash,code_expires_at) values('${f.store}','${f.table}','${sha(randomUUID())}',clock_timestamp()+interval '24 hours')`));
    for (const table of ['table_session_recovery_challenges', 'table_session_recovery_audit']) assert.equal(sql(`select relrowsecurity,has_table_privilege('anon','public.${table}','select'),has_table_privilege('authenticated','public.${table}','insert') from pg_class where oid='public.${table}'::regclass`), 't|f|f');
    for (const fn of ['p3_order_execute(text,jsonb)', 'p5_session_execute(text,jsonb)', 'i01_recovery_execute(text,jsonb)']) assert.equal(sql(`select has_function_privilege('anon','public.${fn}','execute'),has_function_privilege('authenticated','public.${fn}','execute')`), 'f|f');
    // CHECK initialization needs this pure helper even for name-only updates.
    assert.equal(sql(`set role authenticated;select public.i02_valid_location_policy('{"latitude":10,"longitude":106,"radiusMeters":100,"maxAccuracyMeters":50}'::jsonb)`), 't');
    for (const fn of ['p2_execute(text,jsonb)', 'p6_ordering_execute(text,jsonb)', 'i02_entry_resolve(text,jsonb)', 'i02_close_session(jsonb)']) assert.equal(sql(`select has_function_privilege('anon','public.${fn}','execute'),has_function_privilege('authenticated','public.${fn}','execute')`), 'f|f');
    assert.equal(sql(`select has_column_privilege('authenticated','public.stores','table_entry_mode','update'),has_column_privilege('authenticated','public.stores','table_entry_location_policy','update')`), 'f|f');
  });
  evidence.exitCode = 0;
} catch (error) { evidence.exitCode = 1; console.error(error.message); process.exitCode = 1;
} finally {
  sql(`drop database ${database} with(force)`, 'postgres'); evidence.finishedAt = new Date().toISOString();
  mkdirSync('docs/reports/evidence', { recursive: true }); writeFileSync('docs/reports/evidence/TET_QR_QUICK_EXCLUSIVE_I02_RUNTIME.json', JSON.stringify(evidence, null, 2));
}
