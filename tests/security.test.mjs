import {fileURLToPath} from 'node:url';
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {clientAddress,base32,totp,jpegDimensions,sanitizeJpeg} from '../security.mjs';
let dir,child,mail,base,messages=[],port;
async function api(route,method='GET',data=null,cookie=''){
 const headers={};if(data!==null)headers['Content-Type']='application/json';if(cookie)headers.Cookie=cookie;
 const r=await fetch(base+'/api'+route,{method,headers,body:data===null?undefined:JSON.stringify(data)});
 return {status:r.status,body:await r.json(),cookie:(r.headers.get('set-cookie')||'').split(';')[0]};
}
const code=()=>{const m=messages.at(-1)?.text?.match(/\b(\d{8})\b/);assert.ok(m,'Expected a delivery email');return m[1];};
before(async()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'findaua-sec-test-'));
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-sha256','-nodes','-days','1','-keyout',path.join(dir,'key.pem'),'-out',path.join(dir,'ca.pem'),'-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:['ignore','ignore','pipe'],timeout:15000,env:{...process.env,MSYS_NO_PATHCONV:'1',MSYS2_ARG_CONV_EXCL:'*'}});
 mail=https.createServer({key:fs.readFileSync(path.join(dir,'key.pem')),cert:fs.readFileSync(path.join(dir,'ca.pem'))},async(req,res)=>{const chunks=[];for await(const ch of req)chunks.push(ch);messages.push(JSON.parse(Buffer.concat(chunks).toString()));res.writeHead(200,{'content-type':'application/json'});res.end('{}');});
 await new Promise(resolve=>mail.listen(0,'127.0.0.1',resolve));
 port=30000+Math.floor(Math.random()*20000);base='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.mjs'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,FINDAUA_DATA_DIR:path.join(dir,'data'),PORT:String(port),NODE_ENV:'production',FINDAUA_DOMAIN:'127.0.0.1:'+port,FINDAUA_SECURE_COOKIE:'false',FINDAUA_TRUST_PROXY:'false',FINDAUA_SIGNUP_MODE:'format-only',FINDAUA_EMAIL_API_KEY:'test-secret',FINDAUA_EMAIL_FROM:'FindAUA <noreply@test.example>',FINDAUA_EMAIL_API_URL:'https://127.0.0.1:'+mail.address().port,NODE_EXTRA_CA_CERTS:path.join(dir,'ca.pem')},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('secure test server failed to start')),12000);child.stdout.on('data',b=>{if(b.toString().includes('FindAUA running')){clearTimeout(timeout);resolve();}});child.once('error',reject);});
});
after(async()=>{
 if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await Promise.race([done,new Promise(r=>setTimeout(r,2000))]);}
 mail?.closeAllConnections?.();
 if(mail)await Promise.race([new Promise(resolve=>mail.close(resolve)),new Promise(r=>setTimeout(r,2000))]);
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100});
});
test('verify sensitive helpers: TOTP drift, JPEG validation, spoofed and trusted client IP',()=>{
 const secret=base32(crypto.randomBytes(20));assert.match(totp(secret),/^\d{6}$/);
 assert.equal(clientAddress({headers:{'x-real-ip':'9.9.9.9','cf-connecting-ip':'8.8.8.8'},socket:{remoteAddress:'127.0.0.1'}}),'127.0.0.1');
 const prevTrust=process.env.FINDAUA_TRUST_PROXY;
 try{
  process.env.FINDAUA_TRUST_PROXY='true';
  assert.equal(clientAddress({headers:{'cf-connecting-ip':'203.0.113.42','x-real-ip':'9.9.9.9'},socket:{remoteAddress:'172.21.0.2'}}),'203.0.113.42');
  assert.equal(clientAddress({headers:{'x-real-ip':'198.51.100.7'},socket:{remoteAddress:'172.21.0.2'}}),'198.51.100.7');
  assert.equal(clientAddress({headers:{'cf-connecting-ip':'not-an-ip'},socket:{remoteAddress:'172.21.0.2'}}),'172.21.0.2');
 }finally{if(prevTrust===undefined)delete process.env.FINDAUA_TRUST_PROXY;else process.env.FINDAUA_TRUST_PROXY=prevTrust;}
 assert.throws(()=>jpegDimensions(Buffer.from([255,216,255,217])));
});
test('native-free JPEG sanitization removes GPS/EXIF metadata and rejects truncated or trailing files',()=>{
 const source=fs.readFileSync(new URL('./photo-fixture.jpg',import.meta.url));
 const exif=Buffer.from('Exif\0\0PRIVATE-GPS-METADATA-TEST');
 const segment=Buffer.alloc(exif.length+4);segment.writeUInt16BE(0xffe1,0);segment.writeUInt16BE(exif.length+2,2);exif.copy(segment,4);
 const tagged=Buffer.concat([source.subarray(0,2),segment,source.subarray(2)]);
 const safe=sanitizeJpeg(tagged);
 assert.deepEqual(safe,source,'Original pixel payload preserved; EXIF marker stripped');
 assert.equal(safe.includes(Buffer.from('PRIVATE-GPS-METADATA-TEST')),false);
 assert.throws(()=>sanitizeJpeg(tagged.subarray(0,tagged.length-1)));
 assert.throws(()=>sanitizeJpeg(Buffer.concat([source,Buffer.from('junk')])));
 assert.throws(()=>sanitizeJpeg(Buffer.alloc(200,0)));
});
test('production format-only signup accepts valid name_surname, never exposes verification options',async()=>{
 const payload={name:'Student Person',email:'student_person@edu.aua.am',password:'AReallySecurePassword23'};
 assert.equal((await api('/auth/register','POST',{...payload,email:'student@edu.aua.am'})).status,400);
 assert.equal((await api('/auth/register','POST',{...payload,email:'student.person@edu.aua.am'})).status,400);
 const created=await api('/auth/register','POST',payload);assert.equal(created.status,201,JSON.stringify(created.body));
 const session=await api('/session','GET',null,created.cookie);assert.ok(session.body.user);
 assert.equal(session.body.verification,'email-format-only');
 assert.equal((await api('/auth/login','POST',{email:payload.email,password:payload.password})).status,200);
 assert.equal((await api('/auth/send-verification','POST',{},created.cookie)).status,404);
 assert.equal((await api('/auth/confirm-email','POST',{code:'00000000'},created.cookie)).status,404);
 assert.equal((await api('/auth/register','POST',payload)).status,409);
});
test('password recovery invalidates every existing login cookie',async()=>{
 const email='student_person@edu.aua.am';
 const signed=await api('/auth/login','POST',{email,password:'AReallySecurePassword23'});assert.equal(signed.status,200);
 const r=await api('/auth/request-reset','POST',{email});assert.equal(r.status,200);
 const invalid=await api('/auth/reset','POST',{email,code:'12345678',password:'AReallyNewPassword456'});assert.equal(invalid.status,400);
 const reset=await api('/auth/reset','POST',{email,code:code(),password:'AReallyNewPassword456'});assert.equal(reset.status,200,JSON.stringify(reset.body));
 assert.equal((await api('/session','GET',null,signed.cookie)).body.user,null);
 assert.equal((await api('/auth/login','POST',{email,password:'AReallySecurePassword23'})).status,401);
 assert.equal((await api('/auth/login','POST',{email,password:'AReallyNewPassword456'})).status,200);
});
test('admin login requires authenticator code, wrong code fails',async()=>{
 const db=new DatabaseSync(path.join(dir,'data','findaua.sqlite'));
 const otp=base32(crypto.randomBytes(20));const salt=crypto.randomBytes(16).toString('hex');
 db.prepare('INSERT INTO users(id,email,salt,password_hash,name,moderator,admin_totp_secret,created_at) VALUES(?,?,?,?,?,1,?,?)').run(crypto.randomUUID(),'owner-security@edu.aua.am',salt,crypto.scryptSync('SpecialOwnerPassword456',salt,64).toString('hex'),'Security Owner',otp,Date.now());db.close();
 const login={email:'owner-security@edu.aua.am',password:'SpecialOwnerPassword456'};
 const factor=await api('/auth/login','POST',login);assert.equal(factor.status,401);assert.equal(factor.body.code,'SECOND_FACTOR_REQUIRED');
 assert.equal((await api('/auth/login','POST',{...login,otp:'abcdef'})).status,401);
 const pass=await api('/auth/login','POST',{...login,otp:totp(otp)});assert.equal(pass.status,200,JSON.stringify(pass.body));
 assert.equal((await api('/admin/users','GET',null,pass.cookie)).status,200);
 assert.equal((await api('/admin/users','GET')).status,401);
});
test('host validation rejects mismatched hosts without forwarding secrets',async()=>{
 const wrong=await new Promise((resolve,reject)=>{const request=http.get({host:'127.0.0.1',port,path:'/api/health',headers:{Host:'evil.test'}},r=>{r.resume();r.on('end',()=>resolve(r.statusCode));});request.on('error',reject);});assert.equal(wrong,421);
 assert.equal((await api('/health')).status,200);
});
test('production health requests preserve configured Host through HTTP client',async()=>{
 const tempPort=port+10000;
 const targetDir=path.join(dir,'health');
 fs.mkdirSync(targetDir,{recursive:true});
 const second=spawn(process.execPath,['server.mjs'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,NODE_ENV:'production',FINDAUA_DOMAIN:'findaua-health.example',FINDAUA_SIGNUP_MODE:'closed',FINDAUA_DATA_DIR:targetDir,PORT:String(tempPort),FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('health server timed out')),8000);second.stdout.on('data',c=>{if(c.toString().includes('FindAUA running')){clearTimeout(timeout);resolve();}});second.once('error',reject);});
  const getStatus=(header)=>new Promise((resolve,reject)=>{const request=http.get({host:'127.0.0.1',port:tempPort,path:'/api/health',headers:header?{Host:header}:{}},r=>{r.resume();r.on('end',()=>resolve(r.statusCode));});request.on('error',reject);});
  assert.equal(await getStatus(null),421);
  assert.equal(await getStatus('findaua-health.example'),200);
 }finally{second.kill();}
});
test('www redirect, malformed URL 400, HEAD support, and HSTS security header',async()=>{
 const tempPort=port+10001;
 const targetDir=path.join(dir,'hsts');
 fs.mkdirSync(targetDir,{recursive:true});
 const srv=spawn(process.execPath,['server.mjs'],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,NODE_ENV:'production',FINDAUA_DOMAIN:'findaua-sec.example',FINDAUA_SECURE_COOKIE:'true',FINDAUA_SIGNUP_MODE:'closed',FINDAUA_DATA_DIR:targetDir,PORT:String(tempPort),FINDAUA_HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('hsts test server timed out')),8000);srv.stdout.on('data',c=>{if(c.toString().includes('FindAUA running')){clearTimeout(timeout);resolve();}});srv.once('error',reject);});
  const req=(method,reqPath,host='findaua-sec.example')=>new Promise((resolve,reject)=>{
   const r=http.request({host:'127.0.0.1',port:tempPort,method,path:reqPath,headers:{Host:host}},res=>{
    const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
   });r.on('error',reject);r.end();
  });
  const redir=await req('GET','/events?tab=study','www.findaua-sec.example');
  assert.equal(redir.status,301);
  assert.equal(redir.headers.location,'https://findaua-sec.example/events?tab=study');
  assert.match(redir.headers['strict-transport-security']||'',/max-age=31536000/);
  const openRedir=await req('GET','///evil.example/phish','www.findaua-sec.example');
  assert.equal(openRedir.status,301);
  assert.equal(openRedir.headers.location,'https://findaua-sec.example/phish');
  const openRedir2=await req('GET','//evil.example/phish','www.findaua-sec.example');
  assert.equal(openRedir2.status,301);
  assert.equal(openRedir2.headers.location,'https://findaua-sec.example/phish');
  const badUrl=await req('GET','/%c0%af');
  assert.equal(badUrl.status,400);
  const headRoot=await req('HEAD','/');
  assert.equal(headRoot.status,200);
  assert.equal(headRoot.body.length,0);
  assert.match(headRoot.headers['strict-transport-security']||'',/max-age=31536000/);
 }finally{srv.kill();}
});
