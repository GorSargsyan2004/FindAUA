import {fileURLToPath} from 'node:url';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

let child,dir,base,host,member,guest,endedId,futureId,winningId;
const origin=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const fixture=path.join(origin,'tests','photo-fixture.jpg');
const uuid=()=>crypto.randomUUID();
async function call(endpoint,method='GET',data=null,cookie=''){
 const headers={};if(cookie)headers.Cookie=cookie;if(data!==null)headers['Content-Type']='application/json';
 const res=await fetch(base+'/api'+endpoint,{method,headers,body:data===null?undefined:JSON.stringify(data)});
 return {status:res.status,body:await res.json(),cookie:(res.headers.get('set-cookie')||'').split(';')[0]};
}
async function runServer(){
 const port=23000+Math.floor(Math.random()*18000);base=`http://127.0.0.1:${port}`;
 child=spawn(process.execPath,['server.mjs'],{cwd:origin,env:{...process.env,PORT:String(port),FINDAUA_DATA_DIR:dir,NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Server timed out')),10000);child.stdout.on('data',b=>{if(b.toString().includes('FindAUA running')){clearTimeout(timer);resolve();}});child.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code));});});
}
async function register(name){
 const result=await call('/auth/register','POST',{name:'Stage Seven '+name,email:`stage${name}_test@edu.aua.am`,password:'StrongStage7Password!'});
 assert.equal(result.status,201,JSON.stringify(result.body));
 const session=await call('/session','GET',null,result.cookie);
 return {id:session.body.user.id,cookie:result.cookie};
}
function db(){return new DatabaseSync(path.join(dir,'findaua.sqlite'));}
before(async()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v7-'));await runServer();host=await register('host');member=await register('member');guest=await register('quota');
 const database=db();const time=Date.now();futureId=uuid();endedId=uuid();
 const ins=database.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at,course) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
 ins.run(futureId,host.id,'Study','Release QA messaging','Study for test','Library',time+3600000,time+7200000,0,'active',time,'Calculus III');
 ins.run(endedId,host.id,'Study','Release QA completed session','Finished testing','Library',time-7200000,time-3600000,0,'active',time-8000000,'Physics');
 const members=database.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)");
 for(const id of [host.id,member.id,guest.id]){members.run(futureId,id,time);members.run(endedId,id,time-8000000);}
 database.close();});
after(async()=>{child?.kill();fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});});

test('pagination exposes events past the original 150-item cutoff, and search applies before limit',async()=>{
 const database=db();const insert=database.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at,course) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
 database.exec('BEGIN IMMEDIATE');
 try{for(let n=0;n<161;n++)insert.run(uuid(),host.id,'Study',`Bulk Session ${String(n).padStart(3,'0')}`,'Bench session','Library',Date.now()+10800000+n*60000,Date.now()+14400000+n*60000,0,'active',Date.now(),'Algebra');database.exec('COMMIT');}catch(err){database.exec('ROLLBACK');throw err;}
 database.close();
 const first=await call('/public/events?limit=100');assert.equal(first.status,200);assert.equal(first.body.events.length,100);assert.equal(first.body.nextOffset,100);
 const second=await call('/public/events?limit=100&offset=100');assert.equal(second.status,200);assert.ok(second.body.events.length>=61);assert.equal(second.body.nextOffset,null);
 assert.ok(new Set([...first.body.events,...second.body.events].map(e=>e.id)).size>=162,'161 bulk events and the future event must remain visible in pagination');
 const search=await call('/events?search=Bulk%20Session%20160', 'GET',null,host.cookie);assert.equal(search.status,200);assert.equal(search.body.events.length,1);
 assert.equal((await call('/public/events?offset=-1')).status,400);
 assert.equal((await call('/public/events?limit=1000')).status,400);
});

test('public and signed-in category, location, and date filters apply before pagination',async()=>{
 const d=db(),today=Date.now(),id=uuid();
 d.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at,is_quick,social_activity) VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?)').run(id,host.id,'Social','Anyone free on Zoom?','Online quick QA','Online Zoom',today+1200000,today+3600000,0,'active',today,'Meet new people');d.close();
 const quick=await call('/public/events?category=Quick');assert.equal(quick.status,200);assert.equal(quick.body.events.length,1);assert.equal(quick.body.events[0].id,id);
 const social=await call('/events?category=Social','GET',null,member.cookie);assert.equal(social.body.events.length,0);
 const library=await call('/public/events?place=Library');assert.ok(library.body.events.every(e=>e.location==='Library'));
 const aquarium=await call('/public/events?place=Aquarium');assert.ok(aquarium.body.events.every(e=>e.location==='Aquarium'));
 const search=await call('/public/events?search=Zoom');assert.equal(search.body.events.length,1);
 const soon=await call('/public/events?date=week');assert.ok(soon.body.events.some(e=>e.id===id));
 const available=await call('/public/events?available=1');assert.ok(available.body.events.some(e=>e.id===id));
});

test('full-day winner is calculated even when absent from newest photo pages',async()=>{
 const database=db();const insert=database.prepare('INSERT INTO moments(id,event_id,user_id,caption,image_file,hidden,public_visible,created_at,file_bytes) VALUES(?,?,?,?,?,0,1,?,?)');
 const photoSize=fs.statSync(fixture).size,uploads=path.join(dir,'uploads');
 // Use fixed Armenian calendar-day instants: subtraction of 27 hours can
 // land two days ago shortly after midnight, making this test flaky.
 const armenianDay=(delta)=>{const value=new Date(Date.now()+4*3600000+delta*86400000);return Date.UTC(value.getUTCFullYear(),value.getUTCMonth(),value.getUTCDate(),8);};
 const yesterday=armenianDay(-1),today=armenianDay(0);
 database.exec('BEGIN IMMEDIATE');
 try{
  for(let n=0;n<220;n++){
   const id=uuid(),file=id+'.jpg',isYesterday=n<140,time=isYesterday?yesterday+n*2000:today+n*2000;
   insert.run(id,endedId,member.id,'QA event photo '+n,file,time,photoSize);
   fs.copyFileSync(fixture,path.join(uploads,file));
   if(n===0)winningId=id;
  }
  database.prepare('INSERT INTO moment_likes(moment_id,user_id,created_at) VALUES(?,?,?)').run(winningId,guest.id,Date.now()-1200000);
  database.exec('COMMIT');
 }catch(err){database.exec('ROLLBACK');throw err;}database.close();
 const first=await call('/public/moments');assert.equal(first.status,200);assert.equal(first.body.moments.length,60);assert.equal(first.body.nextOffset,60);
 // Archived photos stay forever, even across a calendar-month boundary.
 // Moment of the Day still belongs to the current Armenian month only.
 const monthFirst=armenianDay(0)===Date.UTC(new Date(armenianDay(0)).getUTCFullYear(),new Date(armenianDay(0)).getUTCMonth(),1,8);
 if(monthFirst)assert.equal(first.body.winner,null);else assert.equal(first.body.winner.id,winningId);
 assert.equal(first.body.moments.some(m=>m.id===winningId),false);
 const second=await call('/public/moments?offset=60');assert.equal(second.status,200);assert.equal(second.body.moments.length,60);
 const privateOne=await call('/moments','GET',null,host.cookie);if(monthFirst)assert.equal(privateOne.body.winner,null);else assert.equal(privateOne.body.winner.id,winningId);
 assert.equal((await call('/public/moments?offset=hello')).status,400);
});

test('photo quota blocks fourth upload in an Armenia day; chat quota rejects spam; photo comments disabled',async()=>{
 const image='data:image/jpeg;base64,'+fs.readFileSync(fixture).toString('base64');
 const upload={eventId:endedId,caption:'Photo quota QA',consent:true,publicConsent:true,image};
 const uploadsDb=db();const eventIds=[];
 for(let n=0;n<9;n++){
  const id=uuid();eventIds.push(id);
  uploadsDb.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,host.id,'Study','Photo quota session '+n,'QA','Library',Date.now()-7200000,Date.now()-3600000,0,'active',Date.now()-9000000);
  uploadsDb.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(id,guest.id,Date.now()-9000000);
 }uploadsDb.close();
 for(let n=0;n<3;n++){const result=await call('/moments','POST',{...upload,eventId:eventIds[n]},guest.cookie);assert.equal(result.status,201,JSON.stringify(result.body));}
 assert.equal((await call('/moments','POST',{...upload,eventId:eventIds[3]},guest.cookie)).status,429);
 const messages=[];for(let n=0;n<31;n++)messages.push(await call('/events/'+futureId+'/messages','POST',{body:`hello message ${n}`},guest.cookie));
 assert.ok(messages.slice(0,30).every(x=>x.status===201));assert.equal(messages[30].status,429);
 const quotaDb=db();const target=quotaDb.prepare('SELECT id FROM moments WHERE user_id=? AND caption=? ORDER BY created_at DESC LIMIT 1').get(guest.id,'Photo quota QA');quotaDb.close();
 assert.ok(target);
 assert.equal((await call('/moments/'+target.id+'/comments','POST',{body:'comment disabled'},guest.cookie)).status,404);
});

test('full backup verifies and restores to new folder, never overwriting live data',async()=>{
 const env={...process.env,FINDAUA_DATA_DIR:dir,FINDAUA_BACKUP_DIR:path.join(dir,'snapshots')};
 const countDb=db();const expectedPhotoCount=countDb.prepare('SELECT count(*) AS n FROM moments').get().n;countDb.close();
 const output=execFileSync(process.execPath,['backup.mjs'],{cwd:origin,env,encoding:'utf8'});
 const match=output.match(/Backup created: ([^ ]+) \(/);assert.ok(match,output);
 const source=match[1];
 execFileSync(process.execPath,['restore-backup.mjs','--check',source],{cwd:origin,env});
 const target=path.join(os.tmpdir(),'findaua-restore-'+uuid());
 try{
  execFileSync(process.execPath,['restore-backup.mjs','--restore',source,target],{cwd:origin,env});
  const database=new DatabaseSync(path.join(target,'findaua.sqlite'),{readOnly:true});
  assert.equal(database.prepare('SELECT count(*) AS n FROM moments').get().n,expectedPhotoCount);
  // Backups include photos regardless of which month they were uploaded in.
  const photo=database.prepare('SELECT image_file FROM moments ORDER BY created_at DESC LIMIT 1').get();
  database.close();
  assert.ok(photo&&fs.existsSync(path.join(target,'uploads',photo.image_file)));
  const refused=spawnSync(process.execPath,['restore-backup.mjs','--restore',source,target],{cwd:origin,env,encoding:'utf8'});
  assert.notEqual(refused.status,0);
  assert.ok(fs.existsSync(path.join(target,'findaua.sqlite')));
 }finally{fs.rmSync(target,{recursive:true,force:true,maxRetries:20,retryDelay:100});}
});

test('v6 database migration preserves photos, consent settings and users',async()=>{
 const previous=child;
 await new Promise(resolve=>{previous.once('exit',resolve);previous.kill();});
 const database=db();
 database.exec('ALTER TABLE moments DROP COLUMN file_bytes');
 assert.ok(database.prepare('SELECT count(*) AS n FROM moments').get().n>=80);
 database.close();
 await runServer();
 const upgraded=db();
 const fields=upgraded.prepare('PRAGMA table_info(moments)').all().map(c=>c.name);
 assert.ok(fields.includes('file_bytes'));
 const retained=upgraded.prepare('SELECT id,image_file,file_bytes,public_visible FROM moments ORDER BY created_at DESC LIMIT 1').get();
 assert.ok(retained,'A photo from this month should survive migration');
 assert.equal(retained.file_bytes,fs.statSync(path.join(dir,'uploads',retained.image_file)).size);
 assert.equal(retained.public_visible,1);
 assert.equal(upgraded.prepare('SELECT count(*) AS n FROM users').get().n,3);
 upgraded.close();
 const gallery=await call('/public/moments');assert.equal(gallery.status,200);if(gallery.body.winner)assert.equal(gallery.body.winner.id,winningId);
});
