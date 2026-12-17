import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

async function withServer(t){
 const data=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v810-'));
 const sock=net.createServer();await new Promise(resolve=>sock.listen(0,'127.0.0.1',resolve));const port=sock.address().port;await new Promise(resolve=>sock.close(resolve));
 const proc=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:data,FINDAUA_HOST:'127.0.0.1',PORT:String(port),NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
 let logs='';proc.stderr.on('data',chunk=>logs+=chunk);t.after(()=>{proc.kill();fs.rmSync(data,{force:true,recursive:true,maxRetries:20,retryDelay:100});});
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('Server did not start: '+logs)),12000);proc.stdout.on('data',chunk=>{logs+=chunk;if(logs.includes('FindAUA running')){clearTimeout(timeout);resolve();}});proc.on('exit',code=>{clearTimeout(timeout);reject(new Error('Server exited '+code+': '+logs));});});
 const base='http://127.0.0.1:'+port;
 const api=async(route,{cookie='',method='GET',body}={})=>{
  const res=await fetch(base+'/api'+route,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const contentType=res.headers.get('content-type')||'';
  return {status:res.status,body:contentType.includes('json')?await res.json():await res.text(),cookie:(res.headers.get('set-cookie')||'').split(';')[0]};
 };
 return {base,api};
}
function openEvents(t,base,cookie=''){
 const controller=new AbortController();const frames=[];const pending=[];let stopped=false;
 t.after(()=>controller.abort());
 const ready=(async()=>{
  const res=await fetch(base+'/api/live',{headers:cookie?{Cookie:cookie}:{},signal:controller.signal});
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-type')||'',/text\/event-stream/);
  assert.match(res.headers.get('cache-control')||'',/no-transform/);
  const reader=res.body.getReader();let buffer='';const decoder=new TextDecoder();
  (async()=>{try{while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let split;while((split=buffer.indexOf('\n\n'))>=0){const raw=buffer.slice(0,split).replaceAll('\r','');buffer=buffer.slice(split+2);let kind='message',data='';for(const part of raw.split('\n')){if(part.startsWith('event:'))kind=part.slice(6).trim();if(part.startsWith('data:'))data+=part.slice(5).trim();}if(!data)continue;const msg={kind,body:JSON.parse(data)};const waiterIndex=pending.findIndex(waiter=>waiter.kind===kind);if(waiterIndex>=0)pending.splice(waiterIndex,1)[0].resolve(msg);else frames.push(msg);}}}catch(e){if(!stopped&&e.name!=='AbortError')console.error('SSE reader error:',e);}})();
  return res;
 })();
 return {
  ready,
  next:async(kind='update',timeoutMs=4500)=>{
   await ready;const existing=frames.findIndex(f=>f.kind===kind);if(existing>=0)return frames.splice(existing,1)[0];
   return await new Promise((resolve,reject)=>{const waiter={kind,resolve:v=>{clearTimeout(timer);resolve(v)}};pending.push(waiter);const timer=setTimeout(()=>{const i=pending.indexOf(waiter);if(i>=0)pending.splice(i,1);reject(new Error(`Timed out awaiting live ${kind}; got ${JSON.stringify(frames)}`));},timeoutMs);});
  },
  close:()=>{stopped=true;controller.abort();},
  drain:()=>frames.splice(0),
 };
}

test('live SSE invalidates public event feeds, participant rosters, private chats, notification badges, and photos across browsers',async t=>{
 const {base,api}=await withServer(t);
 const reg=async(n)=>{const r=await api('/auth/register',{method:'POST',body:{name:`Live Student ${n}`,email:`live${n}_student@edu.aua.am`,password:'StrongPassword2026!'}});assert.equal(r.status,201,JSON.stringify(r.body));return r.cookie;};
 const host=await reg(1),member=await reg(2);
 const guestEvents=openEvents(t,base);const hostEvents=openEvents(t,base,host);const memberEvents=openEvents(t,base,member);
 for(const s of [guestEvents,hostEvents,memberEvents])await s.next('ready');
 const started=Date.now()+3*3600000;
 const made=await api('/events',{cookie:host,method:'POST',body:{title:'Live Sync Campus Study',category:'Study',location:'Library',capacity:0,startAt:new Date(started).toISOString(),endAt:new Date(started+3600000).toISOString()}});
 assert.equal(made.status,201,JSON.stringify(made.body));const id=made.body.event.id;
 const changes=await Promise.all([guestEvents.next(),hostEvents.next(),memberEvents.next()]);
 for(const msg of changes){assert.ok(msg.body.topics.includes('events'));assert.ok(msg.body.topics.includes('notifications'));assert.doesNotMatch(JSON.stringify(msg),/Campus Study|student@edu.aua.am|password|cookie|session/i);}
 const list=await api('/public/events');assert.ok(list.body.events.some(e=>e.id===id));
 const joined=await api(`/events/${id}/join`,{cookie:member,method:'POST',body:{}});assert.equal(joined.status,200);
 const joinUpdate=await guestEvents.next();assert.ok(joinUpdate.body.topics.includes('events'));
 const roster=await api('/public/events/'+id);assert.equal(roster.body.event.memberCount,2);
 // Drain earlier join notifications before checking a new chat message.
 hostEvents.drain();memberEvents.drain();
 const written=await api(`/events/${id}/messages`,{cookie:host,method:'POST',body:{body:'Hello live chat, with private student content'}});
 assert.equal(written.status,201,JSON.stringify(written.body));
 const chatUpdate=await memberEvents.next();assert.ok(chatUpdate.body.topics.includes('chat'));
 assert.ok(chatUpdate.body.topics.includes('notifications'));
 assert.doesNotMatch(JSON.stringify(chatUpdate),/private student content/);
 assert.equal((await api(`/events/${id}/messages`)).status,401);
 assert.ok((await api(`/events/${id}/messages`,{cookie:member})).body.messages.some(x=>x.body.includes('Hello live chat')));
 const photo='data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'tests/photo-fixture.jpg')).toString('base64');
 const posted=await api('/moments',{cookie:host,method:'POST',body:{caption:'New live campus image',publicConsent:true,image:photo}});
 assert.equal(posted.status,201,JSON.stringify(posted.body));
 let photoUpdate;for(let i=0;i<4;i++){photoUpdate=await guestEvents.next();if(photoUpdate.body.topics.includes('moments'))break;}assert.ok(photoUpdate.body.topics.includes('moments'));
 const gallery=await api('/public/moments');assert.ok(gallery.body.moments.some(m=>m.caption==='New live campus image'));
 guestEvents.close();hostEvents.close();memberEvents.close();
});

test('live SSE survives a reconnect, enforces the per-user connection cap, and does not broadcast rejected writes',async t=>{
 const {base,api}=await withServer(t);
 const r=await api('/auth/register',{method:'POST',body:{name:'Live Limit User',email:'live_limit@edu.aua.am',password:'StrongPassword2026!'}});assert.equal(r.status,201);
 const streams=Array.from({length:4},()=>openEvents(t,base,r.cookie));
 for(const stream of streams)await stream.next('ready');
 const limited=await fetch(base+'/api/live',{headers:{Cookie:r.cookie}});assert.equal(limited.status,503);
 // End one connection, then verify the browser can reconnect without reloading.
 streams[0].close();await new Promise(r=>setTimeout(r,80));
 const reconnected=openEvents(t,base,r.cookie);await reconnected.next('ready');await new Promise(r=>setTimeout(r,300));reconnected.drain();
 const denied=await api('/events',{cookie:r.cookie,method:'POST',body:{title:'Invalid event without location'}});assert.notEqual(denied.status,201);
 await new Promise(r=>setTimeout(r,400));
 assert.equal(reconnected.drain().filter(m=>m.kind==='update').length,0,'Failed writes cannot trigger updates');
 const starts=Date.now()+2*3600000;
 const good=await api('/events',{cookie:r.cookie,method:'POST',body:{title:'Valid New Event',category:'Study',location:'Library',capacity:0,startAt:new Date(starts).toISOString(),endAt:new Date(starts+3600000).toISOString()}});assert.equal(good.status,201);
 assert.ok((await reconnected.next()).body.topics.includes('events'));
 streams.forEach(x=>x.close());reconnected.close();
});

test('frontend live synchronization debounces changes, preserves active forms and updates public and private views',()=>{
 const app=fs.readFileSync(path.join(root,'public/app.js'),'utf8');const server=fs.readFileSync(path.join(root,'server.mjs'),'utf8');
 assert.match(app,/new EventSource\('\/api\/live'\)/);
 assert.match(app,/liveTopicsPending=new Set\(\)/);
 assert.match(app,/if\(!state\.modal/);
 assert.match(app,/loadChat\(state\.selectedEvent\.id,\{quiet:true\}\)/);
 assert.match(app,/updateLiveDiscoverExtras/);
 assert.match(app,/document\.visibilityState==='visible'/);
 assert.match(server,/Cache-Control':'no-cache, no-store, no-transform'/);
 assert.match(server,/if\(res\.statusCode>=200&&res\.statusCode<300\)publishLive\(topics\)/);
});
