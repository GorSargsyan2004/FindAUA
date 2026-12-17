// Check photo references and quotas. Read-only and safe while the app is running.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
const data=process.env.FINDAUA_DATA_DIR||path.join(process.cwd(),'data');
const db=new DatabaseSync(path.join(data,'findaua.sqlite'),{readOnly:true});
let issues=0,bytes=0,records=0;
const referenced=new Set();
for(const row of db.prepare('SELECT image_file,file_bytes FROM moments').all()){
 records++;referenced.add(row.image_file);
 try{const stat=fs.statSync(path.join(data,'uploads',row.image_file));bytes+=stat.size;
 if(!stat.isFile()||stat.size===0||(row.file_bytes>0&&row.file_bytes!==stat.size))throw new Error('corrupt/mismatched image');
 }catch{issues++;console.error('MISSING OR CORRUPTED PHOTO:',row.image_file);}
}
for(const file of fs.readdirSync(path.join(data,'uploads'))){if(file.endsWith('.jpg')&&!referenced.has(file)){issues++;console.error('UNREFERENCED PHOTO:',file);}}
console.log(`Photos: ${records}; stored bytes: ${bytes}; issues: ${issues}`);
db.close();process.exitCode=issues?1:0;
