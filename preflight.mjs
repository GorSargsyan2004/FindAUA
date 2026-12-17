// Run within the production container *after* creating an administrator.
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const issues=[],warnings=[];
const host=process.env.FINDAUA_DOMAIN||'';
const mode=process.env.FINDAUA_SIGNUP_MODE||'closed';
if(!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)||host.endsWith('.example'))issues.push('Set FINDAUA_DOMAIN to the domain you own.');
if(process.env.NODE_ENV!=='production')issues.push('NODE_ENV must be production.');
if(process.env.FINDAUA_SECURE_COOKIE!=='true')issues.push('Secure session cookies must be enabled.');
if(process.env.FINDAUA_TRUST_PROXY!=='true')issues.push('App must trust only the isolated Cloudflare Tunnel or reverse proxy for visitor IP addresses.');
if(mode==='closed')issues.push('Registrations are closed. Set FINDAUA_SIGNUP_MODE=format-only only when ready to accept student accounts.');
else if(mode!=='format-only')issues.push('Unrecognized signup mode. Only closed and format-only are supported.');
else warnings.push('Format-only signup does not verify inbox ownership. Optional profile verification provides a visible status on opened profiles; unverified accounts may still register.');
if(!process.env.FINDAUA_EMAIL_API_KEY||!process.env.FINDAUA_EMAIL_FROM||/\.example\b/.test(process.env.FINDAUA_EMAIL_FROM))issues.push('Configure a live email API key and verified sender for optional profile verification and password recovery. Test delivery to a real AUA inbox.');
const data=process.env.FINDAUA_DATA_DIR||path.join(process.cwd(),'data');
try{
 const db=new DatabaseSync(path.join(data,'findaua.sqlite'),{readOnly:true});
 const admins=db.prepare('SELECT id,email,admin_totp_secret FROM users WHERE moderator=1').all();
 // Delegated administrators are expected: exactly one PRIMARY admin is required.
 const owners=db.prepare('SELECT id,email,admin_totp_secret FROM users WHERE moderator=1 AND admin_owner=1').all();
 if(owners.length!==1)issues.push(`Exactly one primary administrator required (currently ${owners.length}).`);
 if(admins.length<1)issues.push('At least one administrator is required.');
 if(admins.some(a=>!a.admin_totp_secret))issues.push('One or more active administrators have no authenticator configured.');
 console.log(`Administrator access: ${owners.length} primary, ${Math.max(0,admins.length-owners.length)} delegated.`);
 const integrity=db.prepare('PRAGMA quick_check').get();
 if(integrity.quick_check!=='ok')issues.push('Database quick_check failed.');
 const users=db.prepare('SELECT count(*) AS n FROM users').get().n;
 const photos=db.prepare('SELECT count(*) AS n FROM moments').get().n;
 console.log(`Database: ${users} accounts, ${photos} photo records, quick_check=${integrity.quick_check}`);
 db.close();
}catch(error){issues.push('Database unavailable: '+error.message);}
try{
 const stats=fs.statfsSync(data);const free=stats.bavail*stats.bsize;
 if(free<2*1024**3)warnings.push('Less than 2 GiB free on data volume; increase storage or prune safely.');
}catch{warnings.push('Cannot measure free disk space.');}
console.log('\nFindAUA production preflight');
for(const issue of issues)console.error('BLOCKER:',issue);
for(const warning of warnings)console.warn('WARNING:',warning);
console.log(issues.length?'FAILED. Do not announce public launch.':'PASSED application configuration checks. DNS, Cloudflare, real email delivery, HTTPS, off-site backups and VPS load still need external verification.');
process.exitCode=issues.length?1:0;
