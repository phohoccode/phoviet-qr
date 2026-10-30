import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
const [tag,...args]=process.argv.slice(2);
if(!tag||!args.length||!/^[a-z0-9-]+$/.test(tag))throw Error('Usage: p01-run tag node-script args');
const startedAt=new Date().toISOString();
const run=spawnSync(process.execPath,args,{encoding:'utf8',maxBuffer:32*1024*1024,env:process.env,windowsHide:true});
let output=(run.stdout??'')+(run.stderr??'');
try {const s=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true}));for(const k of ['SERVICE_ROLE_KEY','ANON_KEY','PUBLISHABLE_KEY','SECRET_KEY','JWT_SECRET'])if(s[k])output=output.replaceAll(s[k],'[REDACTED]');}catch{}
output=output.replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[REDACTED_JWT]');
const result={tag,command:[process.execPath,...args],startedAt,completedAt:new Date().toISOString(),host:hostname(),fixtureScope:tag.startsWith('public-deployment-')?'read-only public HTTPS; no credentials, hosted mutation or provider delivery':tag.startsWith('live-provider-')?'ephemeral browser profiles and VAPID keys with real provider; no owner/DB/production association':'disposable local fixtures only; no hosted/provider delivery claim',exitCode:run.status,signal:run.signal,error:run.error?.message,output};
mkdirSync('docs/reports/evidence',{recursive:true});const file=`docs/reports/evidence/WEB_PUSH_P01_${tag}_${startedAt.replaceAll(/[:.]/g,'-')}.json`;
writeFileSync(file,JSON.stringify(result,null,2),{flag:'wx'});process.stdout.write(output.slice(-20000)+`\nEvidence: ${file}\n`);process.exitCode=run.status??1;
