// Owner-only administrative bootstrap. Run on the server terminal, never expose online.
// Usage: node create-admin.mjs account@edu.aua.am
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import crypto from 'node:crypto';
import {base32} from './security.mjs';
const email=String(process.argv[2]||'').trim().toLowerCase();
if(!/^[a-z0-9][a-z0-9._+-]{0,63}@edu\.aua\.am$/.test(email)){
 console.error('Usage: node create-admin.mjs your@edu.aua.am');process.exit(1);
}
if(!process.stdin.isTTY){console.error('Run this command in an interactive terminal.');process.exit(1);}
function secret(prompt){return new Promise((resolve,reject)=>{
 const stdin=process.stdin;let value='';process.stdout.write(prompt);stdin.setRawMode(true);stdin.resume();stdin.setEncoding('utf8');
 const onData=ch=>{for(const char of ch){if(char==='\u0003'){cleanup();reject(new Error('Cancelled'));return;}if(char==='\r'||char==='\n'){cleanup();process.stdout.write('\n');resolve(value);return;}if(char==='\u007f'||char==='\b'){value=value.slice(0,-1);continue;}if(char>=' ')value+=char;}};
 const cleanup=()=>{stdin.removeListener('data',onData);stdin.setRawMode(false);stdin.pause();};stdin.on('data',onData);
});}
const password=await secret('Choose admin password (hidden, 12+ characters): ');
if(password.length<12||password.length>128){console.error('Use 12–128 characters.');process.exit(1);}
const again=await secret('Confirm password (hidden): ');
if(password!==again){console.error('Passwords did not match.');process.exit(1);}
const root=path.dirname(fileURLToPath(import.meta.url));const db=new DatabaseSync(path.join(process.env.FINDAUA_DATA_DIR||path.join(root,'data'),'findaua.sqlite'));
db.exec('PRAGMA foreign_keys=ON;');
const existing=db.prepare('SELECT id FROM users WHERE email=?').get(email),salt=crypto.randomBytes(16).toString('hex'),digest=crypto.scryptSync(password,salt,64).toString('hex'),otpSecret=base32(crypto.randomBytes(20));
const adminName='FindAUA Administrator',adminKey=adminName.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('und');
db.exec('BEGIN IMMEDIATE');try{
 db.prepare("UPDATE users SET moderator=0,admin_owner=0,admin_scopes='[]' WHERE admin_owner=1").run();
 if(existing)db.prepare('UPDATE users SET salt=?,password_hash=?,moderator=1,admin_owner=1,event_blocked=0,admin_totp_secret=? WHERE id=?').run(salt,digest,otpSecret,existing.id);
 else {if(db.prepare('SELECT id FROM users WHERE name_key=?').get(adminKey))throw new Error('The reserved administrator display name is occupied.');db.prepare('INSERT INTO users(id,email,salt,password_hash,name,name_key,moderator,admin_owner,admin_totp_secret,created_at) VALUES(?,?,?,?,?,?,1,1,?,?)').run(crypto.randomUUID(),email,salt,digest,adminName,adminKey,otpSecret,Date.now());}
 db.prepare('DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE email=?)').run(email);
 db.prepare('DELETE FROM ratings WHERE from_user=(SELECT id FROM users WHERE email=?) OR to_user=(SELECT id FROM users WHERE email=?)').run(email,email);
 db.exec('COMMIT');
}catch(e){db.exec('ROLLBACK');throw e;}finally{db.close();}
console.log('Exactly one administrator configured. Previous admin sessions were revoked.');
console.log('Add a new time-based account in your authenticator app using this secret (shown only once):');
console.log(otpSecret);
console.log('Issuer: FindAUA | Account:',email,'| Type: TOTP | 6 digits | Period: 30 seconds');
console.log('Keep the admin TOTP secret private. The login page requires your six-digit code.');
