import {fileURLToPath} from 'node:url';
import {futureNoon} from './future-clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import vm from 'node:vm';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';

const root=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
async function startServer(dataDir){
 const probe=net.createServer();await new Promise(ok=>probe.listen(0,'127.0.0.1',ok));const port=probe.address().port;probe.close();
 const proc=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:dataDir,PORT:String(port),FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 let output='';proc.stderr.on('data',x=>output+=x);
 try{await Promise.race([
  new Promise((resolve,reject)=>{proc.stdout.on('data',x=>{if(String(x).includes('FindAUA running'))resolve();});proc.once('exit',()=>reject(new Error('Server exited: '+output)));}),
  new Promise((_,reject)=>{let timer=setTimeout(()=>reject(new Error('Startup timeout: '+output)),9000);timer.unref();})
 ]);}catch(error){proc.kill();throw error;}
 async function request(route,{method='GET',data,cookie}={}){
  const r=await fetch(`http://127.0.0.1:${port}/api${route}`,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});
  return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 }
 return {proc,request};
}

test('admin email stays out of public/student-facing API responses while admin login still works',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-admin-email-private-'));
 const {proc,request}=await startServer(dir);
 try{
  const ownerEmail='ownerprivatecheck_test@edu.aua.am';
  const owner=await request('/auth/register',{method:'POST',data:{name:'Owner Person',email:ownerEmail,password:'CorrectHorse76!'}});
  const student=await request('/auth/register',{method:'POST',data:{name:'Student Visitor',email:'studentvisitor_test@edu.aua.am',password:'CorrectHorse76!'}});
  assert.equal(owner.status,201);assert.equal(student.status,201);
  const db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
  const id=db.prepare('SELECT id FROM users WHERE email=?').get(ownerEmail).id;
  db.prepare('UPDATE users SET moderator=1 WHERE id=?').run(id);
  // The owner can authenticate normally; nobody else should receive their address.
  const ownerSelf=await request('/session',{cookie:owner.cookie});
  assert.equal(ownerSelf.body.user.email,ownerEmail);
  assert.equal(ownerSelf.body.user.moderator,true);
  const profileStudent=await request('/users/'+id,{cookie:student.cookie});
  const profileGuest=await request('/users/'+id);
  assert.equal(profileStudent.status,200);assert.equal(profileGuest.status,401);
  for(const response of [profileStudent]){
   assert.equal(response.body.user.moderator,true);
   assert.ok(!Object.hasOwn(response.body.user,'email'));
   assert.ok(!JSON.stringify(response.body).includes(ownerEmail));
  }
  const begin=futureNoon(1);
  const event=await request('/events',{method:'POST',cookie:owner.cookie,data:{title:'Owner-run study group',category:'Study',location:'AUA Library',startAt:new Date(begin).toISOString(),endAt:new Date(begin+3600000).toISOString(),capacity:5}});
  assert.equal(event.status,201,JSON.stringify(event.body));
  const eventId=event.body.event.id;
  for(const response of [await request('/public/events'),await request('/public/events/'+eventId),await request('/events/'+eventId,{cookie:student.cookie}),await request('/session',{cookie:student.cookie})]){
   assert.equal(response.status,200,JSON.stringify(response.body));
   assert.ok(!JSON.stringify(response.body).includes(ownerEmail),'Admin email leaked in student/public response');
  }
  db.close();
 }finally{proc.kill();fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});}
});

test('admin email is not printed on visible profile card, while a student still sees their own address',()=>{
 const text=fs.readFileSync(path.join(root,'public/app.js'),'utf8');
 const mount={innerHTML:''};
 const ctx={document:{getElementById:()=>mount,addEventListener:()=>{}},window:{scrollTo:()=>{}},setTimeout:()=>{},setInterval:()=>{},console,Intl,Date};
 vm.createContext(ctx);
 vm.runInContext(text.replace(/\nstart\(\);/,'\nglobalThis.__profileTest={state,profile};'),ctx);
 const {state,profile}=ctx.__profileTest;
 state.user={id:'owner',name:'FindAUA Administrator',email:'privateadmin_test@edu.aua.am',moderator:true};
 let html=profile();
 assert.ok(html.includes('FindAUA administrator'));
 assert.ok(html.includes('staff-badge'));
 assert.ok(!html.includes('privateadmin_test@edu.aua.am'));
 state.user={id:'student',name:'Normal Student',email:'normalstudent_test@edu.aua.am',moderator:false,emailVerified:false,rating:{count:0,average:null}};
 html=profile();
 assert.ok(html.includes('normalstudent_test@edu.aua.am'));
});
