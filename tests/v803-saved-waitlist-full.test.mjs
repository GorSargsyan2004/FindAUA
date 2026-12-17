import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=fs.readFileSync(path.join(root,'public/app.js'),'utf8');
const markup=fs.readFileSync(path.join(root,'public/index.html'),'utf8');

test('event FULL badge uses capacity, is absent on unlimited and when space opens',()=>{
 const helper=source.slice(source.indexOf('function eventIsFull('),source.indexOf('function activityStatusTags('));
 const {eventIsFull,fullTag}=Function(helper+'; return {eventIsFull,fullTag};')();
 const e={status:'active',capacity:2,memberCount:2,endAt:Date.now()+3600000};
 assert.equal(eventIsFull(e),true);assert.match(fullTag(e),/>FULL</);
 e.memberCount=1;assert.equal(eventIsFull(e),false);assert.equal(fullTag(e),'');
 e.capacity=0;e.memberCount=10;assert.equal(fullTag(e),'');
 e.capacity=2;e.memberCount=2;e.status='cancelled';assert.equal(fullTag(e),'');
 e.status='active';e.endAt=Date.now()-3600000;assert.equal(fullTag(e),'');
 assert.match(source,/Saved &amp; Waitlist/);
 assert.match(source,/Waitlisted events/);
 assert.match(source,/waitingIds=new Set/);
 assert.match(source,/setInterval\(syncVisibleEventCapacity,60000\)/);
 assert.match(markup,/8\.0\.18-discover-actions/);
});

test('My Activities separates saved from waitlisted and identifies dual-status events',()=>{
 const section=source.slice(source.indexOf('function activities(){'),source.indexOf('\nfunction ',source.indexOf('function activities(){')+15));
 const tagsCode=source.slice(source.indexOf('function activityStatusTags('),source.indexOf('function eventCard('));
 const render=Function('state','eventCard','empty','dayparts','h','icon',tagsCode+'\n'+section+'\nreturn activities();');
 const base={startAt:Date.now()+3600000,endAt:Date.now()+7200000,status:'active',title:'Demo',category:'Study',location:'Library',id:'unique'};
 const state={myEvents:[],savedEvents:[{...base,id:'s'},{...base,id:'both'}],waitlistedEvents:[{...base,id:'both',saved:true,waitlisted:true},{...base,id:'w',waitlisted:true,saved:false}]};
 const html=render(state,(event,_,kind)=>`[${kind}:${event.id}]`,()=>'<p>EMPTY</p>',()=>({d:'1',m:'NOV'}),value=>String(value),()=>'<svg/>');
 assert.match(html,/Saved &amp; Waitlist/);
 assert.match(html,/1 saved · 2 waitlisted/);
 assert.match(html,/\[saved:s\]/);
 assert.doesNotMatch(html,/\[saved:both\]/);
 assert.match(html,/\[waitlist:both\]/);
 assert.match(html,/\[waitlist:w\]/);
 const {activityStatusTags}=Function(tagsCode+';return {activityStatusTags};')();
 const tags=activityStatusTags;
 assert.equal(activityStatusTags({...base,saved:false},null),'','Joined without bookmark must have no SAVED indicator');
 assert.match(activityStatusTags({...base,saved:true},null),/>SAVED</,'Saved event must show its label in Discover and My Activities');
 assert.match(tags({...base,saved:true},'waitlist'),/WAITLISTED/);
 assert.match(tags({...base,saved:true},'waitlist'),/SAVED/);
 assert.doesNotMatch(tags({...base,saved:false},'waitlist'),/>SAVED</);
});

test('saved and waitlisted lists are distinct and update when a waitlist member leaves',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v803-saved-waitlist-'));
 const srv=net.createServer();await new Promise(r=>srv.listen(0,'127.0.0.1',r));const port=srv.address().port;srv.close();
 const base=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:tmp,PORT:String(port),FINDAUA_HOST:'127.0.0.1',NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
 t.after(()=>{child.kill();fs.rmSync(tmp,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 let stderr='';child.stderr.on('data',data=>stderr+=data);
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Server startup timeout: '+stderr)),10000);child.stdout.on('data',data=>{if(data.toString().includes('FindAUA running')){clearTimeout(timer);resolve();}});child.once('exit',code=>reject(new Error('Server exited '+code+': '+stderr)));});
 async function request(url,{cookie,method='GET',body}={}){
  const res=await fetch(base+'/api'+url,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  return {status:res.status,body:await res.json(),cookie:(res.headers.get('set-cookie')||'').split(';')[0]};
 }
 async function signup(name,slug){const r=await request('/auth/register',{method:'POST',body:{name,email:slug+'_wtest@edu.aua.am',password:'StrongPassword123!'}});assert.equal(r.status,201,JSON.stringify(r.body));const v=await request('/session',{cookie:r.cookie});return {id:v.body.user.id,cookie:r.cookie};}
 const host=await signup('Waitlist Host Test','v803waitowner');const second=await signup('Waitlist Second Test','v803waitsecond');const watcher=await signup('Waitlist Watcher Test','v803watcher');
 const db=new DatabaseSync(path.join(tmp,'findaua.sqlite'));
 const when=Date.now(),id=crypto.randomUUID(),unlimited=crypto.randomUUID();
 const insert=db.prepare(`INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
 insert.run(id,host.id,'Study','Full Capacity Test','Testing','Library',when+7200000,when+10800000,2,'active',when);
 insert.run(unlimited,host.id,'Social','Unlimited Capacity Test','Testing','Library',when+7200000,when+10800000,0,'active',when);
 const join=db.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES (?,?,'joined',?)");
 join.run(id,host.id,when);join.run(id,second.id,when);
 db.prepare('INSERT INTO saved_events(event_id,user_id) VALUES(?,?)').run(id,watcher.id);
 db.prepare('INSERT INTO saved_events(event_id,user_id) VALUES(?,?)').run(unlimited,watcher.id);
 db.prepare('INSERT INTO event_waitlist(event_id,user_id,created_at) VALUES(?,?,?)').run(id,watcher.id,when);
 db.close();
 let result=await request('/saved-events',{cookie:watcher.cookie});assert.equal(result.status,200,JSON.stringify(result.body));
 assert.deepEqual(new Set(result.body.events.map(e=>e.id)),new Set([id,unlimited]));
 assert.deepEqual(result.body.waitlistedEvents.map(e=>e.id),[id]);
 assert.equal(result.body.waitlistedEvents[0].saved,true);
 assert.equal(result.body.waitlistedEvents[0].waitlisted,true);
 assert.equal(result.body.waitlistedEvents[0].memberCount,2);
 assert.equal(result.body.waitlistedEvents[0].capacity,2);
 result=await request('/public/events');const publiclyFull=result.body.events.find(e=>e.id===id);assert.equal(publiclyFull.memberCount,2);
 const left=await request(`/events/${id}/leave`,{cookie:watcher.cookie,method:'POST',body:{}});
 assert.equal(left.status,200,JSON.stringify(left.body));
 result=await request('/saved-events',{cookie:watcher.cookie});assert.deepEqual(result.body.waitlistedEvents,[]);
 assert.equal(result.body.events.find(e=>e.id===id).saved,true);
 const vacancy=await request(`/events/${id}/leave`,{cookie:second.cookie,method:'POST',body:{}});assert.equal(vacancy.status,200,JSON.stringify(vacancy.body));
 result=await request('/saved-events',{cookie:watcher.cookie});assert.equal(result.body.events.find(e=>e.id===id).memberCount,1);

 // Participant roster is public in event details for all event types, but
 // pending join requests and waitlist identities remain inaccessible.
 const closed=crypto.randomUUID(),quick=crypto.randomUUID();
 const db2=new DatabaseSync(path.join(tmp,'findaua.sqlite'));
 const special=db2.prepare(`INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at,join_policy,is_quick) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
 special.run(closed,host.id,'Study','Approval required session','Test','AUA Library',when+7200000,when+10800000,3,'active',when,'closed',0);
 special.run(quick,host.id,'Social','Quick meetup roster','Test','AUA Cafeteria',when+7200000,when+10800000,3,'active',when,'open',1);
 db2.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES (?,?,?,?)").run(closed,host.id,'joined',when);
 db2.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES (?,?,?,?)").run(quick,host.id,'joined',when);
 db2.close();
 const requestJoin=await request(`/events/${closed}/join`,{cookie:watcher.cookie,method:'POST',body:{}});
 assert.equal(requestJoin.status,200);assert.equal(requestJoin.body.requested,true);
 const approvedGuest=await request(`/public/events/${closed}`);
 assert.equal(approvedGuest.status,200);assert.equal(approvedGuest.body.event.members.length,1);
 assert.equal(approvedGuest.body.event.members[0].id,host.id);
 assert.equal(approvedGuest.body.event.pendingCount,0);
 assert.ok(!('pending' in approvedGuest.body.event)||approvedGuest.body.event.pending.length===0);
 const quickJoin=await request(`/events/${quick}/join`,{cookie:second.cookie,method:'POST',body:{}});
 assert.equal(quickJoin.status,200);
 const quickGuest=await request(`/public/events/${quick}`);
 assert.equal(quickGuest.status,200);assert.equal(quickGuest.body.event.quick,true);
 assert.deepEqual(new Set(quickGuest.body.event.members.map(m=>m.id)),new Set([host.id,second.id]));
 for(const member of quickGuest.body.event.members){assert.ok(!Object.hasOwn(member,'email'));assert.ok(!Object.hasOwn(member,'passwordHash'));}
 let secondJoined=(await request('/my-events',{cookie:second.cookie})).body.events.find(e=>e.id===quick);
 assert.equal(secondJoined.state,'joined');assert.equal(secondJoined.saved,false,'Join must never auto-bookmark');
 let secondDetail=(await request(`/events/${quick}`,{cookie:second.cookie})).body.event;
 assert.equal(secondDetail.saved,false);
 let saveResult=await request(`/events/${quick}/save`,{cookie:second.cookie,method:'POST',body:{saved:true}});
 assert.equal(saveResult.status,200);assert.equal(saveResult.body.saved,true);
 secondJoined=(await request('/my-events',{cookie:second.cookie})).body.events.find(e=>e.id===quick);
 assert.equal(secondJoined.saved,true,'An explicit bookmark appears in joined list');
 const secondFeed=(await request('/events',{cookie:second.cookie})).body.events.find(e=>e.id===quick);
 assert.equal(secondFeed.saved,true,'An explicit bookmark appears in Discover');
 saveResult=await request(`/events/${quick}/save`,{cookie:second.cookie,method:'POST',body:{saved:false}});
 assert.equal(saveResult.body.saved,false);
 secondJoined=(await request('/my-events',{cookie:second.cookie})).body.events.find(e=>e.id===quick);
 assert.equal(secondJoined.saved,false,'Removing bookmark must clear SAVED status');
});

test('event title FULL suffix wraps together and title never scrolls',()=>{
 const css=fs.readFileSync(path.join(root,'public/styles.css'),'utf8');
 const titleCode=source.slice(source.indexOf('function eventIsFull('),source.indexOf('function activityStatusTags('));
 const {eventTitleWithFull}=Function('h',titleCode+';return {eventTitleWithFull};')(v=>String(v).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])));
 const item={title:'Complicated student experiment event for geometry and electric fields',status:'active',endAt:Date.now()+600000,memberCount:2,capacity:2};
 const full=eventTitleWithFull(item);
 assert.match(full,/class="event-title-tail"/);assert.match(full,/>FULL<\/span>/);
 assert.ok(full.indexOf('FULL')>full.indexOf('fields'));
 assert.doesNotMatch(eventTitleWithFull({...item,capacity:0}),/FULL/);
 assert.match(css,/\.event-card \.event-title \.event-title-tail/);
 assert.match(css,/\.modal-head h2 \{max-height:none; overflow:visible/);
});
