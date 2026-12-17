// Safely validate an offline snapshot folder. Never modifies live data.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
const folder=process.argv[2];
if(!folder){console.error('Usage: node check-backup.mjs /path/to/findaua-backup-folder');process.exit(2);}
const db=new DatabaseSync(path.join(folder,'findaua.sqlite'),{readOnly:true});
const check=db.prepare('PRAGMA integrity_check').get().integrity_check;
if(check!=='ok')throw new Error('Snapshot integrity failed: '+check);
const photos=db.prepare('SELECT image_file FROM moments').all();
for(const {image_file} of photos){if(!/^[a-f0-9-]{36}\.jpg$/.test(image_file)||!fs.statSync(path.join(folder,'uploads',image_file)).isFile())throw new Error('Missing photo '+image_file);}
console.log(`VALID backup: SQLite integrity ok; ${photos.length} referenced photos exist.`);db.close();
