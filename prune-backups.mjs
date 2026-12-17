// Prune only old managed snapshots inside the data/backups directory.
import fs from 'node:fs/promises';
import path from 'node:path';
const data=process.env.FINDAUA_DATA_DIR||path.join(process.cwd(),'data');
const base=path.join(data,'backups');
const days=Number(process.argv[2]||7);
if(!Number.isInteger(days)||days<1||days>365)throw new Error('Choose retention days 1..365.');
let removed=0;
for(const name of await fs.readdir(base).catch(()=>[])){
 if(!/^findaua-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(name))continue;
 const full=path.join(base,name);const stats=await fs.lstat(full);
 if(!stats.isDirectory()||stats.isSymbolicLink())continue;
 if(Date.now()-stats.mtimeMs>days*86400000){await fs.rm(full,{recursive:true,force:true});removed++;}
}
console.log('Old internal snapshot folders deleted:',removed);
