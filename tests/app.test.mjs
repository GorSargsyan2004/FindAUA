import {fileURLToPath} from 'node:url';
import {futureNoon} from './future-clock.mjs';
import test, {before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
let child,port,dir,base;
const users={};
async function request(route, method='GET', data=null, key=null){
 const headers={}; if(data!==null)headers['Content-Type']='application/json';if(key)headers.Cookie=users[key]?.cookie||key;
 const response=await fetch(base+'/api'+route,{method,headers,body:data!==null?JSON.stringify(data):undefined});let body=await response.json();return {status:response.status,body,cookie:response.headers.get('set-cookie')};
}
async function register(key){const r=await request('/auth/register','POST',{name:'Student '+key,email:key+'_test@edu.aua.am',password:'Strong1234!'});assert.equal(r.status,201,JSON.stringify(r.body));users[key]={cookie:r.cookie.split(';')[0]};users[key].id=(await request('/session','GET',null,key)).body.user.id;return users[key];}
before(async()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-test-'));port=20000+Math.floor(Math.random()*20000);base=`http://127.0.0.1:${port}`;
 child=spawn(process.execPath,['server.mjs'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,PORT:String(port),FINDAUA_DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('server did not start')),8000);child.stdout.on('data',c=>{if(c.toString().includes('FindAUA running')){clearTimeout(timeout);resolve();}});child.once('error',reject);});
});
after(()=>{child?.kill();fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
test('registration checks AUA email format, password rules and persistent cookie', async()=>{
 assert.equal((await request('/auth/register','POST',{email:'fake@gmail.com',name:'Fake User',password:'abcdefgh'})).status,400);
 assert.equal((await request('/auth/register','POST',{email:'bad@edu.aua.am',name:'Fake User',password:'short'})).status,400);
 await Promise.all(['alpha','beta','gamma','delta'].map(register));
 assert.equal((await request('/session','GET',null,'alpha')).body.user.name,'Student alpha');
 assert.equal((await request('/auth/register','POST',{email:'alpha_test@edu.aua.am',name:'duplicate',password:'abcdefgh'})).status,409);
 assert.equal((await request('/auth/login','POST',{email:'alpha_test@edu.aua.am',password:'wrongpass'})).status,401);
});
const nextQuickSlot=(minutes=30)=>Math.ceil((Date.now()+minutes*60000)/900000)*900000;
let eventId;
test('organizer can create Study event and manage participant capacity/removal',async()=>{
 const start=new Date(futureNoon(1)).toISOString(),end=new Date(futureNoon(1)+3600000).toISOString();
 const created=await request('/events','POST',{title:'Calculus III study group',description:'Past paper practice',category:'Study',startAt:start,endAt:end,capacity:3,location:'AUA Library'},'alpha');assert.equal(created.status,201,JSON.stringify(created.body));eventId=created.body.event.id;
 assert.equal((await request('/events/'+eventId+'/join','POST',{},'beta')).status,200);
 assert.equal((await request('/events/'+eventId+'/join','POST',{},'gamma')).status,200);
 const w=await request('/events/'+eventId+'/join','POST',{},'delta');assert.equal(w.status,200);assert.equal(w.body.waitlisted,true);
 assert.equal((await request('/events/'+eventId+'/remove/'+users.gamma.id,'POST',{},'beta')).status,403);
 assert.equal((await request('/events/'+eventId+'/remove/'+users.gamma.id,'POST',{reason:'Repeated harassment'},'alpha')).status,200);
 assert.equal((await request('/events/'+eventId+'/join','POST',{},'gamma')).status,403);
 assert.equal((await request('/events/'+eventId,'GET',null,'delta')).body.event.state,'joined');
 const e=await request('/events/'+eventId,'GET',null,'alpha');assert.equal(e.body.event.memberCount,3);assert.equal(e.body.event.members.some(m=>m.id===users.gamma.id),false);
});
test('only joined participants can chat; ratings locked before event ends',async()=>{
 assert.equal((await request('/events/'+eventId+'/messages','GET',null,'gamma')).status,403);
 assert.equal((await request('/events/'+eventId+'/messages','POST',{body:'See you there!'},'beta')).status,201);
 const r=await request('/events/'+eventId+'/messages','GET',null,'alpha');assert.equal(r.body.messages[0].body,'See you there!');
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.beta.id,score:5},'alpha')).status,400);
});
test('ratings are anonymous and only for session participants after it ends',async()=>{
 const sqlite=new DatabaseSync(path.join(dir,'findaua.sqlite'));sqlite.prepare('UPDATE events SET start_at=?, end_at=? WHERE id=?').run(Date.now()-7200000,Date.now()-3600000,eventId);sqlite.close();
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.beta.id,score:5},'alpha')).status,200);
 const firstReview=(await request('/users/'+users.beta.id,'GET',null,'alpha')).body.user.rating;assert.equal(firstReview.average,5);
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.beta.id,score:10},'alpha')).status,200);
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.beta.id,score:11},'alpha')).status,400);
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.beta.id,score:4},'delta')).status,200);
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.alpha.id,score:1},'gamma')).status,403);
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.alpha.id,score:1},'alpha')).status,403);
 const eligible=(await request('/rateable','GET',null,'alpha')).body.sessions;assert.equal(eligible[0].participants.some(p=>p.id===users.beta.id),true);
 const beta=(await request('/users/'+users.beta.id,'GET',null,'alpha')).body.user;
 assert.equal(beta.rating.count,2);assert.equal(beta.rating.average,7);
 assert.equal(JSON.stringify(beta).includes(users.alpha.id),false);
});
test('moment submission requires consent, ended event, and participation',async()=>{
 const b={eventId,caption:'Our studying!',image:'data:image/jpeg;base64,'+Buffer.from([0xff,0xd8,0,0,0,0xff,0xd9]).toString('base64'),consent:false};
 assert.equal((await request('/moments','POST',b,'alpha')).status,400);
 assert.equal((await request('/moments','POST',{...b,consent:true},'gamma')).status,403);
});

test('uploads and likes work for finished sessions, with protected photo downloads and reporting',async()=>{
 const raw=fs.readFileSync(new URL('./photo-fixture.jpg',import.meta.url));
 const b={eventId,caption:'Our Calc study group',image:'data:image/jpeg;base64,'+raw.toString('base64'),consent:true};
 const saved=await request('/moments','POST',b,'alpha');assert.equal(saved.status,201,JSON.stringify(saved.body));
 const r=await request('/moments','GET',null,'delta');assert.equal(r.status,200);assert.equal(r.body.moments.length,1);
 const id=r.body.moments[0].id;
 assert.equal((await request('/moments/'+id+'/like','POST',{},'delta')).status,200);
 assert.equal((await request('/moments/'+id+'/comments','POST',{body:'Nice session!'},'alpha')).status,404);
 assert.equal((await request('/moments/'+id+'/comments','GET',null,'delta')).status,404);
 assert.equal((await request('/moments/'+id+'/report','POST',{reason:'Missing permission from a participant'},'delta')).status,200);
 const hidden=(await request('/moments','GET',null,'alpha')).body.moments;assert.ok(hidden.some(m=>m.id===id&&m.hidden===1),'Owner can still see and delete reported photo');
 assert.ok(!(await request('/moments','GET',null,'beta')).body.moments.some(m=>m.id===id),'Other users cannot see reported photo');
 assert.equal((await request('/moments/'+id+'/comments','GET',null,'beta')).status,404);
});

test('Social is the only other event category',async()=>{
 const future=futureNoon(2);
 const r=await request('/events','POST',{title:'Coffee break meet up',description:'Casual coffee',socialActivity:'Coffee & conversation',category:'Social',startAt:new Date(future).toISOString(),endAt:new Date(future+3600000).toISOString(),capacity:6,location:'Café'},'alpha');
 assert.equal(r.status,201);assert.equal(r.body.event.category,'Social');
 const bad=await request('/events','POST',{title:'Campus activity',category:'Campus',startAt:new Date(future).toISOString(),endAt:new Date(future+3600000).toISOString(),capacity:6,location:'AUA'},'alpha');assert.equal(bad.status,400);
});

test('logout invalidates persistent session token',async()=>{
 const cookie=users.beta.cookie;assert.equal((await request('/auth/logout','POST',{},'beta')).status,200);
 assert.equal((await request('/session','GET',null,cookie)).body.user,null);
});

test('rating eligibility expires seven days after session end',async()=>{
 const sqlite=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 sqlite.prepare('UPDATE events SET start_at=?,end_at=? WHERE id=?').run(Date.now()-9*86400000,Date.now()-8*86400000,eventId);
 sqlite.close();
 assert.equal((await request('/events/'+eventId+'/rate','POST',{userId:users.beta.id,score:9},'alpha')).status,400);
 const eligible=(await request('/rateable','GET',null,'alpha')).body.sessions;
 assert.equal(eligible.some(g=>g.id===eventId),false);
});

test('quick meetups are short and appear as quick Study or Social events',async()=>{
 await register('epsilon');
 const start=nextQuickSlot(30);
 const data={title:'Anyone free for coffee?',category:'Social',location:'AUA courtyard',description:'Meet new people',socialActivity:'Coffee & conversation',capacity:4,startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString(),quick:true};
 const created=await request('/events','POST',data,'epsilon');assert.equal(created.status,201,JSON.stringify(created.body));
 assert.equal(created.body.event.quick,true);
 const invalid=await request('/events','POST',{...data,endAt:new Date(start+25*3600000).toISOString()},'epsilon');assert.equal(invalid.status,400);
});

test('recurring study groups are not offered or accepted anymore',async()=>{
 const start=futureNoon(4);
 const data={title:'Weekly calculus study club',category:'Study',location:'AUA Library',description:'Four weeks',capacity:3,startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString(),repeat:'weekly4'};
 const r=await request('/events','POST',data,'epsilon');assert.equal(r.status,400);
 const normal=await request('/events','POST',{...data,repeat:'none'},'epsilon');assert.equal(normal.status,201);assert.equal(normal.body.created,1);
});

test('saved events, automatic waitlists, notifications, and safe leaving',async()=>{
 await Promise.all(['zeta','eta','theta'].map(register));
 const start=futureNoon(3);
 const d={title:'Study group with waitlist',category:'Study',location:'Library',description:'For waitlist tests',capacity:2,startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 const r=await request('/events','POST',d,'epsilon');assert.equal(r.status,201);const id=r.body.event.id;
 assert.equal((await request('/events/'+id+'/save','POST',{},'zeta')).body.saved,true);
 assert.equal((await request('/saved-events','GET',null,'zeta')).body.events.some(e=>e.id===id),true);
 assert.equal((await request('/events/'+id+'/join','POST',{},'zeta')).body.event.state,'joined');
 const wait=await request('/events/'+id+'/join','POST',{},'eta');assert.equal(wait.status,200);assert.equal(wait.body.waitlisted,true);
 assert.equal((await request('/events/'+id,'GET',null,'eta')).body.event.waitPosition,1);
 const wait2=await request('/events/'+id+'/join','POST',{},'theta');assert.equal(wait2.body.waitlisted,true);
 await request('/events/'+id+'/leave','POST',{},'zeta');
 assert.equal((await request('/events/'+id,'GET',null,'eta')).body.event.state,'joined');
 assert.equal((await request('/events/'+id,'GET',null,'theta')).body.event.waitPosition,1);
 const notes=(await request('/notifications','GET',null,'eta')).body;
 assert.equal(notes.items.some(n=>n.kind==='waitlist'),true);
 assert.equal(notes.unread>0,true);
 await request('/notifications/read','POST',{all:true},'eta');
 assert.equal((await request('/notifications','GET',null,'eta')).body.unread,0);
 assert.equal((await request('/events/'+id+'/save','POST',{},'zeta')).body.saved,false);
});

test('blocking, reporting, host removal reasons, and unwanted joins',async()=>{
 const start=futureNoon(2);
 const d={title:'Study together safety test',category:'Study',location:'Library',description:'Safety test',capacity:3,startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 const r=await request('/events','POST',d,'eta');assert.equal(r.status,201);const id=r.body.event.id;
 const beta=await request('/events/'+id+'/join','POST',{},'theta');assert.equal(beta.status,200);
 const denied=await request('/events/'+id+'/remove/'+users.theta.id,'POST',{},'eta');assert.equal(denied.status,400);
 const removal=await request('/events/'+id+'/remove/'+users.theta.id,'POST',{reason:'Disruptive behavior during chat'},'eta');assert.equal(removal.status,200);
 assert.equal((await request('/events/'+id+'/join','POST',{},'theta')).status,403);
 const alert=(await request('/notifications','GET',null,'theta')).body.items;
 assert.equal(alert.some(n=>n.kind==='removed'&&n.message.includes('Reason:')),true);
 const report=await request('/reports','POST',{type:'user',targetId:users.eta.id,reason:'Unwelcome language'},'theta');assert.equal(report.status,201);
 const block=await request('/users/'+users.eta.id+'/block','POST',{},'theta');assert.equal(block.status,200);
 assert.equal((await request('/events','GET',null,'theta')).body.events.some(e=>e.id===id),false);
 assert.equal((await request('/blocks','GET',null,'theta')).body.users.some(v=>v.id===users.eta.id),true);
 assert.equal((await request('/users/'+users.eta.id+'/block','DELETE',null,'theta')).status,200);
 assert.equal((await request('/events','GET',null,'theta')).body.events.some(e=>e.id===id),true);
});


test('closed unlimited events require host approval; rejection is silent, acceptance notifies',async()=>{
 await Promise.all(['iota','kappa','lambda'].map(register));
 const start=futureNoon(2);
 const data={title:'Open-ended private discussion',category:'Social',location:'AUA common room',description:'Approval required',socialActivity:'Meet new people',capacity:0,joinPolicy:'closed',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 const created=await request('/events','POST',data,'iota');assert.equal(created.status,201,JSON.stringify(created.body));const id=created.body.event.id;
 assert.equal(created.body.event.capacity,0);assert.equal(created.body.event.joinPolicy,'closed');
 let r=await request('/events/'+id+'/join','POST',{},'kappa');assert.equal(r.status,200);assert.equal(r.body.requested,true);
 assert.equal(r.body.event.memberCount,1);assert.equal(r.body.event.requested,true);
 assert.equal(r.body.event.pending.length,0,'Members cannot see private join requests');
 assert.equal((await request('/events/'+id+'/messages','GET',null,'kappa')).status,403);
 assert.equal((await request('/events/'+id+'/join','POST',{},'lambda')).body.requested,true);
 let host=(await request('/events/'+id,'GET',null,'iota')).body.event;
 assert.equal(host.pendingCount,2);
 assert.equal(host.pending.some(p=>p.name==='Student lambda'),true);
 const before=(await request('/notifications','GET',null,'kappa')).body.items.length;
 assert.equal((await request('/events/'+id+'/request/'+users.kappa.id+'/decline','POST',{},'iota')).status,200);
 assert.equal((await request('/notifications','GET',null,'kappa')).body.items.length,before,'Declined students receive no alert');
 const accepted=await request('/events/'+id+'/request/'+users.lambda.id+'/approve','POST',{},'iota');
 assert.equal(accepted.status,200);assert.equal(accepted.body.approved,true);
 assert.equal((await request('/events/'+id,'GET',null,'lambda')).body.event.state,'joined');
 assert.ok((await request('/notifications','GET',null,'lambda')).body.items.some(n=>n.kind==='accepted'));
 assert.equal((await request('/events/'+id+'/join','POST',{},'kappa')).body.requested,true,'Student can request again after decline');
 assert.equal((await request('/events/'+id+'/leave','POST',{},'kappa')).status,200);
 assert.equal((await request('/events/'+id,'GET',null,'iota')).body.event.pendingCount,0);
 const removal=await request('/events/'+id+'/remove/'+users.lambda.id,'POST',{reason:'Organizer decision for safety'},'iota');
 assert.equal(removal.status,200);
 assert.ok((await request('/notifications','GET',null,'lambda')).body.items.some(n=>n.kind==='removed'));
});

test('open unlimited events allow instant joining and departure; capped closed events honor capacity',async()=>{
 await Promise.all(['mu','nu','xi'].map(register));
 const start=futureNoon(2);
 const d={title:'Unlimited study hangout',category:'Study',location:'AUA library',description:'Drop in',capacity:0,joinPolicy:'open',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 let out=await request('/events','POST',d,'mu');assert.equal(out.status,201);const id=out.body.event.id;
 assert.equal((await request('/events/'+id+'/join','POST',{},'nu')).body.event.state,'joined');
 assert.equal((await request('/events/'+id+'/join','POST',{},'xi')).body.event.memberCount,3);
 assert.equal((await request('/events/'+id+'/leave','POST',{},'nu')).status,200);
 assert.equal((await request('/events/'+id,'GET',null,'xi')).body.event.members.some(m=>m.id===users.nu.id),false);
 const capped=await request('/events','POST',{...d,title:'Invite-only limited group',capacity:2,joinPolicy:'closed'},'mu');assert.equal(capped.status,201);
 const capid=capped.body.event.id;
 await request('/events/'+capid+'/join','POST',{},'nu');
 await request('/events/'+capid+'/join','POST',{},'xi');
 assert.equal((await request('/events/'+capid+'/request/'+users.nu.id+'/approve','POST',{},'mu')).status,200);
 assert.equal((await request('/events/'+capid+'/request/'+users.xi.id+'/approve','POST',{},'mu')).status,409);
 assert.equal((await request('/events/'+capid,'GET',null,'mu')).body.event.pendingCount,1);
});

test('quick meetups always last one hour and can start only within the next 24 hours',async()=>{
 const start=nextQuickSlot(90);
 const d={title:'Short study sprint',category:'Study',location:'Library',description:'Quick sprint',capacity:0,joinPolicy:'open',quick:true,startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 assert.equal((await request('/events','POST',d,'mu')).status,201);
 assert.equal((await request('/events','POST',{...d,endAt:new Date(start+2*3600000).toISOString()},'mu')).status,400);
 const later=nextQuickSlot(25*60);
 assert.equal((await request('/events','POST',{...d,startAt:new Date(later).toISOString(),endAt:new Date(later+3600000).toISOString()},'mu')).status,400);
 assert.equal((await request('/events','POST',{...d,startAt:new Date(start+60000).toISOString(),endAt:new Date(start+3660000).toISOString()},'mu')).status,400);
});

test('switching a full open event to unlimited automatically admits waiting students',async()=>{
 const start=futureNoon(2);
 const data={title:'Unlimited conversion study',category:'Study',location:'AUA library',description:'Formerly capped',capacity:2,joinPolicy:'open',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 const created=await request('/events','POST',data,'mu');assert.equal(created.status,201);const id=created.body.event.id;
 assert.equal((await request('/events/'+id+'/join','POST',{},'nu')).status,200);
 assert.equal((await request('/events/'+id+'/join','POST',{},'xi')).body.waitlisted,true);
 const updated=await request('/events/'+id,'PATCH',{...data,capacity:0},'mu');assert.equal(updated.status,200,JSON.stringify(updated.body));
 const read=(await request('/events/'+id,'GET',null,'xi')).body.event;
 assert.equal(read.capacity,0);assert.equal(read.state,'joined');assert.equal(read.waitCount,0);
 assert.ok((await request('/notifications','GET',null,'xi')).body.items.some(n=>n.kind==='waitlist'));
});

test('Study sessions ignore redundant course, topic and difficulty metadata and remain searchable by title',async()=>{
 const start=futureNoon(4);
 const base={title:'Multivariable Calculus practice',category:'Study',location:'AUA Library',description:'Working through tricky derivatives',capacity:0,joinPolicy:'closed',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString(),course:'Calculus III',topic:'Directional derivatives',difficulty:'Intermediate',studyFormat:'Problem-solving'};
 const created=await request('/events','POST',base,'mu');assert.equal(created.status,201,JSON.stringify(created.body));
 const id=created.body.event.id;
 assert.equal(created.body.event.course,'');assert.equal(created.body.event.topic,'');assert.equal(created.body.event.studyFormat,'');
 assert.equal(created.body.event.joinPolicy,'closed');
 assert.ok((await request('/events?search=Multivariable%20Calculus','GET',null,'mu')).body.events.some(x=>x.id===id));
 const edited=await request('/events/'+id,'PATCH',{...base,title:'Calculus II study session'},'mu');assert.equal(edited.status,200);
 assert.equal(edited.body.event.title,'Calculus II study session');
});

test('Social events no longer require activity classification and clear legacy metadata',async()=>{
 const start=futureNoon(3);
 const base={title:'Board games after lectures',category:'Social',location:'AUA student lounge',description:'Meet new people',capacity:8,joinPolicy:'open',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString()};
 const created=await request('/events','POST',base,'mu');assert.equal(created.status,201,JSON.stringify(created.body));
 const id=created.body.event.id;assert.equal(created.body.event.socialActivity,'');
 const edited=await request('/events/'+id,'PATCH',{...base,category:'Study',course:'Electricity & Magnetism',topic:'Electric flux'},'mu');
 assert.equal(edited.status,200,JSON.stringify(edited.body));assert.equal(edited.body.event.course,'');
 assert.equal((await request('/events','POST',{...base,socialActivity:'Other'},'mu')).status,201);
 assert.equal((await request('/events','POST',{...base,description:''},'mu')).status,201);
});

test('deployment health responds without exposing private data',async()=>{
 const result=await request('/health');assert.equal(result.status,200);assert.deepEqual(result.body,{ok:true,service:'FindAUA'});
});

test('AUA profile degree program and academic year are saved and returned after sign-in',async()=>{
 const changes={name:'Student alpha',major:'MA in Education',year:'Graduate',bio:'Looking for study groups'};
 assert.equal((await request('/profile','PATCH',changes,'alpha')).status,200);
 const session=await request('/session','GET',null,'alpha');
 assert.equal(session.body.user.major,'MA in Education');
 assert.equal(session.body.user.year,'Graduate');
 assert.equal(session.body.user.bio,'Looking for study groups');
});

test('Quick form API accepts no category, study fields, social type or description, and respects 12-hour restriction when edited',async()=>{
 const start=nextQuickSlot(75);
 const data={title:'Walk after class?',location:'Triangle Park',capacity:0,joinPolicy:'closed',startAt:new Date(start).toISOString(),endAt:new Date(start+3600000).toISOString(),quick:true};
 const created=await request('/events','POST',data,'mu');assert.equal(created.status,201,JSON.stringify(created.body));
 const e=created.body.event;assert.equal(e.quick,true);assert.equal(e.socialActivity,'');assert.equal(e.category,'Social');assert.equal(e.joinPolicy,'closed');
 const found=(await request('/events','GET',null,'nu')).body.events.find(v=>v.id===e.id);assert.equal(found.quick,true);
 const changed=await request('/events/'+e.id,'PATCH',{...data,title:'Chess right now'},'mu');assert.equal(changed.status,200,JSON.stringify(changed.body));
 assert.equal((await request('/events/'+e.id,'PATCH',{...data,endAt:new Date(start+2*3600000).toISOString()},'mu')).status,400);
 const late=await request('/events/'+e.id,'PATCH',{...data,startAt:new Date(Date.now()+25*3600000).toISOString(),endAt:new Date(Date.now()+26*3600000).toISOString()},'mu');assert.equal(late.status,400);
});

test('regular multi-day event repeats one daily session, ending in the Armenian calendar year',async()=>{
 const year=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Yerevan',year:'numeric'}).format(new Date()));
 const start=futureNoon(2), firstEnd=start+3600000;
 const lastDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(start+5*86400000));
 const data={title:'Multi-day open study project',category:'Study',description:'Group research',location:'AUA Library',capacity:0,joinPolicy:'open',startAt:new Date(start).toISOString(),endAt:new Date(firstEnd+5*86400000).toISOString(),dailyRepeat:true,dailyUntil:lastDay};
 const r=await request('/events','POST',data,'mu');assert.equal(r.status,201,JSON.stringify(r.body));assert.equal(r.body.event.recurring,true);
 assert.equal(r.body.event.dailyUntil,lastDay);
 assert.equal((await request('/events','POST',{...data,dailyRepeat:false,dailyUntil:null},'mu')).status,400,'Cross-day one-off rejected');
 const later=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(start+8*86400000));
 const updated=await request('/events/'+r.body.event.id,'PATCH',{...data,endAt:new Date(firstEnd+8*86400000).toISOString(),dailyUntil:later},'mu');assert.equal(updated.status,200,JSON.stringify(updated.body));
 const afterYear=new Date(Date.UTC(year+1,0,1,0,0,0));
 assert.equal((await request('/events','POST',{...data,endAt:afterYear.toISOString()},'mu')).status,400);
});

test('public feed lists real sessions but hides attendee names, emails and join requests',async()=>{
 const publicList=await request('/public/events');assert.equal(publicList.status,200);
 assert.ok(publicList.body.events.length>0);
 const live=publicList.body.events[0];
 assert.ok(live.title&&live.hostName&&live.memberCount>=1);
 assert.ok(!live.members || live.members.length===0,'Attendee identities are private');
 assert.equal(JSON.stringify(publicList.body).includes('@edu.aua.am'),false);
 assert.ok(!live.pendingCount,'Requests are private');
 const details=await request('/public/events/'+live.id);assert.equal(details.status,200);
 assert.equal(details.body.event.id,live.id);
 assert.equal((await request('/events')).status,401,'Private member endpoint stays protected');
 assert.equal((await request('/events/'+live.id+'/join','POST',{})).status,401,'Guests cannot join');
 assert.equal((await request('/events','POST',{})).status,401,'Guests cannot create events');
});

test('public moments require visibility consent; guests see images and cannot comment or like',async()=>{
 const raw=fs.readFileSync(new URL('./photo-fixture.jpg',import.meta.url));
 const contents='data:image/jpeg;base64,'+raw.toString('base64');
 const old=await request('/public/moments');assert.equal(old.status,200);
 assert.equal(old.body.moments.length,0,'Prior private images must not become public');
 // Each student may upload only one image per completed event. Use a distinct session.
 const publicEventId='qa-public-moment-'+Date.now();
 const db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 db.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(publicEventId,users.alpha.id,'Study','Public moment test session','QA','Library',Date.now()-7200000,Date.now()-3600000,0,'active',Date.now()-9000000);
 db.prepare("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?)").run(publicEventId,users.alpha.id,Date.now()-9000000);
 db.close();
 const saved=await request('/moments','POST',{eventId:publicEventId,caption:'Publicly shared study memory',image:contents,consent:true,publicConsent:true},'alpha');
 assert.equal(saved.status,201,JSON.stringify(saved.body));
 const listing=await request('/public/moments');assert.equal(listing.status,200);
 const photo=listing.body.moments.find(m=>m.caption==='Publicly shared study memory');assert.ok(photo,'New photo should be publicly visible');
 assert.ok(photo.image.startsWith('/api/public/moments/'));
 const response=await fetch(base+photo.image);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/jpeg');
 const oldMember=(await request('/moments','GET',null,'alpha')).body.moments.find(m=>m.id!==photo.id);
 if(oldMember)assert.equal((await fetch(base+'/api/public/moments/'+oldMember.id+'/image')).status,404);
 assert.equal((await request('/public/moments/'+photo.id+'/comments')).status,404);
 assert.equal((await request('/moments/'+photo.id+'/like','POST',{})).status,401);
 assert.equal((await request('/moments/'+photo.id+'/comments','POST',{body:'Guest comment'})).status,401);
});
