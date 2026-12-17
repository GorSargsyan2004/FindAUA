import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const photo='data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'tests/photo-fixture.jpg')).toString('base64');
const chooseSlot=hours=>Math.ceil((Date.now()+hours*3600000)/900000)*900000;
const day=ts=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(ts);

test('v8.0.9 event visibility, full chat history, grouped messages, admin reasons and unlimited uploads',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua809-'));
 let proc,db;
 t.after(async()=>{try{db?.close();}catch{}if(proc&&proc.exitCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill();await Promise.race([done,new Promise(r=>setTimeout(r,2000))]);}fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));
 proc=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:dir,FINDAUA_HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
 let logs='';proc.stderr.on('data',x=>logs+=x);await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('Startup timeout '+logs)),12000);
  proc.stdout.on('data',x=>{logs+=x;if(logs.includes('FindAUA running')){clearTimeout(timeout);resolve();}});
  proc.on('exit',code=>{clearTimeout(timeout);reject(new Error('Exited '+code+' '+logs));});
 });
 const base='http://127.0.0.1:'+port;
 const api=async(route,{cookie='',method='GET',body}={})=>{const res=await fetch(base+'/api'+route,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});const json=await res.json();return {status:res.status,body:json,cookie:(res.headers.get('set-cookie')||'').split(';')[0]};};
 let n=0;
 const create=async()=>{n++;const x=await api('/auth/register',{method:'POST',body:{name:'V809 Student '+n,email:`v809${n}_person@edu.aua.am`,password:'VeryStrongPassword2026!'}});assert.equal(x.status,201,JSON.stringify(x.body));const me=await api('/session',{cookie:x.cookie});return {id:me.body.user.id,cookie:x.cookie};};
 const host=await create(),first=await create(),late=await create(),outsider=await create(),admin=await create();
 db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 db.prepare('UPDATE users SET moderator=1,admin_owner=1 WHERE id=?').run(admin.id);
 // Server accepts Quick Meetup starts near the 24-hour boundary, but never beyond.
 const qslot=chooseSlot(23),quick={title:'Quick Meetup at 23 hours',location:'Aquarium',capacity:0,quick:true,startAt:new Date(qslot).toISOString(),endAt:new Date(qslot+3600000).toISOString()};
 assert.equal((await api('/events',{cookie:host.cookie,method:'POST',body:quick})).status,201);
 const qTooLate=chooseSlot(25);
 assert.equal((await api('/events',{cookie:host.cookie,method:'POST',body:{...quick,startAt:new Date(qTooLate).toISOString(),endAt:new Date(qTooLate+3600000).toISOString()}})).status,400);
 const start=chooseSlot(2),baseEvent={title:'v809 Campus Discussion',category:'Study',location:'Library',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString(),capacity:0};
 const made=await api('/events',{cookie:host.cookie,method:'POST',body:baseEvent});assert.equal(made.status,201,JSON.stringify(made.body));const eventId=made.body.event.id;
 assert.equal((await api('/events/'+eventId+'/join',{cookie:first.cookie,method:'POST',body:{}})).status,200);
 // Seed multiple pages before late student joins; they should be visible after joining.
 const ins=db.prepare('INSERT INTO messages(id,event_id,user_id,body,created_at) VALUES(?,?,?,?,?)');
 for(let i=0;i<230;i++)ins.run(crypto.randomUUID(),eventId,host.id,`Earlier message ${i}`,Date.now()-600000+i);
 assert.equal((await api('/events/'+eventId+'/messages',{cookie:outsider.cookie})).status,403);
 assert.equal((await api('/events/'+eventId+'/join',{cookie:late.cookie,method:'POST',body:{}})).status,200);
 const firstPage=await api('/events/'+eventId+'/messages?limit=200',{cookie:late.cookie});assert.equal(firstPage.status,200);assert.equal(firstPage.body.messages.length,200);assert.equal(firstPage.body.nextOffset,200);
 const secondPage=await api('/events/'+eventId+'/messages?limit=200&offset=200',{cookie:late.cookie});assert.equal(secondPage.status,200);assert.equal(secondPage.body.messages.length,30);assert.equal(secondPage.body.nextOffset,null);
 assert.ok([...firstPage.body.messages,...secondPage.body.messages].some(m=>m.body==='Earlier message 0'));
 // Transition into an ongoing session without waiting two hours.
 db.prepare('UPDATE events SET start_at=?,end_at=? WHERE id=?').run(Date.now()-1800000,Date.now()+1800000,eventId);
 const pub=await api('/public/events/'+eventId);assert.equal(pub.status,200,JSON.stringify(pub.body));assert.equal(pub.body.event.phase,'in-progress');assert.equal(pub.body.event.memberCount,3);
 const unjoined=await api('/events/'+eventId,{cookie:outsider.cookie});assert.equal(unjoined.status,200);assert.equal(unjoined.body.event.canJoin,false);
 assert.equal((await api('/events/'+eventId+'/join',{cookie:outsider.cookie,method:'POST',body:{}})).status,400);
 assert.equal((await api('/events/'+eventId+'/messages',{cookie:outsider.cookie})).status,403);
 // Three messages collapse into one unread event notification per recipient, including the host.
 for(let i=0;i<3;i++)assert.equal((await api('/events/'+eventId+'/messages',{cookie:first.cookie,method:'POST',body:{body:'Active message '+i}})).status,201);
 let hostNotices=(await api('/notifications',{cookie:host.cookie})).body.items.filter(x=>x.kind==='message'&&x.eventId===eventId&&!x.readAt);
 assert.equal(hostNotices.length,1);assert.match(hostNotices[0].message,/You have messages in v809 Campus Discussion chat/);
 const lateNotices=(await api('/notifications',{cookie:late.cookie})).body.items.filter(x=>x.kind==='message'&&x.eventId===eventId&&!x.readAt);assert.equal(lateNotices.length,1);
 assert.equal((await api('/events/'+eventId+'/messages/read',{cookie:host.cookie,method:'POST',body:{}})).status,200);
 assert.equal((await api('/events/'+eventId+'/messages',{cookie:first.cookie,method:'POST',body:{body:'Another after read'}})).status,201);
 hostNotices=(await api('/notifications',{cookie:host.cookie})).body.items.filter(x=>x.kind==='message'&&x.eventId===eventId&&!x.readAt);assert.equal(hostNotices.length,1);
 // Ended sessions close public details/joining and messaging; members retain review and rating access.
 db.prepare('UPDATE events SET start_at=?,end_at=? WHERE id=?').run(Date.now()-7200000,Date.now()-3600000,eventId);
 assert.equal((await api('/public/events/'+eventId)).status,404);
 assert.equal((await api('/events/'+eventId,{cookie:outsider.cookie})).status,403);
 assert.equal((await api('/events/'+eventId,{cookie:late.cookie})).status,200);
 assert.equal((await api('/events/'+eventId+'/messages',{cookie:late.cookie})).status,200);
 assert.equal((await api('/events/'+eventId+'/messages',{cookie:late.cookie,method:'POST',body:{body:'Too late'}})).status,400);
 // Admin moderation reason is optional; empty reason uses default policy wording.
 const messages=await api('/events/'+eventId+'/messages?limit=200',{cookie:host.cookie});
 const messageId=messages.body.messages.find(m=>m.body==='Active message 0').id;
 assert.equal((await api('/admin/messages/'+messageId,{cookie:admin.cookie,method:'DELETE',body:{reason:''}})).status,200);
 assert.ok((await api('/notifications',{cookie:first.cookie})).body.items.some(x=>/deleted your event discussion message because it violates FindAUA policies/.test(x.message)));
 assert.ok((await api('/admin/messages?q=Earlier',{cookie:admin.cookie})).body.messages.length>0,'Older message remains accessible to admins for moderation');
 // Administrative accounts do not have the 3-per-day, 100 active photo, or per-event upload caps.
 for(let i=0;i<5;i++){const r=await api('/moments',{cookie:admin.cookie,method:'POST',body:{caption:'Admin post '+i,publicConsent:true,image:photo}});assert.equal(r.status,201,JSON.stringify(r.body));}
 const gallery=await api('/moments',{cookie:admin.cookie});assert.ok(gallery.body.moments.length>=5);
 // Repeating a completed event-linked upload is also permitted for administrators.
 db.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(eventId,admin.id,Date.now()-10800000);
 for(let i=0;i<2;i++){
  const r=await api('/moments',{cookie:admin.cookie,method:'POST',body:{eventId,caption:'Admin event image '+i,publicConsent:true,image:photo}});
  assert.equal(r.status,201,JSON.stringify(r.body));
 }
 const ownerUpload=await api('/moments',{cookie:first.cookie,method:'POST',body:{caption:'Please moderate this',publicConsent:true,image:photo}});assert.equal(ownerUpload.status,201,JSON.stringify(ownerUpload.body));
 const memberGallery=await api('/moments',{cookie:first.cookie});const photoId=memberGallery.body.moments.find(m=>m.caption==='Please moderate this').id;
 const removed=await api('/admin/moments/'+photoId,{cookie:admin.cookie,method:'DELETE',body:{reason:'Unrelated to the university'}});assert.equal(removed.status,200,JSON.stringify(removed.body));
 assert.ok((await api('/notifications',{cookie:first.cookie})).body.items.some(x=>x.message.includes('because Unrelated to the university')));
 const studentPhotos=await api('/moments',{cookie:first.cookie});assert.ok(!studentPhotos.body.moments.some(m=>m.id===photoId));
 // Photo likes after the posting day are allowed but cannot change past-day voting results.
 const previous=Date.parse(day(Date.now()-86400000)+'T00:00:00+04:00');
 const monthStart=Date.parse(day(Date.now()).slice(0,7)+'-01T00:00:00+04:00');
 if(previous>=monthStart){
  const createHistoric=(suffix,when)=>{
   const id=crypto.randomUUID(),file=id+'.jpg';fs.writeFileSync(path.join(dir,'uploads',file),fs.readFileSync(path.join(root,'tests/photo-fixture.jpg')));
   db.prepare('INSERT INTO moments(id,event_id,user_id,caption,image_file,public_visible,created_at,file_bytes) VALUES(?,?,?,?,?,1,?,?)').run(id,null,host.id,suffix,file,when,fs.statSync(path.join(dir,'uploads',file)).size);return id;
  };
  const earlyWinner=createHistoric('Historical early winner',previous+1000),lateLoser=createHistoric('Historical late likes',previous+2000);
  db.prepare('INSERT INTO moment_likes(moment_id,user_id,created_at) VALUES(?,?,?)').run(earlyWinner,first.id,previous+5000);
  db.prepare('INSERT INTO moment_day_votes(moment_id,user_id,voted_at) VALUES(?,?,?)').run(earlyWinner,first.id,previous+5000);
  const before=await api('/public/moments');assert.equal(before.body.winner?.id,earlyWinner);
  const laterLike=await api('/moments/'+lateLoser+'/like',{cookie:late.cookie,method:'POST',body:{liked:true}});assert.equal(laterLike.status,200,JSON.stringify(laterLike.body));
  const after=await api('/public/moments');assert.equal(after.body.winner?.id,earlyWinner,'Likes after the photo day must not change its winner');
  assert.equal(after.body.moments.find(m=>m.id===lateLoser)?.likes,1,'Older current-month photo still receives visible likes');
  // Unliking a past photo changes social likes, but does not retroactively alter the frozen result.
  assert.equal((await api('/moments/'+earlyWinner+'/like',{cookie:first.cookie,method:'POST',body:{liked:false}})).status,200);
  const frozen=await api('/public/moments');assert.equal(frozen.body.winner?.id,earlyWinner,'Frozen past-day winner must survive later unlikes');
 }
 // Administrators may remove a completed event, with a default policy notice.
 const removedEvent=await api('/admin/events/'+eventId+'/remove',{cookie:admin.cookie,method:'POST',body:{reason:''}});
 assert.equal(removedEvent.status,200,JSON.stringify(removedEvent.body));
 assert.ok((await api('/notifications',{cookie:host.cookie})).body.items.some(x=>x.message.includes('deleted your event v809 Campus Discussion because it violates FindAUA policies')));
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
});

test('v8.0.9 frontend has in-progress details, current-month likes, 24-hour quick scheduling, hidden meetup duration and moderation prompts',()=>{
 const app=fs.readFileSync(path.join(root,'public/app.js'),'utf8');
 const server=fs.readFileSync(path.join(root,'server.mjs'),'utf8');
 assert.match(app,/locked=browse&&\(phase==='ended'\|\|phase==='past'\)/);
 assert.match(app,/inProgress\?'In Progress'/);
 assert.match(app,/quick\)return dt\(e\.startAt\)/);
 assert.match(app,/last=current\+24\*3600000/);
 assert.match(app,/next 24 hours/);
 assert.match(app,/Same people\. Different stories\. Share yours\./);
 assert.doesNotMatch(server,/pruneExpiredMoments/);
 assert.match(app,/Optional reason for removing this photo/);
 assert.match(app,/Optional reason for removing this content/);
 assert.match(app,/Optional reason for removing this event/);
 assert.match(server,/photoQuota\(userId,bytes,isAdministrator=false\)/);
 assert.match(server,/moment_day_votes v WHERE v.moment_id=m.id/);
});
