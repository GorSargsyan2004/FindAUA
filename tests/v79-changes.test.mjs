import {fileURLToPath} from 'node:url';
import {futureNoon} from './future-clock.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';

const root=fileURLToPath(new URL('../',import.meta.url));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v79-'));
let child,base,admin,host,joined,outsider,ids={};
function db(){return new DatabaseSync(path.join(tmp,'findaua.sqlite'));}
async function request(url,{method='GET',data,cookie,raw=false}={}){
 const headers={...(data!==undefined?{'Content-Type':'application/json'}:{}),...(cookie?{'Cookie':cookie}:{})};
 const r=await fetch(base+'/api'+url,{method,headers,body:data===undefined?undefined:JSON.stringify(data)});
 return {status:r.status,body:raw?await r.arrayBuffer():await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};
}
async function signup(name,slug){
 const r=await request('/auth/register',{method:'POST',data:{name,email:slug+'_test@edu.aua.am',password:'StrongPassword123!'}});
 assert.equal(r.status,201,JSON.stringify(r.body));const me=await request('/session',{cookie:r.cookie});return {id:me.body.user.id,cookie:r.cookie};
}
async function prepare(){
 const server=net.createServer();await new Promise(done=>server.listen(0,'127.0.0.1',done));const port=server.address().port;server.close();
 base='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:tmp,PORT:String(port),FINDAUA_HOST:'127.0.0.1',NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
 let stderr='';child.stderr.on('data',x=>stderr+=x);
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Server did not start: '+stderr)),12000);child.stdout.on('data',x=>{if(x.toString().includes('FindAUA running')){clearTimeout(timer);resolve();}});child.on('exit',c=>reject(new Error('Server exit '+c+': '+stderr)));});
 admin=await signup('V79 Admin','v79admin');host=await signup('V79 Host','v79host');joined=await signup('V79 Joined','v79joined');outsider=await signup('V79 Outsider','v79outsider');
 const d=db();d.prepare('UPDATE users SET moderator=1 WHERE id=?').run(admin.id);
 const timestamp=Date.now(), future=timestamp+5*3600000,finished=timestamp-2*3600000;
 const stmt=d.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
 for(const [name,created,start,loc] of [['new',timestamp,future+3600000,'Library'],['old',timestamp-100000,future+7200000,'Aquarium'],['past',timestamp-10000,finished,'PAB']]){
  const id=ids[name]=crypto.randomUUID();stmt.run(id,host.id,'Study','v79 '+name+' session','Test event',loc,start,start+3600000,10,'active',created);
  d.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(id,host.id,created);
 }
 // An ended session must end in the past for photo posting.
 d.prepare('UPDATE events SET end_at=?,start_at=? WHERE id=?').run(timestamp-3600000,timestamp-7200000,ids.past);
 d.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(ids.new,joined.id,timestamp);
 d.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(ids.past,joined.id,timestamp-7200000);
 d.close();
}
test('v7.9 server privacy, sorting, photo ownership and administrator gallery',async t=>{
 await prepare();t.after(()=>{child.kill();fs.rmSync(tmp,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 await t.test('event detail rosters are visible to guests and nonmembers, while feeds hide names',async()=>{
  const pub=await request('/public/events');assert.equal(pub.status,200);assert.ok(pub.body.events.length>=2);assert.ok(pub.body.events.every(e=>!e.members||e.members.length===0));
  const guest=await request('/public/events/'+ids.new);assert.equal(guest.status,200);assert.equal(guest.body.event.memberCount,2);assert.equal(guest.body.event.members.length,2);assert.ok(guest.body.event.members.every(m=>!Object.hasOwn(m,'email')));
  const stranger=await request('/events/'+ids.new,{cookie:outsider.cookie});assert.equal(stranger.body.event.members.length,2);assert.equal(stranger.body.event.memberCount,2);
  const insider=await request('/events/'+ids.new,{cookie:joined.cookie});assert.equal(insider.body.event.members.length,2);
 });
 await t.test('feed newest created first; preset filters exact and online creation denied',async()=>{
  const out=await request('/public/events?search=v79');assert.equal(out.status,200);
  const list=out.body.events;assert.equal(list[0]?.id,ids.new,'Newest event is first');assert.ok(list.some(x=>x.id===ids.old),'Older upcoming event is present');
  const library=await request('/public/events?place=Library');assert.ok(library.body.events.every(x=>x.location==='Library'));assert.ok(library.body.events.some(x=>x.id===ids.new));
  assert.ok(!(await request('/public/events?place=Aquarium')).body.events.some(x=>x.id===ids.new));
  const start=new Date(futureNoon(1)).toISOString(),end=new Date(futureNoon(1)+3600000).toISOString();
  assert.equal((await request('/events',{method:'POST',cookie:host.cookie,data:{category:'Study',title:'At the Library',location:'Library',startAt:start,endAt:end,capacity:0}})).status,201);
  assert.equal((await request('/events',{method:'POST',cookie:host.cookie,data:{category:'Study',title:'Custom location event',location:'My Studio',startAt:start,endAt:end,capacity:0}})).status,201);
  assert.equal((await request('/events',{method:'POST',cookie:host.cookie,data:{category:'Study',title:'No video sessions',location:'Online Zoom',startAt:start,endAt:end,capacity:0}})).status,400);
 });
 let photo;
 await t.test('photo can be uploaded; comments are disabled; admin can browse every photo',async()=>{
  const raw=fs.readFileSync(path.join(root,'tests/photo-fixture.jpg'));
  const r=await request('/moments',{method:'POST',cookie:joined.cookie,data:{eventId:ids.past,caption:'v79 photo test',consent:true,publicConsent:true,image:'data:image/jpeg;base64,'+raw.toString('base64')}});
  assert.equal(r.status,201,JSON.stringify(r.body));
  const gallery=await request('/moments',{cookie:joined.cookie});photo=gallery.body.moments.find(x=>x.caption==='v79 photo test');assert.ok(photo);
  assert.equal((await request('/moments/'+photo.id+'/comments',{method:'POST',cookie:joined.cookie,data:{body:'No comments'}})).status,404);
  assert.equal((await request('/public/moments/'+photo.id+'/comments')).status,404);
  assert.equal((await request('/admin/moments',{cookie:outsider.cookie})).status,403);
  const adminList=await request('/admin/moments',{cookie:admin.cookie});assert.equal(adminList.status,200,JSON.stringify(adminList.body));
  const entry=adminList.body.moments.find(x=>x.id===photo.id);assert.ok(entry);assert.equal(entry.image,`/api/admin/moments/${photo.id}/image`);
  assert.equal((await request(entry.image.slice(4),{cookie:admin.cookie,raw:true})).status,200);
  assert.equal((await request(entry.image.slice(4),{cookie:outsider.cookie})).status,403);
 });
 await t.test('reported photo remains removable by owner even while hidden',async()=>{
  assert.equal((await request('/moments/'+photo.id+'/report',{method:'POST',cookie:outsider.cookie,data:{reason:'Please check consent'}})).status,200);
  const owner=await request('/moments',{cookie:joined.cookie});assert.equal(owner.body.moments.find(x=>x.id===photo.id).hidden,1);
  assert.ok(!(await request('/moments',{cookie:outsider.cookie})).body.moments.some(x=>x.id===photo.id));
  assert.equal((await request('/moments/'+photo.id,{method:'DELETE',cookie:outsider.cookie})).status,404);
  assert.equal((await request('/moments/'+photo.id,{method:'DELETE',cookie:joined.cookie})).status,200);
  assert.equal((await request('/admin/moments',{cookie:admin.cookie})).body.moments.some(x=>x.id===photo.id),false);
  const d=db();assert.equal(d.prepare('SELECT count(*) n FROM reports WHERE target_id=?').get(photo.id).n,0);d.close();
 });
 await t.test('client exposes v7.9 controls and saved icon fill',()=>{
  const js=fs.readFileSync(path.join(root,'public/app.js'),'utf8'),css=fs.readFileSync(path.join(root,'public/styles.css'),'utf8');
  for(const location of ['Library','Aquarium','Triangular Park','PAB','AUA Main','LAB','AUA Gym','Cafeteria'])assert.ok(js.includes(location));
  assert.ok(js.includes("e.endAt<=Date.now()&&e.endAt>Date.now()-30*86400000&&e.status==='active'"));
  assert.ok(!js.includes('data-action="moment-comments"'));
  assert.ok(js.includes('data-action="delete-moment"'));
  assert.ok(js.includes('hour:\'2-digit\',minute:\'2-digit\''));
  assert.ok(css.includes('.event-save.on .icon'));
  assert.ok(js.includes("getElementById(type==='moments'?'admin-photos':'admin-'+type)"),'Admin Moments fetch renders into the actual photo gallery element');
 });
});
