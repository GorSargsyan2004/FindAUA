// Consistent SQLite snapshot plus uploaded media referenced by that snapshot.
// Run daily from the host; copy resulting archive folder off the VPS after it finishes.
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const dataDir=path.resolve(process.env.FINDAUA_DATA_DIR||path.join(root,'data'));
const backupRoot=path.resolve(process.env.FINDAUA_BACKUP_DIR||path.join(dataDir,'backups'));
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const finalDir=path.join(backupRoot,'findaua-'+stamp);
const workDir=finalDir+'.incomplete';
let source;
try{
 await fs.mkdir(workDir,{recursive:true});
 source=new DatabaseSync(path.join(dataDir,'findaua.sqlite'));
 const snapshot=path.join(workDir,'findaua.sqlite');
 await backup(source,snapshot);source.close();source=undefined;
 const db=new DatabaseSync(snapshot,{readOnly:true});
 const files=db.prepare('SELECT DISTINCT image_file FROM moments WHERE image_file IS NOT NULL').all().map(x=>x.image_file);
 db.close();
 const target=path.join(workDir,'uploads');
 await fs.mkdir(target,{recursive:true});
 let mediaBytes=0;
 for(const filename of files){
  if(!/^[a-f0-9-]{36}\.jpg$/.test(filename))throw new Error('Unexpected upload file name in database');
  const from=path.join(dataDir,'uploads',filename),to=path.join(target,filename);
  await fs.copyFile(from,to);
  mediaBytes+=(await fs.stat(to)).size;
 }
 await fs.writeFile(path.join(workDir,'BACKUP_INFO.txt'),`FindAUA backup: ${new Date().toISOString()}\nUploads: ${files.length}\nBytes: ${mediaBytes}\nSource: ${dataDir}\n`);
 await fs.rename(workDir,finalDir);
 console.log(`Backup created: ${finalDir} (${files.length} photos). Copy this folder to encrypted off-server storage.`);
}catch(error){source?.close();await fs.rm(workDir,{recursive:true,force:true}).catch(()=>{});console.error('Backup failed:',error.message);process.exitCode=1;}
