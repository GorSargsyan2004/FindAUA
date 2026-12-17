import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const source=fs.readFileSync(path.join(root,'server.mjs'),'utf8');
const html=fs.readFileSync(path.join(root,'public/app.js'),'utf8');
const css=fs.readFileSync(path.join(root,'public/styles.css'),'utf8');

const armenianKey=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at)).replaceAll('/','-');
const saturday=Date.parse('2026-10-31T09:00:00Z');
const sunday=Date.parse('2026-11-01T09:00:00Z');
const monday=Date.parse('2026-11-02T09:00:00Z');
const tuesday=Date.parse('2026-11-03T09:00:00Z');
const streakCode=source.slice(source.indexOf('function weekdayOfKey('),source.indexOf('function avatarUrl('));
assert.ok(streakCode.length>300);
function streak(days,timestamp){
 const funcs=Function('sql','dailyKey','now',streakCode+';return {photoStreak,streakRecord,weekendFrozen};')((query)=>days.map(day=>({day})),armenianKey,()=>timestamp);
 return {streak:funcs.photoStreak('id'),best:funcs.streakRecord('id').best,freeze:funcs.weekendFrozen()};
}
test('weekend freezes photo streak, Monday carries Friday, missing Monday breaks on Tuesday',()=>{
 assert.deepEqual(streak(['2026-10-30'],saturday),{streak:1,best:1,freeze:true});
 assert.deepEqual(streak(['2026-10-30'],sunday),{streak:1,best:1,freeze:true});
 assert.deepEqual(streak(['2026-10-30'],monday),{streak:1,best:1,freeze:false});
 assert.deepEqual(streak(['2026-10-30'],tuesday),{streak:0,best:1,freeze:false});
 assert.deepEqual(streak(['2026-11-02','2026-10-30'],tuesday),{streak:2,best:2,freeze:false});
 assert.deepEqual(streak(['2026-10-29'],saturday),{streak:0,best:1,freeze:true},'Missing Friday cannot be hidden by weekend freeze');
 assert.deepEqual(streak(['2026-11-01','2026-10-31','2026-10-30'],monday),{streak:3,best:3,freeze:false},'Weekend uploads can also count');
});
test('Discover has no Telegram partner card, while weekend icon and no-event selection remain',()=>{
 assert.doesNotMatch(html,/t\.me\/aua_anonymous_bot|partner-tg-card|AUA Anonymous Chat bot/);
 assert.ok(fs.statSync(path.join(root,'public/assets/weekend-freeze-streak.png')).size>1000);
 assert.match(html,/data-frozen=\"true\"/);
 assert.match(html,/No event/);
 assert.match(html,/Had a fun session\?/);
 assert.match(html,/Share a campus moment\./);
});

test('event-free photo posting uses durable three-per-day claims, survives deletion and restart',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v804-'));
 const listener=net.createServer();await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));const port=listener.address().port;listener.close();
 const base=`http://127.0.0.1:${port}`;
 let child;
 t.after(async()=>{if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await Promise.race([done,new Promise(r=>setTimeout(r,2000))]);}fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 const boot=()=>new Promise((resolve,reject)=>{
  child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:dir,PORT:String(port),FINDAUA_HOST:'127.0.0.1',NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
  let logs='';const timer=setTimeout(()=>reject(new Error('server startup timeout '+logs)),9000);
  child.stdout.on('data',x=>{logs+=x.toString();if(logs.includes('FindAUA running')){clearTimeout(timer);resolve();}});
  child.stderr.on('data',x=>logs+=x.toString());child.on('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code+' '+logs));});
 });
 const call=async(endpoint,body=null,cookie='',method='GET')=>{const res=await fetch(base+'/api'+endpoint,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});return {status:res.status,body:await res.json(),cookie:(res.headers.get('set-cookie')||'').split(';')[0]};};
 await boot();
 const register=await call('/auth/register',{name:'Open Campus Photos',email:'openphotos_student@edu.aua.am',password:'VeryStrongPass123!'},'','POST');
 assert.equal(register.status,201,JSON.stringify(register.body));const cookie=register.cookie;
 const fixture='data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'tests/photo-fixture.jpg')).toString('base64');
 const saved=[];
 for(let n=0;n<3;n++){
  const post=await call('/moments',{caption:n===1?'':'Campus snapshot '+n,publicConsent:true,image:fixture},cookie,'POST');
  assert.equal(post.status,201,JSON.stringify(post.body));
  const all=await call('/moments',null,cookie);
  assert.equal(all.status,200);assert.equal(all.body.moments.length,n+1);assert.equal(all.body.moments[0].eventTitle,'');
  assert.equal(all.body.moments[0].eventId,null);
  if(n===1)assert.equal(all.body.moments[0].caption,'','A no-event photo without a caption stays captionless');
  saved.push(all.body.moments[0].id);
 }
 const publicGallery=await call('/public/moments');assert.equal(publicGallery.status,200);
 assert.equal(publicGallery.body.moments.length,3);
 assert.ok(publicGallery.body.moments.every(x=>x.eventTitle===''));
 const over=await call('/moments',{caption:'Fourth photo',publicConsent:true,image:fixture},cookie,'POST');
 assert.equal(over.status,429,JSON.stringify(over.body));
 assert.match(JSON.stringify(over.body),/Maximum 3/);
 const del=await call('/moments/'+saved[0],null,cookie,'DELETE');assert.equal(del.status,200);
 const afterDelete=await call('/moments',{caption:'Delete should not bypass limit',publicConsent:true,image:fixture},cookie,'POST');
 assert.equal(afterDelete.status,429);
 let db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 assert.equal(db.prepare('SELECT count(*) AS n FROM moments WHERE event_id IS NULL').get().n,2);
 assert.equal(db.prepare('SELECT posts FROM photo_daily_posts').get().posts,3);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare('PRAGMA table_info(moments)').all().find(col=>col.name==='event_id').notnull,0);
 db.close();
 await new Promise(resolve=>{child.once('exit',resolve);child.kill();});
 await boot();
 const afterRestart=await call('/moments',{caption:'Still max three',publicConsent:true,image:fixture},cookie,'POST');
 assert.equal(afterRestart.status,429,'Limit survives server restart');
 const gallery=await call('/public/moments');assert.equal(gallery.status,200);assert.equal(gallery.body.moments.length,2);
 db=new DatabaseSync(path.join(dir,'findaua.sqlite'));assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);db.close();
});

test('existing event-linked photos survive nullable event migration',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-v804-migrate-'));
 let child;
 t.after(async()=>{if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await Promise.race([done,new Promise(r=>setTimeout(r,2000))]);}fs.rmSync(dir,{recursive:true,force:true,maxRetries:20,retryDelay:100});});
 const now=Date.now();const filename='existing-before-v804.jpg';
 fs.mkdirSync(path.join(dir,'uploads'),{recursive:true});
 fs.copyFileSync(path.join(root,'tests/photo-fixture.jpg'),path.join(dir,'uploads',filename));
 const db=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL,name TEXT NOT NULL,major TEXT DEFAULT '',year TEXT DEFAULT '',bio TEXT DEFAULT '',moderator INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);
 CREATE TABLE events(id TEXT PRIMARY KEY,host_id TEXT NOT NULL REFERENCES users(id),category TEXT NOT NULL CHECK(category IN('Study','Social')),title TEXT NOT NULL,description TEXT NOT NULL,location TEXT NOT NULL,start_at INTEGER NOT NULL,end_at INTEGER NOT NULL,capacity INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at INTEGER NOT NULL);
 CREATE TABLE moments(id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES events(id),user_id TEXT NOT NULL REFERENCES users(id),caption TEXT NOT NULL,image_file TEXT NOT NULL,hidden INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,public_visible INTEGER NOT NULL DEFAULT 1,file_bytes INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE moment_likes(moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,PRIMARY KEY(moment_id,user_id));
 `);
 db.prepare('INSERT INTO users(id,email,salt,password_hash,name,created_at) VALUES(?,?,?,?,?,?)').run('legacy-user','legacy@example.invalid','a','b','Legacy user',now);
 db.prepare('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('legacy-event','legacy-user','Study','Existing event title','Test','Library',now-10000,now-5000,10,'active',now-20000);
 db.prepare('INSERT INTO moments(id,event_id,user_id,caption,image_file,created_at,public_visible,file_bytes) VALUES(?,?,?,?,?,?,1,?)').run('legacy-photo','legacy-event','legacy-user','Old photo survives migration',filename,now,fs.statSync(path.join(dir,'uploads',filename)).size);
 db.prepare('INSERT INTO moment_likes(moment_id,user_id,created_at) VALUES(?,?,?)').run('legacy-photo','legacy-user',now);
 db.close();
 const listener=net.createServer();await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));const port=listener.address().port;listener.close();
 child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,FINDAUA_DATA_DIR:dir,PORT:String(port),FINDAUA_HOST:'127.0.0.1',NODE_ENV:'development'},stdio:['ignore','pipe','pipe']});
 let logs='';
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Migration startup timeout '+logs)),9000);child.stdout.on('data',data=>{logs+=data.toString();if(logs.includes('FindAUA running')){clearTimeout(timer);resolve();}});child.stderr.on('data',data=>logs+=data.toString());child.on('exit',code=>{clearTimeout(timer);reject(new Error('Migration failed '+code+' '+logs));});});
 const res=await fetch(`http://127.0.0.1:${port}/api/public/moments`),json=await res.json();
 assert.equal(res.status,200,JSON.stringify(json));
 assert.equal(json.moments.length,1);assert.equal(json.moments[0].caption,'Old photo survives migration');assert.equal(json.moments[0].eventTitle,'Existing event title');
 const database=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 assert.equal(database.prepare('PRAGMA table_info(moments)').all().find(c=>c.name==='event_id').notnull,0);
 assert.equal(database.prepare('SELECT count(*) n FROM moment_likes WHERE moment_id=?').get('legacy-photo').n,1);
 assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(),[]);
 database.close();
});
