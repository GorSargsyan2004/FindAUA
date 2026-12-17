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

const root=fileURLToPath(new URL('../',import.meta.url));
async function serverIn(dir){
 const probe=net.createServer();await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));const port=probe.address().port;probe.close();
 const proc=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:dir,PORT:String(port),FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 let output='';proc.stderr.on('data',x=>output+=x);
 await Promise.race([
   new Promise((resolve,reject)=>{proc.stdout.on('data',x=>{if(String(x).includes('FindAUA running'))resolve();});proc.once('exit',()=>reject(new Error('Server exited: '+output)));}),
   new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('Server did not start: '+output)),8000);timer.unref();})
 ]).catch(e=>{proc.kill();throw e});
 const request=async(url,{method='GET',data,cookie}={})=>{const r=await fetch(`http://127.0.0.1:${port}/api${url}`,{method,headers:{...(data!==undefined?{'content-type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:data!==undefined?JSON.stringify(data):undefined});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 return {proc,request};
}

test('names are unique during signup and profile changes, ignoring casing, spaces and Unicode width',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-unique-'));
 const {proc,request}=await serverIn(dir);
 try{
  const reg=async(name,email)=>request('/auth/register',{method:'POST',data:{name,email:email+'_test@edu.aua.am',password:'CorrectHorse76!'}});
  const a=await reg('Vahe   Gnunyan','ida');assert.equal(a.status,201,JSON.stringify(a.body));
  const b=await reg('vahe gnunyan','idb');assert.equal(b.status,409);assert.match(b.body.error,/already taken/i);
  const c=await reg('Ｆｏｏ  Ｂａｒ','idc');assert.equal(c.status,201,JSON.stringify(c.body));
  assert.equal((await reg('foo bar','idd')).status,409);
  assert.equal((await reg('FindAUA Administrator','ide')).status,400);
  const d=await reg('Different Member','idd');assert.equal(d.status,201);
  const bad=await request('/profile',{method:'PATCH',cookie:d.cookie,data:{name:'VAHE  GNUNYAN'}});assert.equal(bad.status,409);
  const own=await request('/profile',{method:'PATCH',cookie:a.cookie,data:{name:'VAHE GNUNYAN',major:'Engineering'}});assert.equal(own.status,200);
  const result=(await request('/session',{cookie:a.cookie})).body.user;assert.equal(result.name,'VAHE GNUNYAN');
  const db=new DatabaseSync(path.join(dir,'findaua.sqlite'));assert.equal(db.prepare('SELECT count(*) as n FROM users WHERE name_key=?').get('vahe gnunyan').n,1);db.close();
 }finally{proc.kill();fs.rmSync(dir,{force:true,recursive:true,maxRetries:20,retryDelay:100});}
});

test('admin status is public, staff cannot be rated and their names do not show Unverified',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-admin-role-'));
 const {proc,request}=await serverIn(dir);
 try{
  const reg=async(name,email)=>request('/auth/register',{method:'POST',data:{name,email:email+'_test@edu.aua.am',password:'CorrectHorse76!'}});
  const admin=await reg('Owner Person','owner');const student=await reg('Student Person','student');assert.equal(admin.status,201);assert.equal(student.status,201);
  const db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
  const idAdmin=db.prepare('SELECT id FROM users WHERE email=?').get('owner_test@edu.aua.am').id;
  const idStudent=db.prepare('SELECT id FROM users WHERE email=?').get('student_test@edu.aua.am').id;
  db.prepare('UPDATE users SET moderator=1 WHERE id=?').run(idAdmin);
  const profile=(await request('/users/'+idAdmin,{cookie:student.cookie})).body.user;
  assert.equal(profile.moderator,true);assert.equal(profile.rating,null);
  const session=(await request('/session',{cookie:admin.cookie})).body.user;assert.equal(session.moderator,true);assert.equal(session.rating,null);
  const start=futureNoon(2);
  const e=await request('/events',{method:'POST',cookie:admin.cookie,data:{title:'Meeting led by owner',location:'Library',category:'Study',capacity:3,startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()}});
  assert.equal(e.status,201,JSON.stringify(e.body));assert.equal(e.body.event.hostModerator,true);
  const pub=(await request('/public/events')).body.events.find(x=>x.id===e.body.event.id);assert.equal(pub.hostModerator,true);
  assert.equal((await request('/events/'+e.body.event.id+'/join',{method:'POST',data:{},cookie:student.cookie})).status,200);
  const privateGuest=(await request('/public/events/'+e.body.event.id)).body.event.members;
  assert.equal(privateGuest.length,2,'Guest sees joined participants in event details');
  const participants=(await request('/events/'+e.body.event.id,{cookie:student.cookie})).body.event.members;
  assert.equal(participants.find(x=>x.id===idAdmin).moderator,1);
  const r=await request('/events/'+e.body.event.id+'/messages',{method:'POST',data:{body:'Admin announcement'},cookie:admin.cookie});assert.equal(r.status,201);
  const m=(await request('/events/'+e.body.event.id+'/messages',{cookie:student.cookie})).body.messages;
  assert.equal(m.find(x=>x.name==='Owner Person').moderator,1);
  db.prepare('UPDATE events SET start_at=?,end_at=? WHERE id=?').run(Date.now()-7200000,Date.now()-3600000,e.body.event.id);
  assert.equal((await request('/events/'+e.body.event.id+'/rate',{method:'POST',data:{userId:idAdmin,score:10},cookie:student.cookie})).status,403);
  assert.equal((await request('/events/'+e.body.event.id+'/rate',{method:'POST',data:{userId:idStudent,score:5},cookie:admin.cookie})).status,403);
  assert.equal((await request('/rateable',{cookie:admin.cookie})).body.sessions.length,0);
  const rateable=(await request('/rateable',{cookie:student.cookie})).body.sessions;
  assert.ok(!rateable.some(x=>x.participants.some(y=>y.id===idAdmin)));
  db.close();
 }finally{proc.kill();fs.rmSync(dir,{force:true,recursive:true,maxRetries:20,retryDelay:100});}
});

test('migration keeps all accounts and disambiguates legacy duplicate names',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-legacy-name-'));
 try{
  const db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL,name TEXT NOT NULL,major TEXT DEFAULT '',year TEXT DEFAULT '',bio TEXT DEFAULT '',moderator INTEGER DEFAULT 0,created_at INTEGER NOT NULL)");
  const insert=db.prepare('INSERT INTO users(id,email,salt,password_hash,name,moderator,created_at) VALUES(?,?,?,?,?,?,?)');
  insert.run('a','one_test@edu.aua.am','salt','hash','Existing Student',0,1);insert.run('b','two_test@edu.aua.am','salt','hash','existing   STUDENT',0,2);
  db.close();
  const {proc}=await serverIn(dir);
  try{
   const live=new DatabaseSync(path.join(dir,'findaua.sqlite'));
   const accounts=live.prepare('SELECT id,name,name_key FROM users ORDER BY id').all();
   assert.equal(accounts.length,2);assert.equal(accounts[0].name,'Existing Student');assert.equal(accounts[1].name,'existing STUDENT (2)');assert.notEqual(accounts[0].name_key,accounts[1].name_key);
   live.close();
  }finally{proc.kill();}
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});}
});
