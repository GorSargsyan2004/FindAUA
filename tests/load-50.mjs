// Isolated capacity smoke test: 200 registrations, 50 active authenticated students,
// group messaging and 50 photos on a local disposable database.
// Run: node tests/load-50.mjs (NOT against the public site).
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {futureNoon} from './future-clock.mjs';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=mkdtempSync(path.join(tmpdir(),'findaua-scale-'));
async function openPort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const port=await openPort(),base=`http://127.0.0.1:${port}/api`;
const child=spawn(process.execPath,['server.mjs'],{cwd:project,env:{...process.env,PORT:String(port),FINDAUA_HOST:'127.0.0.1',FINDAUA_DATA_DIR:dir,FINDAUA_SIGNUP_MODE:'format-only',NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
let stderr='';child.stderr.on('data',d=>stderr+=String(d));
const timings=[];
const users=[];
const t0=Date.now();
async function request(uri,{method='GET',body,cookie}={}){
 const started=performance.now();
 const r=await fetch(base+uri,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:body!==undefined?JSON.stringify(body):undefined,signal:AbortSignal.timeout(40000)});
 const data=await r.json().catch(()=>null);
 timings.push({route:uri.split('/').slice(0,4).join('/'),ms:performance.now()-started,status:r.status});
 return {code:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
function assertResponse(res,expected,label){if(res.code!==expected)throw new Error(`${label}: HTTP ${res.code} expected ${expected}: ${JSON.stringify(res.data)}`);return res;}
const percentile=(xs,p)=>{if(!xs.length)return 0;const sorted=xs.slice().sort((a,b)=>a-b);return Math.round(sorted[Math.ceil(p*sorted.length)-1]);};
function stageSummary(label,items){console.log(`${label}: ${items.length} requests, p50 ${percentile(items.map(x=>x.ms),.5)}ms, p95 ${percentile(items.map(x=>x.ms),.95)}ms, max ${Math.round(Math.max(...items.map(x=>x.ms)))}ms`);}
async function stage(label,work){const before=timings.length;await work();const t=timings.slice(before);stageSummary(label,t);}
try{
 await new Promise((resolve,reject)=>{const stop=setTimeout(()=>reject(new Error('Server start timeout '+stderr)),10000);child.stdout.on('data',x=>{if(String(x).includes('FindAUA running')){clearTimeout(stop);resolve();}});child.once('error',reject);});
 await stage('200 account registrations, batches of 20',async()=>{
  for(let batch=0;batch<200;batch+=20){
   const outcomes=await Promise.all(Array.from({length:20},(_,i)=>{
    const n=batch+i;
    return request('/auth/register',{method:'POST',body:{name:'Student '+n,email:`scaleuser${n}_test@edu.aua.am`,password:'FindAUA-Scale-2026!'}}).then(x=>({n,x}));
   }));
   for(const {n,x} of outcomes){assertResponse(x,201,'register '+n);users[n]={cookie:x.cookie,id:null};}
  }
 });
 await stage('50 simultaneous logins',async()=>{
  const out=await Promise.all(Array.from({length:50},(_,i)=>request('/auth/login',{method:'POST',body:{email:`scaleuser${i}_test@edu.aua.am`,password:'FindAUA-Scale-2026!'}})));
  out.forEach((x,i)=>{assertResponse(x,200,'login '+i);users[i].cookie=x.cookie;});
 });
 const me=await request('/session',{cookie:users[0].cookie});users[0].id=me.data.user.id;
 const begin=futureNoon(2);
 const created=assertResponse(await request('/events',{method:'POST',cookie:users[0].cookie,body:{title:'Load Test Study Session',category:'Study',description:'Study and group work',location:'AUA Library',startAt:new Date(begin).toISOString(),endAt:new Date(begin+3600000).toISOString(),capacity:0,joinPolicy:'open'}}),201,'create study event');
 const eid=created.data.event.id;
 await stage('49 concurrent event joins',async()=>{
  const out=await Promise.all(users.slice(1,50).map(user=>request(`/events/${eid}/join`,{method:'POST',cookie:user.cookie,body:{}})));
  out.forEach((x,i)=>assertResponse(x,200,'join '+i));
 });
 await stage('50 concurrent event messages',async()=>{
  const out=await Promise.all(users.slice(0,50).map((user,i)=>request(`/events/${eid}/messages`,{method:'POST',cookie:user.cookie,body:{body:`Hello everyone, message ${i}`}})));
  out.forEach((x,i)=>assertResponse(x,201,'message '+i));
 });
 await stage('50 simultaneous member feed + chat reads',async()=>{
  const out=await Promise.all(users.slice(0,50).flatMap(user=>[
    request('/events',{cookie:user.cookie}),request(`/events/${eid}/messages`,{cookie:user.cookie})
  ]));
  out.forEach((x,i)=>assertResponse(x,200,'feed/chat '+i));
 });
 // Backdate the event for the photo eligibility rule; all joined members remain eligible.
 const sqlite=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 sqlite.prepare('UPDATE events SET start_at=?,end_at=? WHERE id=?').run(Date.now()-7200000,Date.now()-3600000,eid);
 sqlite.close();
 const fixture=readFileSync(path.join(project,'tests/load-photo-fixture.jpg'));
 const image='data:image/jpeg;base64,'+fixture.toString('base64');
 await stage('50 simultaneous photo uploads',async()=>{
  const out=await Promise.all(users.slice(0,50).map((user,i)=>request('/moments',{method:'POST',cookie:user.cookie,body:{eventId:eid,caption:`Study memories ${i}`,consent:true,publicConsent:true,image}})));
  out.forEach((x,i)=>assertResponse(x,201,'upload '+i));
 });
 await stage('50 simultaneous notification and photo gallery reads',async()=>{
  const out=await Promise.all(users.slice(0,50).flatMap(user=>[
    request('/notifications',{cookie:user.cookie}),request('/moments',{cookie:user.cookie})
  ]));
  out.forEach((x,i)=>assertResponse(x,200,'notifications/moments '+i));
 });
 await stage('150 simultaneous guest discovery requests on one IP',async()=>{
  const out=await Promise.all(Array.from({length:150},()=>request('/public/events')));
  out.forEach((x,i)=>assertResponse(x,200,'guest fetch '+i));
 });
 const publicResult=assertResponse(await request('/public/moments'),200,'public moments');
 if(publicResult.data.moments.length!==50)throw new Error('Expected 50 moments, got '+publicResult.data.moments.length);
 const size=process.platform==='linux'?readFileSync(`/proc/${child.pid}/status`,'utf8').match(/^VmRSS:\s+(\d+)\s+kB/m)?.[1]:null;
 console.log('PASS: 200 registered, 50 active, 50 chats, 50 photo uploads, 150 public reads; total '+Math.round((Date.now()-t0)/1000)+'s'+(size?', server resident memory '+Math.round(Number(size)/1024)+' MiB':''));
} catch(e){console.error('LOAD TEST FAILED:',e?.stack||e,stderr);process.exitCode=1;}
finally{child.kill('SIGTERM');await new Promise(r=>{if(child.exitCode!==null||child.signalCode!==null)return r();child.once('exit',r);setTimeout(r,1500).unref();});rmSync(dir,{recursive:true,force:true});}
