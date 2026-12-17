import {fileURLToPath} from 'node:url';
import {futureNoon} from './future-clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';

const cwd=fileURLToPath(new URL('../',import.meta.url));
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v710-'));
let server,root,host,member;
const day=86400000;
const armenianDay=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const nextQuarter=(hours)=>Math.ceil((Date.now()+hours*3600000)/900000)*900000;
async function api(url,{method='GET',data,cookie}={}){
 const response=await fetch(root+'/api'+url,{method,headers:{...(data===undefined?{}:{'content-type':'application/json'}),...(cookie?{cookie}:{})},body:data===undefined?undefined:JSON.stringify(data)});
 return {status:response.status,body:await response.json(),cookie:(response.headers.get('set-cookie')||'').split(';')[0]};
}
async function signup(name,email){
 const r=await api('/auth/register',{method:'POST',data:{name,email,password:'LongEnoughPassword123!'}});
 assert.equal(r.status,201,JSON.stringify(r.body));return {cookie:r.cookie};
}
async function startServer(){
 const check=net.createServer();await new Promise(r=>check.listen(0,'127.0.0.1',r));const port=check.address().port;check.close();root='http://127.0.0.1:'+port;
 server=spawn(process.execPath,['server.mjs'],{cwd,env:{...process.env,FINDAUA_DATA_DIR:folder,PORT:String(port),FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 let err='';server.stderr.on('data',b=>err+=b);
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('server boot failed: '+err)),12000);server.stdout.on('data',b=>{if(b.toString().includes('FindAUA running')){clearTimeout(timer);resolve();}});server.on('exit',n=>reject(new Error(`server exited ${n}: ${err}`)));});
}
test('v7.10 scheduling, location and 3-day filter are consistent in frontend and backend',async t=>{
 await startServer();t.after(()=>{server.kill();fs.rmSync(folder,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 host=await signup('V710 Hosting','v710_host@edu.aua.am');member=await signup('V710 Participant','v710_member@edu.aua.am');
 const first=futureNoon(1),last=first+4*day,base={title:'Study together daily at Union',description:'Same time each afternoon',location:'Student Union',category:'Study',capacity:10,joinPolicy:'open'};
 const repeated={...base,startAt:new Date(first).toISOString(),endAt:new Date(last+3600000).toISOString(),dailyRepeat:true,dailyUntil:armenianDay(last)};
 let eventId;
 await t.test('one multi-day event with one member list and accurate schedule',async()=>{
  const c=await api('/events',{method:'POST',cookie:host.cookie,data:repeated});assert.equal(c.status,201,JSON.stringify(c.body));eventId=c.body.event.id;
  assert.equal(c.body.event.recurring,true);assert.equal(c.body.event.dailyRepeat,true);assert.equal(c.body.event.dailyUntil,armenianDay(last));
  assert.equal(c.body.event.memberCount,1);assert.equal(c.body.event.nextStartAt,first);
  const all=await api('/public/events?search=Study%20together%20daily');assert.equal(all.status,200);assert.equal(all.body.events.filter(x=>x.id===eventId).length,1);
  const joined=await api(`/events/${eventId}/join`,{method:'POST',cookie:member.cookie,data:{}});assert.equal(joined.status,200);assert.equal(joined.body.event.memberCount,2);
  const db=new DatabaseSync(path.join(folder,'findaua.sqlite'));
  assert.equal(db.prepare('SELECT daily_until FROM events WHERE id=?').get(eventId).daily_until,armenianDay(last));db.close();
 });
 await t.test('3-day date filter and location work on live API, including future daily repetitions',async()=>{
  const next3=await api('/public/events?date=week&place=Student%20Union');assert.equal(next3.status,200);
  assert.ok(next3.body.events.some(x=>x.id===eventId));
  const byTomorrow=await api('/public/events?date=tomorrow&place=Student%20Union');assert.equal(byTomorrow.status,200);
  assert.ok(byTomorrow.body.events.some(x=>x.id===eventId));
  const fourth=futureNoon(4),single={...base,title:'Fourth day only',startAt:new Date(fourth).toISOString(),endAt:new Date(fourth+3600000).toISOString()};
  const result=await api('/events',{method:'POST',cookie:host.cookie,data:single});assert.equal(result.status,201);
  const filtered=await api('/public/events?date=week');assert.ok(!filtered.body.events.some(x=>x.id===result.body.event.id));
 });
 await t.test('daily event remains joinable after one session has already ended, but not after last start',async()=>{
  // Simulates next-day passage without waiting, preserving one event and its roster.
  const db=new DatabaseSync(path.join(folder,'findaua.sqlite'));
  const old=Date.now()-day+2*3600000;
  const firstDay=new Date(old);const lastDay=new Date(old+4*day);
  db.prepare('UPDATE events SET start_at=?,end_at=?,daily_until=? WHERE id=?').run(old,old+4*day+3600000,armenianDay(lastDay),eventId);
  db.close();
  const details=await api(`/events/${eventId}`,{cookie:host.cookie});assert.equal(details.status,200);
  assert.equal(details.body.event.recurring,true);
  assert.equal(details.body.event.canJoin,true);
  assert.ok(details.body.event.nextStartAt>Date.now());
  assert.equal((await api('/public/events?date=week&place=Student%20Union')).body.events.some(x=>x.id===eventId),true);
  const newMember=await signup('V710 Later Joiner','v710_late@edu.aua.am');
  const join=await api(`/events/${eventId}/join`,{cookie:newMember.cookie,method:'POST',data:{}});assert.equal(join.status,200,JSON.stringify(join.body));
  const db2=new DatabaseSync(path.join(folder,'findaua.sqlite'));
  db2.prepare('UPDATE events SET start_at=?,end_at=?,daily_until=? WHERE id=?').run(Date.now()-5*day,Date.now()+30*60000,armenianDay(Date.now()),eventId);
  db2.close();
  assert.equal((await api(`/events/${eventId}`,{cookie:host.cookie})).body.event.canJoin,false);
 });
 await t.test('single-day standard events cannot silently span dates, invalid daily hours rejected',async()=>{
  const tomorrow=futureNoon(2);const d={...base,title:'No overnight without repeat',startAt:new Date(tomorrow).toISOString(),endAt:new Date(tomorrow+day+3600000).toISOString()};
  assert.equal((await api('/events',{method:'POST',cookie:host.cookie,data:d})).status,400);
  const wrongRepeat={...d,dailyRepeat:true,dailyUntil:armenianDay(tomorrow+day),endAt:new Date(tomorrow+day-3600000).toISOString()};
  assert.equal((await api('/events',{method:'POST',cookie:host.cookie,data:wrongRepeat})).status,400);
 });
 await t.test('quick meetup starts within 24h in 15m steps and lasts fixed one hour',async()=>{
  const begin=nextQuarter(2),good={title:'Lunch break now',location:'Student Union',capacity:0,quick:true,startAt:new Date(begin).toISOString(),endAt:new Date(begin+3600000).toISOString()};
  const c=await api('/events',{method:'POST',cookie:host.cookie,data:good});assert.equal(c.status,201,JSON.stringify(c.body));assert.equal(c.body.event.quick,true);assert.equal(c.body.event.dailyRepeat,false);
  assert.equal((await api('/events',{method:'POST',cookie:host.cookie,data:{...good,endAt:new Date(begin+2*3600000).toISOString()}})).status,400);
  const beyond=nextQuarter(25);
  assert.equal((await api('/events',{method:'POST',cookie:host.cookie,data:{...good,startAt:new Date(beyond).toISOString(),endAt:new Date(beyond+3600000).toISOString()}})).status,400);
 });
});
