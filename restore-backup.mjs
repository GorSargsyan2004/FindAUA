// Offline backup verification and safe restore to a NEW, EMPTY data directory.
// Never overwrites an existing production database; stop the app before swapping volumes.
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const [action,sourceArg,targetArg]=process.argv.slice(2);
if(!['--check','--restore'].includes(action)||!sourceArg||(action==='--restore'&&!targetArg)){
 console.error('Usage:\n  node restore-backup.mjs --check BACKUP_FOLDER\n  node restore-backup.mjs --restore BACKUP_FOLDER NEW_EMPTY_DATA_FOLDER');
 process.exit(2);
}
const source=path.resolve(sourceArg),target=targetArg?path.resolve(targetArg):null;
const dbFile=path.join(source,'findaua.sqlite');
let database;
try{
 database=new DatabaseSync(dbFile,{readOnly:true});
 const ok=database.prepare('PRAGMA integrity_check').get().integrity_check;
 if(ok!=='ok')throw new Error('SQLite integrity check failed: '+ok);
 const fk=database.prepare('PRAGMA foreign_key_check').all();
 if(fk.length)throw new Error('Broken foreign keys in snapshot: '+fk.length);
 const files=database.prepare('SELECT image_file,file_bytes FROM moments').all();
 for(const file of files){
  if(!/^[a-f0-9-]{36}\.jpg$/.test(file.image_file))throw new Error('Unsafe photo filename');
  const st=await fs.lstat(path.join(source,'uploads',file.image_file));
  if(!st.isFile()||st.size===0)throw new Error('Invalid photo: '+file.image_file);
  if(file.file_bytes>0&&file.file_bytes!==st.size)throw new Error('Photo byte count mismatch: '+file.image_file);
 }
 console.log(`Verified SQLite integrity, foreign keys, and ${files.length} referenced photos.`);
 database.close();database=null;
 if(action==='--check')process.exit(0);
 if(target===source||target.startsWith(source+path.sep)||source.startsWith(target+path.sep))throw new Error('Source and target directories must not overlap.');
 await fs.mkdir(target,{recursive:true,mode:0o700});
 const existing=await fs.readdir(target);
 if(existing.length)throw new Error('Refusing to restore into non-empty directory: '+target);
 const stage=path.join(target,'uploads');
 const targetDb=path.join(target,'findaua.sqlite');
 try{
  await fs.copyFile(dbFile,targetDb);
  await fs.cp(path.join(source,'uploads'),stage,{recursive:true,force:false,errorOnExist:true});
  await fs.chmod(stage,0o700);
  await fs.chmod(targetDb,0o600);
 }catch(err){
  await fs.rm(targetDb,{force:true}).catch(()=>{});
  await fs.rm(stage,{recursive:true,force:true}).catch(()=>{});
  throw err;
 }
 console.log('Restored to new directory: '+target+'. Point the app at this data folder ONLY after stopping the old app.');
}catch(err){database?.close();console.error('Backup restore failed:',err.message);process.exitCode=1;}
