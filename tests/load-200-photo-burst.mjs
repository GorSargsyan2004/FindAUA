// Isolated 200-student photo upload burst; no production data or external connections.
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua200photos-'));
const sk=net.createServer();await new Promise(resolve=>sk.listen(0,'127.0.0.1',resolve));const port=sk.address().port;await new Promise(resolve=>sk.close(resolve));
const base='http://127.0.0.1:'+port+'/api';
const proc=spawn(process.execPath,['server.mjs'],{cwd:project,env:{...process.env,PORT:String(port),FINDAUA_HOST:'127.0.0.1',FINDAUA_DATA_DIR:dir,FINDAUA_SIGNUP_MODE:'format-only',NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
let logs='';proc.stderr.on('data',d=>logs+=String(d));
const call=async(endpoint,{cookie='',method='GET',body}={})=>{const start=performance.now();const res=await fetch(base+endpoint,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body!==undefined?JSON.stringify(body):undefined,signal:AbortSignal.timeout(45000)});return {status:res.status,body:await res.json(),cookie:(res.headers.get('set-cookie')||'').split(';')[0],ms:performance.now()-start};};
try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Startup timeout '+logs)),12000);proc.stdout.on('data',x=>{logs+=x;if(logs.includes('FindAUA running')){clearTimeout(timer);resolve();}});proc.once('exit',code=>{clearTimeout(timer);reject(Error('Server exited '+code+' '+logs));});});
 const users=[];
 for(let batch=0;batch<200;batch+=20){const arr=await Promise.all(Array.from({length:20},(_,i)=>call('/auth/register',{method:'POST',body:{name:'Photo Burst Student '+(batch+i),email:`burst${batch+i}_test@edu.aua.am`,password:'LongSafeLoadPassword2026!'}})));arr.forEach((r,i)=>{if(r.status!==201)throw Error('Register '+(batch+i)+' HTTP '+r.status+' '+JSON.stringify(r.body));users.push(r.cookie);});}
 const image='data:image/jpeg;base64,'+fs.readFileSync(path.join(project,'tests/photo-fixture.jpg')).toString('base64');
 const uploaded=await Promise.all(users.map((cookie,i)=>call('/moments',{cookie,method:'POST',body:{caption:'Campus moment '+i,publicConsent:true,image}})));
 const failed=uploaded.filter(r=>r.status!==201);
 if(failed.length)throw Error(failed.length+' photo uploads failed; first='+JSON.stringify(failed[0]));
 const times=uploaded.map(x=>x.ms).sort((a,b)=>a-b);
 const database=new DatabaseSync(path.join(dir,'findaua.sqlite'));
 const n=database.prepare('SELECT count(*) AS n FROM moments').get().n;
 const quotas=database.prepare('SELECT count(*) AS n FROM photo_daily_posts WHERE posts=1').get().n;
 const issues=database.prepare('PRAGMA foreign_key_check').all();database.close();
 if(n!==200||quotas!==200||issues.length)throw Error('Data mismatch '+JSON.stringify({n,quotas,issues}));
 console.log('PASS 200 simultaneous photos, 200 separate accounts, 200 durable daily quota claims, zero errors, p95='+Math.round(times[Math.ceil(times.length*.95)-1])+'ms');
}catch(e){console.error('BURST TEST FAILED',e?.stack||e,logs);process.exitCode=1;}
finally{proc.kill();await new Promise(resolve=>{if(proc.exitCode!==null||proc.signalCode!==null)return resolve();proc.once('exit',resolve);setTimeout(resolve,1000).unref();});fs.rmSync(dir,{recursive:true,force:true});}
