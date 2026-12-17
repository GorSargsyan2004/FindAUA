import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {futureNoon} from './future-clock.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fixture=fs.readFileSync(path.join(ROOT,'tests/photo-fixture.jpg'));
const armenianDay=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
const timeForKey=key=>{const [y,m,d]=key.split('-').map(Number);return Date.UTC(y,m-1,d,-4);};
async function server(dir){
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));
 const proc=spawn(process.execPath,['server.mjs'],{cwd:ROOT,env:{...process.env,NODE_ENV:'test',PORT:String(port),FINDAUA_DATA_DIR:dir,FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 let errors='';proc.stderr.on('data',v=>errors+=v);
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Start timeout: '+errors)),12000);proc.stdout.on('data',v=>{if(String(v).includes('FindAUA running')){clearTimeout(timer);resolve();}});proc.once('exit',code=>{clearTimeout(timer);reject(new Error(`Early server exit ${code}: ${errors}`));});});
 async function request(url,{method='GET',body,cookie}={}){
  const result=await fetch(`http://127.0.0.1:${port}/api${url}`,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const data=result.headers.get('content-type')?.includes('json')?await result.json():await result.arrayBuffer();
  return {status:result.status,data,cookie:result.headers.get('set-cookie')?.split(';')[0]};
 }
 return {proc,request};
}
test('past-month photos persist with likes/comments/reports; current contest, notifications and moderation work',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-monthly-'));
 let proc;
 try{
  const env=await server(dir);proc=env.proc;const {request}=env;
  const signup=async(name,email)=>{
   const r=await request('/auth/register',{method:'POST',body:{name,email,password:'SafeTestPassword!23'}});
   assert.equal(r.status,201,JSON.stringify(r.data));
   const self=await request('/session',{cookie:r.cookie});return {id:self.data.user.id,cookie:r.cookie,name};
  };
  const owner=await signup('Photo Owner','photo_owner@edu.aua.am');
  const viewer=await signup('Campus Viewer','campus_viewer@edu.aua.am');
  const admin=await signup('Site Owner','site_owner@edu.aua.am');
  const database=new DatabaseSync(path.join(dir,'findaua.sqlite'));
  database.prepare('UPDATE users SET moderator=1 WHERE id=?').run(admin.id);
  const ts=Date.now(),start=timeForKey(armenianDay(ts).slice(0,7)+'-01');
  const endedEvent=crypto.randomUUID();
  database.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(endedEvent,owner.id,'Study','Completed study session','QA','AUA',ts-86400000*3,ts-7200000,0,'active',ts-86400000*3);
  for(const u of [owner,viewer])database.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(endedEvent,u.id,ts-86400000*3);
  const moments=new Map();
  function addMoment(key,createdAt){
   const id=crypto.randomUUID(),file=id+'.jpg';fs.writeFileSync(path.join(dir,'uploads',file),fixture);
   database.prepare('INSERT INTO moments(id,event_id,user_id,caption,image_file,public_visible,created_at,file_bytes) VALUES(?,?,?,?,?,1,?,?)').run(id,endedEvent,owner.id,key,file,createdAt,fixture.length);
   moments.set(key,{id,file});return id;
  }
  const old=addMoment('Expired prior-month',start-3600000);
  const live=addMoment('Current-month today',ts-2000);
  let yesterdayWinner;
  const yesterdayStart=timeForKey(armenianDay(ts-86400000));
  if(yesterdayStart>=start){
   addMoment('Losing previous-day photo',yesterdayStart+5000);
   yesterdayWinner=addMoment('Winning previous-day photo',yesterdayStart+6000);
   database.prepare('INSERT INTO moment_likes(moment_id,user_id,created_at) VALUES(?,?,?)').run(yesterdayWinner,viewer.id,yesterdayStart+9000);
   database.prepare('INSERT INTO moment_day_votes(moment_id,user_id,voted_at) VALUES(?,?,?)').run(yesterdayWinner,viewer.id,yesterdayStart+9000);
  }
  database.prepare('INSERT INTO moment_comments(id,moment_id,user_id,body,created_at) VALUES(?,?,?,?,?)').run(crypto.randomUUID(),old,viewer.id,'Old comment',ts-1000);
  database.prepare('INSERT INTO reports(id,target_type,target_id,user_id,reason,created_at) VALUES(?,?,?,?,?,?)').run(crypto.randomUUID(),'moment',old,viewer.id,'Old month image',ts-1000);
  database.close();
  // API requests must never purge previous months' JPEG files or database records.
  const gallery=await request('/public/moments');assert.equal(gallery.status,200);
  assert.ok(gallery.data.moments.some(m=>m.id===old));
  assert.ok(gallery.data.moments.some(m=>m.id===live));
  assert.equal((await request('/public/moments/'+old+'/image')).status,200);
  assert.equal(fs.existsSync(path.join(dir,'uploads',moments.get('Expired prior-month').file)),true);
  if(yesterdayWinner)assert.equal(gallery.data.winner?.id,yesterdayWinner,'Highest-liked yesterday photo must win');
  const db2=new DatabaseSync(path.join(dir,'findaua.sqlite'));
  assert.equal(db2.prepare('SELECT count(*) AS n FROM moments WHERE id=?').get(old).n,1);
  assert.equal(db2.prepare('SELECT count(*) AS n FROM reports WHERE target_id=?').get(old).n,1);
  assert.equal(db2.prepare('SELECT count(*) AS n FROM moment_comments WHERE moment_id=?').get(old).n,1);
  db2.close();
  // Old photos can still receive hearts without altering historical votes.
  const oldLike=await request('/moments/'+old+'/like',{method:'POST',body:{liked:true},cookie:viewer.cookie});
  assert.equal(oldLike.status,200);assert.equal(oldLike.data.liked,true);
  const oldCheck=new DatabaseSync(path.join(dir,'findaua.sqlite'),{readOnly:true});
  assert.equal(oldCheck.prepare('SELECT count(*) AS n FROM moment_day_votes WHERE moment_id=?').get(old).n,0);
  oldCheck.close();
  const oldUnlike=await request('/moments/'+old+'/like',{method:'POST',body:{liked:false},cookie:viewer.cookie});
  assert.equal(oldUnlike.status,200);assert.equal(oldUnlike.data.liked,false);
  // Photo likes/comments create notifications for the owner, but not for strangers.
  const liked=await request('/moments/'+live+'/like',{method:'POST',body:{},cookie:viewer.cookie});assert.equal(liked.status,200,JSON.stringify(liked.data));
  const comment=await request('/moments/'+live+'/comments',{method:'POST',body:{body:'Nice photo!'},cookie:viewer.cookie});assert.equal(comment.status,404,'Comments are retired');
  const notice=await request('/notifications',{cookie:owner.cookie});assert.equal(notice.status,200);
  assert.ok(notice.data.items.some(n=>n.kind==='photo-like'));
  assert.ok(!notice.data.items.some(n=>n.kind==='photo-comment')); 
  // Anonymous ratings notify recipients without disclosing the reviewer.
  const rated=await request('/events/'+endedEvent+'/rate',{method:'POST',body:{userId:owner.id,score:9},cookie:viewer.cookie});
  assert.equal(rated.status,200,JSON.stringify(rated.data));
  const ratedNotice=await request('/notifications',{cookie:owner.cookie});
  assert.ok(ratedNotice.data.items.some(n=>n.kind==='rating' && !n.message.includes(viewer.name)));
  // A new photo notifies the other event participants.
  const posted=await request('/moments',{method:'POST',body:{eventId:endedEvent,caption:'Remember this meeting',consent:true,publicConsent:true,image:'data:image/jpeg;base64,'+fixture.toString('base64')},cookie:viewer.cookie});
  assert.equal(posted.status,201,JSON.stringify(posted.data));
  assert.ok((await request('/notifications',{cookie:owner.cookie})).data.items.some(n=>n.kind==='new-photo'));
  // Joins and leaves notify the host, and repeated leaves don't spam notices.
  const future=futureNoon(2);
  const created=await request('/events',{method:'POST',cookie:owner.cookie,body:{title:'QA future meetup',description:'',category:'Study',location:'AUA Library',startAt:new Date(future).toISOString(),endAt:new Date(future+3600000).toISOString(),capacity:0}});
  assert.equal(created.status,201,JSON.stringify(created.data));const id=created.data.event.id;
  assert.equal((await request('/events/'+id+'/join',{method:'POST',body:{},cookie:viewer.cookie})).status,200);
  assert.equal((await request('/events/'+id+'/leave',{method:'POST',body:{},cookie:viewer.cookie})).status,200);
  const hostAlerts=(await request('/notifications',{cookie:owner.cookie})).data.items;
  assert.ok(hostAlerts.some(n=>n.kind==='join'&&n.eventId===id));
  assert.ok(hostAlerts.some(n=>n.kind==='leave'&&n.eventId===id));
  // Reports create admin notifications and hide reported content from visitors.
  const report=await request('/moments/'+live+'/report',{method:'POST',body:{reason:'Please review the content'},cookie:viewer.cookie});assert.equal(report.status,200,JSON.stringify(report.data));
  const adminAlerts=await request('/notifications',{cookie:admin.cookie});assert.ok(adminAlerts.data.items.some(n=>n.kind==='admin-report'));
  assert.equal((await request('/public/moments/'+live+'/image')).status,404);
  const reports=await request('/mod/reports',{cookie:admin.cookie});assert.ok(reports.data.reports.some(r=>r.target_id===live));
  assert.equal((await request('/mod/reports',{cookie:viewer.cookie})).status,403);
  // Clearing notifications affects this account only, not other students/admins.
  const ownerBefore=(await request('/notifications',{cookie:owner.cookie})).data.items;
  const adminBefore=(await request('/notifications',{cookie:admin.cookie})).data.items;
  assert.ok(ownerBefore.length>0&&adminBefore.length>0);
  const viewerClear=await request('/notifications/clear',{method:'POST',body:{},cookie:viewer.cookie});
  assert.equal(viewerClear.status,200);
  assert.equal((await request('/notifications',{cookie:viewer.cookie})).data.items.length,0);
  assert.deepEqual((await request('/notifications',{cookie:owner.cookie})).data.items,ownerBefore);
  assert.deepEqual((await request('/notifications',{cookie:admin.cookie})).data.items,adminBefore);
  assert.equal((await request('/notifications/clear',{method:'POST',body:{}})).status,401);
  const ownerClear=await request('/notifications/clear',{method:'POST',body:{},cookie:owner.cookie});
  assert.equal(ownerClear.status,200);
  const ownerAfter=await request('/notifications',{cookie:owner.cookie});
  assert.equal(ownerAfter.data.items.length,0);assert.equal(ownerAfter.data.unread,0);
  assert.deepEqual((await request('/notifications',{cookie:admin.cookie})).data.items,adminBefore);

 }finally{proc?.kill();fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});}
});
