import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import {DatabaseSync} from 'node:sqlite';
const cwd=fileURLToPath(new URL('../',import.meta.url));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const midnight=d=>Date.parse(`${d}T00:00:00+04:00`);
const addDays=(d,n)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(midnight(d)+n*86400000));
async function http(root,route,{method='GET',data,cookie}={}){const r=await fetch(root+'/api'+route,{method,headers:{...(data?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};}
test('v7.11 sparse session-day picker is backed by explicit, validated event dates',async t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v711-'));
 const listener=net.createServer();await new Promise(ok=>listener.listen(0,'127.0.0.1',ok));const port=listener.address().port;listener.close();const root='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server.mjs'],{cwd,env:{...process.env,FINDAUA_DATA_DIR:folder,PORT:String(port),FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 t.after(()=>{server.kill();fs.rmSync(folder,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 let stderr='';server.stderr.on('data',b=>stderr+=b);
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('server timeout '+stderr)),15000);server.stdout.on('data',b=>{if(b.toString().includes('FindAUA running')){clearTimeout(timeout);resolve();}});server.on('exit',c=>reject(new Error('server exited '+c+' '+stderr)));});
 const register=await http(root,'/auth/register',{method:'POST',data:{name:'Selected Calendar Tester',email:'calendar_tester@edu.aua.am',password:'LongEnoughPassword123!'}});assert.equal(register.status,201);const cookie=register.cookie;
 // Always select three future days within the same year.
 const yearEnd=today().slice(0,4)+'-12-31';const options=[2,3,7].map(n=>addDays(today(),n)).filter(d=>d<=yearEnd);
 const first=options[0],last=options.at(-1);
 if(options.length<3)return; // Calendar cannot pick a date in the following year.
 const base={title:'Nonconsecutive study sessions',category:'Study',description:'Selected days only',location:'Library',capacity:0,joinPolicy:'open',startAt:new Date(`${first}T15:00:00+04:00`).toISOString(),endAt:new Date(`${last}T16:00:00+04:00`).toISOString(),scheduleDates:options};
 await t.test('creates exactly the chosen days; retains one event and one attendee list',async()=>{
  const r=await http(root,'/events',{method:'POST',data:base,cookie});assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.event.dailyRepeat,true);assert.deepEqual(r.body.event.scheduleDates,options);assert.equal(r.body.event.memberCount,1);
  const db=new DatabaseSync(path.join(folder,'findaua.sqlite'));assert.deepEqual(db.prepare('SELECT day FROM event_session_days ORDER BY day').all().map(r=>r.day),options);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n,1);db.close();
  const p=await http(root,'/public/events');assert.equal(p.status,200);assert.equal(p.body.events[0].scheduleDates.length,3);
  const tomorrow=await http(root,'/public/events?date=tomorrow');assert.equal(tomorrow.status,200);assert.equal(tomorrow.body.events.filter(e=>e.title==='Nonconsecutive study sessions').length,0);
  const threeDays=await http(root,'/public/events?date=week');assert.equal(threeDays.status,200);assert.ok(threeDays.body.events.some(e=>e.title==='Nonconsecutive study sessions'));
 });
 await t.test('rejects extra days, duplicate days, mismatched last date and invalid calendars',async()=>{
  const bad=[
   {...base,scheduleDates:[first,options[1]]},
   {...base,scheduleDates:[first,first,last]},
   {...base,scheduleDates:[first,addDays(today(),5)]},
   {...base,scheduleDates:['2026-99-99',...options]},
   {...base,scheduleDates:options,dailyUntil:last}
  ];
  for(const sample of bad){const r=await http(root,'/events',{method:'POST',data:sample,cookie});assert.equal(r.status,400,JSON.stringify(r.body));}
 });
 await t.test('can edit an event before its first session and replace the selected days',async()=>{
  const p=await http(root,'/events',{cookie});const id=p.body.events[0].id;
  const newDays=[first,addDays(today(),6)].sort();const revised={...base,endAt:new Date(`${newDays.at(-1)}T16:00:00+04:00`).toISOString(),scheduleDates:newDays};
  const r=await http(root,`/events/${id}`,{method:'PATCH',data:revised,cookie});assert.equal(r.status,200,JSON.stringify(r.body));assert.deepEqual(r.body.event.scheduleDates,newDays);
  const db=new DatabaseSync(path.join(folder,'findaua.sqlite'));assert.deepEqual(db.prepare('SELECT day FROM event_session_days WHERE event_id=? ORDER BY day').all(id).map(r=>r.day),newDays);db.close();
 });
 await t.test('Social events no longer require social activity type',async()=>{
  const social=await http(root,'/events',{method:'POST',cookie,data:{...base,category:'Social',title:'Social gathering without activity type',socialActivity:undefined}});assert.equal(social.status,201,JSON.stringify(social.body));assert.equal(social.body.event.socialActivity,'');
 });
 await t.test('public API rejects impossible calendar date without 500',async()=>{
  const response=await http(root,'/events',{method:'POST',cookie,data:{...base,scheduleDates:['2026-02-30',...options]}});assert.equal(response.status,400,JSON.stringify(response.body));
 });
});
