import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { clientAddress, totpValid, jpegDimensions, sanitizeJpeg, sendAccountCode } from './security.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT,'public');
const DATA = process.env.FINDAUA_DATA_DIR || path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
fs.mkdirSync(UPLOADS, {recursive:true});
const db = new DatabaseSync(path.join(DATA,'findaua.sqlite'));
const scryptAsync=promisify(crypto.scrypt);
const fsAsync=fs.promises;
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL; PRAGMA cache_size = -16000; PRAGMA temp_store = MEMORY;');
db.exec(`
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, name TEXT NOT NULL, major TEXT DEFAULT '', year TEXT DEFAULT '', bio TEXT DEFAULT '', moderator INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, host_id TEXT NOT NULL REFERENCES users(id), category TEXT NOT NULL CHECK(category IN ('Study','Social')), title TEXT NOT NULL, description TEXT NOT NULL, location TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, capacity INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS event_members (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, state TEXT NOT NULL CHECK(state IN ('joined','left','removed')), joined_at INTEGER NOT NULL, PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ratings (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, from_user TEXT NOT NULL REFERENCES users(id), to_user TEXT NOT NULL REFERENCES users(id), score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 10), created_at INTEGER NOT NULL, PRIMARY KEY(event_id,from_user,to_user));
CREATE TABLE IF NOT EXISTS moments (id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), user_id TEXT NOT NULL REFERENCES users(id), caption TEXT NOT NULL, image_file TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS moment_likes (moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, PRIMARY KEY(moment_id,user_id));
CREATE TABLE IF NOT EXISTS moment_comments (id TEXT PRIMARY KEY, moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS event_requests (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS event_waitlist (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS saved_events (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(event_id,user_id));
CREATE TABLE IF NOT EXISTS user_blocks (blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(blocker_id,blocked_id));
CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, event_id TEXT REFERENCES events(id) ON DELETE SET NULL, kind TEXT NOT NULL, message TEXT NOT NULL, dedupe TEXT, read_at INTEGER, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS notification_dedupe ON notifications(user_id,dedupe) WHERE dedupe IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_user ON notifications(user_id,created_at);
CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, target_type TEXT NOT NULL, target_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), reason TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(target_type,target_id,user_id));
CREATE INDEX IF NOT EXISTS event_by_start ON events(start_at);
CREATE INDEX IF NOT EXISTS members_by_user ON event_members(user_id,state);
CREATE INDEX IF NOT EXISTS ratings_by_target ON ratings(to_user);
CREATE INDEX IF NOT EXISTS moments_by_time ON moments(created_at);
`);
// Hot-path indexes: one host may manage many events and dozens of members may message at once.
db.exec(`
CREATE INDEX IF NOT EXISTS messages_event_recent ON messages(event_id,created_at DESC);
CREATE INDEX IF NOT EXISTS member_event_state ON event_members(event_id,state,joined_at);
CREATE INDEX IF NOT EXISTS requests_by_event ON event_requests(event_id,created_at);
CREATE INDEX IF NOT EXISTS waitlist_by_event ON event_waitlist(event_id,created_at);
CREATE INDEX IF NOT EXISTS events_status_time ON events(status,end_at,start_at);
CREATE INDEX IF NOT EXISTS comments_by_moment ON moment_comments(moment_id,created_at);
CREATE INDEX IF NOT EXISTS ratings_from_user ON ratings(from_user,event_id);
CREATE INDEX IF NOT EXISTS notification_unread ON notifications(user_id,read_at,created_at DESC);
`);
// Existing photos were consented to for a members-only gallery. Never publish them by migration.
if (!db.prepare('PRAGMA table_info(moments)').all().some(c=>c.name==='public_visible')) db.exec('ALTER TABLE moments ADD COLUMN public_visible INTEGER NOT NULL DEFAULT 0');
db.exec('CREATE INDEX IF NOT EXISTS moments_public_recent ON moments(hidden,public_visible,created_at DESC)');
// Additive v7 migrations; never discard existing student accounts or media.
if (!db.prepare('PRAGMA table_info(moments)').all().some(c=>c.name==='file_bytes')) {
 db.exec('ALTER TABLE moments ADD COLUMN file_bytes INTEGER NOT NULL DEFAULT 0');
 for(const record of db.prepare('SELECT id,image_file FROM moments').all()){
  const filename=path.join(UPLOADS,record.image_file);
  try{runMigrationMomentBytes(record.id,fs.statSync(filename).size);}catch{/* Missing legacy image stays detectable by backup integrity checks. */}
 }
}
function runMigrationMomentBytes(id,bytes){db.prepare('UPDATE moments SET file_bytes=? WHERE id=?').run(bytes,id);}
// v8.0.4: a Campus Moment may be a general campus photo, not tied to an event.
// Existing event-linked photos, likes, reports, and media paths are preserved.
// SQLite cannot remove NOT NULL in place, so rebuild this single table atomically.
if(db.prepare('PRAGMA table_info(moments)').all().find(c=>c.name==='event_id')?.notnull){
 db.exec('PRAGMA foreign_keys=OFF');
 try{
  db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE moments_v804 (
    id TEXT PRIMARY KEY,
    event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
    user_id TEXT NOT NULL REFERENCES users(id),
    caption TEXT NOT NULL,
    image_file TEXT NOT NULL,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    public_visible INTEGER NOT NULL DEFAULT 0,
    file_bytes INTEGER NOT NULL DEFAULT 0
   );
   INSERT INTO moments_v804(id,event_id,user_id,caption,image_file,hidden,created_at,public_visible,file_bytes)
    SELECT id,event_id,user_id,caption,image_file,hidden,created_at,public_visible,file_bytes FROM moments;
   DROP TABLE moments;
   ALTER TABLE moments_v804 RENAME TO moments;
   CREATE INDEX moments_by_time ON moments(created_at);
   CREATE INDEX moments_public_recent ON moments(hidden,public_visible,created_at DESC);
   COMMIT;`);
 }catch(error){try{db.exec('ROLLBACK')}catch{}throw error;}
 finally{db.exec('PRAGMA foreign_keys=ON');}
 if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Moments migration: foreign key check failed.');
}

// v8.0.9: freeze Moment-of-the-Day votes at midnight (Armenia time),
// while allowing social likes on earlier photos for the rest of the month.
// This additive ledger preserves the winner even if someone unlikes yesterday's photo.
const firstMomentVoteLedger=!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='moment_day_votes'").get();
db.exec(`CREATE TABLE IF NOT EXISTS moment_day_votes(
 moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 voted_at INTEGER NOT NULL,
 PRIMARY KEY(moment_id,user_id)
)`);
if(firstMomentVoteLedger){
 db.exec(`INSERT OR IGNORE INTO moment_day_votes(moment_id,user_id,voted_at)
 SELECT l.moment_id,l.user_id,l.created_at FROM moment_likes l JOIN moments m ON m.id=l.moment_id
 WHERE l.created_at>=m.created_at AND l.created_at < (strftime('%s',strftime('%Y-%m-%d',m.created_at/1000,'unixepoch','+4 hours') || 'T00:00:00+04:00')*1000+86400000)`);
}

// v7.13: profile pictures are stored directly in SQLite, so they are included in
// the existing database backup and cannot become orphaned on disk.
if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='avatar_jpeg')) db.exec('ALTER TABLE users ADD COLUMN avatar_jpeg BLOB');
if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='avatar_updated_at')) db.exec('ALTER TABLE users ADD COLUMN avatar_updated_at INTEGER');
// Daily photo activity is retained independently of whether a user deletes a photo.
const firstStreakMigration=!oneStreakTable();
db.exec(`CREATE TABLE IF NOT EXISTS photo_streak_days (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id,day));
CREATE INDEX IF NOT EXISTS photo_streak_recent ON photo_streak_days(user_id,day DESC)`);
function oneStreakTable(){return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='photo_streak_days'").get();}
// Daily claims survive explicit image deletion, so
// deleting a photo cannot bypass the three-uploads-per-day spam limit.
const firstDailyPhotoMigration=!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='photo_daily_posts'").get();
db.exec(`CREATE TABLE IF NOT EXISTS photo_daily_posts (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 day TEXT NOT NULL,
 posts INTEGER NOT NULL DEFAULT 0 CHECK(posts>=0),
 PRIMARY KEY(user_id,day)
)`);

db.exec('CREATE INDEX IF NOT EXISTS moments_user_created ON moments(user_id,created_at DESC)');
db.exec('CREATE INDEX IF NOT EXISTS moments_day_ranking ON moments(hidden,public_visible,created_at)');
// One Campus Moment upload per student per completed event. The claim stays
// even if the student explicitly deletes the picture.
// Old visible records are backfilled without deleting any photos.
db.exec(`CREATE TABLE IF NOT EXISTS photo_event_posts (
 event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL,
 PRIMARY KEY(event_id,user_id)
)`);
db.exec(`INSERT OR IGNORE INTO photo_event_posts(event_id,user_id,created_at)
 SELECT event_id,user_id,MIN(created_at) FROM moments WHERE event_id IS NOT NULL GROUP BY event_id,user_id`);


if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='moderator'))db.exec('ALTER TABLE users ADD COLUMN moderator INTEGER NOT NULL DEFAULT 0');
if (!db.prepare('PRAGMA table_info(reports)').all().some(c=>c.name==='resolved_at'))db.exec('ALTER TABLE reports ADD COLUMN resolved_at INTEGER');
if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='content_blocked')) db.exec('ALTER TABLE users ADD COLUMN content_blocked INTEGER NOT NULL DEFAULT 0');
if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='email_verified')) db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='event_blocked')) db.exec('ALTER TABLE users ADD COLUMN event_blocked INTEGER NOT NULL DEFAULT 0');
// Unique public display names, including across casing, spacing, and common Unicode forms.
// Existing accounts are kept; duplicates are renamed with an explicit numbered suffix.
const canonicalName=name=>String(name||'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('und');
const displayName=name=>String(name||'').normalize('NFKC').trim().replace(/\s+/gu,' ');
function validatedName(value,{allowReserved=false}={}){
 const name=displayName(value);
 if(name.length<2||name.length>70)fail(400,'Display name must contain 2–70 characters.');
 if(/[\x00-\x1F\x7F<>]/u.test(name))fail(400,'Display name contains unsupported characters.');
 if(!allowReserved&&/^(?:findaua(?:\s|$)|admin(?:istrator)?(?:\s|$))/iu.test(name))fail(400,'This name is reserved.');
 return name;
}
if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='name_key'))db.exec('ALTER TABLE users ADD COLUMN name_key TEXT');
{
 const all=db.prepare('SELECT id,name,name_key,moderator FROM users ORDER BY moderator DESC,created_at,id').all();
 const used=new Set();
 db.exec('BEGIN IMMEDIATE');
 try{
  const update=db.prepare('UPDATE users SET name=?,name_key=? WHERE id=?');
  for(const u of all){
   const base=displayName(u.name)||'Student';let name=base,key=canonicalName(name),suffix=2;
   while(used.has(key)){
    const tag=' ('+(suffix++)+')';name=base.slice(0,70-tag.length)+tag;key=canonicalName(name);
   }
   used.add(key);
   if(u.name!==name||u.name_key!==key)update.run(name,key,u.id);
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS user_display_name_key_unique ON users(name_key)');
  db.exec('COMMIT');
 }catch(err){db.exec('ROLLBACK');throw err;}
}

db.exec(`CREATE TABLE IF NOT EXISTS account_codes(email TEXT NOT NULL, purpose TEXT NOT NULL, code_hash TEXT NOT NULL, salt TEXT NOT NULL, pending_name TEXT, pending_salt TEXT, pending_hash TEXT, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(email,purpose))`);
if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='admin_totp_secret')) db.exec('ALTER TABLE users ADD COLUMN admin_totp_secret TEXT');
// v7.14: delegated administrator scopes, permanent email bans and optional 2FA enrollment.
for(const [field,ddl] of [['admin_owner','INTEGER NOT NULL DEFAULT 0'],['admin_scopes',"TEXT NOT NULL DEFAULT '[]'"],['pending_admin_scopes',"TEXT NOT NULL DEFAULT '[]'"]]){
 if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name===field))db.exec(`ALTER TABLE users ADD COLUMN ${field} ${ddl}`);
}
// Existing production administrators are the initial owners; never demote them on upgrade.
if(!db.prepare('SELECT 1 FROM users WHERE admin_owner=1 LIMIT 1').get())db.prepare('UPDATE users SET admin_owner=1 WHERE moderator=1').run();
db.exec(`CREATE TABLE IF NOT EXISTS banned_emails (email_hash TEXT PRIMARY KEY, banned_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_totp_enrollment (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, secret TEXT NOT NULL, created_at INTEGER NOT NULL);`);
// Admin-only recoverable ban register. Historic hash-only bans remain enforceable; their email cannot be recovered.
if(!db.prepare('PRAGMA table_info(banned_emails)').all().some(c=>c.name==='email'))db.exec('ALTER TABLE banned_emails ADD COLUMN email TEXT');
db.exec('CREATE INDEX IF NOT EXISTS banned_emails_recent ON banned_emails(banned_at DESC)');

db.exec("CREATE TABLE IF NOT EXISTS admin_actions(id TEXT PRIMARY KEY, admin_email TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)");
// Additive migrations for existing V2 databases: retain all accounts and sessions.
for(const [column,ddl] of [['is_quick','INTEGER NOT NULL DEFAULT 0'],['recurrence_group','TEXT'],['join_policy',"TEXT NOT NULL DEFAULT 'open'"],['course',"TEXT NOT NULL DEFAULT ''"],['topic',"TEXT NOT NULL DEFAULT ''"],['difficulty',"TEXT NOT NULL DEFAULT ''"],['study_format',"TEXT NOT NULL DEFAULT ''"],['social_activity',"TEXT NOT NULL DEFAULT ''"],['daily_until','TEXT']]) {
 if(!db.prepare('PRAGMA table_info(events)').all().some(c=>c.name===column)) db.exec(`ALTER TABLE events ADD COLUMN ${column} ${ddl}`);
}
// Sparse-session dates are stored separately so existing v7.10 daily schedules remain readable.
db.exec(`CREATE TABLE IF NOT EXISTS event_session_days (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, day TEXT NOT NULL, PRIMARY KEY(event_id,day));
CREATE INDEX IF NOT EXISTS event_session_days_lookup ON event_session_days(day,event_id);`);
// Upgrade local V1 databases without deleting accounts, events, or ratings.
// Historic 1–5 scores are rescaled to 2–10 for comparable relative meaning.
if (/BETWEEN\s+1\s+AND\s+5/i.test(db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='ratings'").get()?.sql||'')) {
  db.exec(`BEGIN IMMEDIATE;
    CREATE TABLE ratings_v2 (event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, from_user TEXT NOT NULL REFERENCES users(id), to_user TEXT NOT NULL REFERENCES users(id), score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 10), created_at INTEGER NOT NULL, PRIMARY KEY(event_id,from_user,to_user));
    INSERT INTO ratings_v2 SELECT event_id,from_user,to_user,score*2,created_at FROM ratings;
    DROP TABLE ratings;
    ALTER TABLE ratings_v2 RENAME TO ratings;
    CREATE INDEX IF NOT EXISTS ratings_by_target ON ratings(to_user);
    COMMIT;`);
}

// v7.14.4: one shared, durable 400-hour giveaway window. Stored in the
// existing backed-up SQLite volume: a browser refresh or Docker restart cannot
// restart the countdown. Set FINDAUA_GIVEAWAY_START_AT before first startup to
// schedule a later official launch (ISO-8601 with offset/Z).
const GIVEAWAY_HOURS=400, GIVEAWAY_CAPACITY=200;
const GIVEAWAY_DURATION=GIVEAWAY_HOURS*60*60*1000;
db.exec(`CREATE TABLE IF NOT EXISTS giveaway_campaign (
 id INTEGER PRIMARY KEY CHECK(id=1),start_at INTEGER NOT NULL,duration_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS giveaway_entries (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 entered_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS giveaway_entries_order ON giveaway_entries(entered_at,user_id);`);
if(!db.prepare('SELECT 1 FROM giveaway_campaign WHERE id=1').get()){
 const configured=process.env.FINDAUA_GIVEAWAY_START_AT;
 if(configured&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(configured))throw new Error('FINDAUA_GIVEAWAY_START_AT must be ISO time with UTC offset or Z.');
 const start=configured?Date.parse(configured):Date.now();
 if(!Number.isFinite(start))throw new Error('FINDAUA_GIVEAWAY_START_AT must be a valid ISO date/time with timezone.');
 db.prepare('INSERT OR IGNORE INTO giveaway_campaign(id,start_at,duration_ms) VALUES(1,?,?)').run(start,GIVEAWAY_DURATION);
}
function giveawayWindow(){
 const row=one('SELECT start_at AS startAt,duration_ms AS durationMs FROM giveaway_campaign WHERE id=1');
 return {startAt:row.startAt,endAt:row.startAt+row.durationMs};
}
// Read-only status: viewing the promotion or verifying email never enters it.
function giveawayPublic(user){
 const {startAt,endAt}=giveawayWindow(),time=Date.now();
 return {startAt,endAt,serverNow:time,hours:GIVEAWAY_HOURS,capacity:GIVEAWAY_CAPACITY,
  entries:Number(one('SELECT COUNT(*) AS n FROM giveaway_entries').n),
  entered:!!(user&&one('SELECT 1 FROM giveaway_entries WHERE user_id=?',user.id)),
  eligible:!!(user&&Number(user.emailVerified))};
}
function giveawayJoin(user){
 auth(user);
 if(!Number(user.emailVerified))fail(403,'you need to be verified first to enter');
 const {startAt,endAt}=giveawayWindow(),time=Date.now();
 if(time<startAt)fail(409,'Giveaway participation opens on November 2 at 1:00 PM.');
 if(time>=endAt)fail(409,'The giveaway has ended.');
 db.exec('BEGIN IMMEDIATE');
 try{
  const existing=one('SELECT 1 FROM giveaway_entries WHERE user_id=?',user.id);
  if(!existing){
   if(Number(one('SELECT COUNT(*) AS n FROM giveaway_entries').n)>=GIVEAWAY_CAPACITY)fail(409,'All 200 giveaway spots have been filled.');
   run('INSERT INTO giveaway_entries(user_id,entered_at) VALUES(?,?)',user.id,time);
  }
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 return giveawayPublic(user);
}

const sid=()=>crypto.randomUUID();
const now=()=>Date.now();
const add= (s,m)=>new Date(Number(s)+m*60000).toISOString();
// Bound ordinary event date selection to the current Armenian calendar year.
const auaYearEndMillis=()=>{const year=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Yerevan',year:'numeric'}).format(new Date()));return Date.UTC(year,11,31,19,59,59,999);};
const dailyKey = (timestamp)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(timestamp)).replaceAll('/','-');
if(firstStreakMigration){for(const m of db.prepare('SELECT user_id,created_at FROM moments').all())db.prepare('INSERT OR IGNORE INTO photo_streak_days(user_id,day,created_at) VALUES(?,?,?)').run(m.user_id,dailyKey(m.created_at),m.created_at);}
if(firstDailyPhotoMigration){
 const daily= db.prepare('INSERT INTO photo_daily_posts(user_id,day,posts) VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET posts=posts+1');
 for(const m of db.prepare('SELECT user_id,created_at FROM moments').all())daily.run(m.user_id,dailyKey(m.created_at));
}

const dayMillis=86400000;
const auaClock=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yerevan',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t));
const sessionDates=e=>{
 const chosen=sql('SELECT day FROM event_session_days WHERE event_id=? ORDER BY day',e.id).map(r=>r.day);
 if(chosen.length)return chosen;
 if(!e.daily_until)return [];
 // v7.10 existing events keep their former daily schedule until explicitly edited.
 const dates=[];let d=dailyKey(e.start_at);
 while(d<=e.daily_until&&dates.length<366){dates.push(d);d=dailyKey(Date.parse(d+'T12:00:00+04:00')+dayMillis);}
 return dates;
};
const startOnDay=(day,e)=>Date.parse(`${day}T${auaClock(e.start_at)}:00+04:00`);
const lastSessionStart=e=>{const dates=sessionDates(e);return dates.length?startOnDay(dates.at(-1),e):e.start_at;};
function nextEventStart(e,at=now()){
 const dates=sessionDates(e);
 if(!dates.length)return e.start_at>at?e.start_at:null;
 for(const d of dates){const start=startOnDay(d,e);if(start>at)return start;}
 return null;
}
// For Discover, distinguish today's completed activities from older ones.
// All dates use Armenia's UTC+04:00 calendar, including recurring sessions.
function eventPhase(e,at=now()){
 const dates=sessionDates(e);
 const duration=dates.length?e.end_at-lastSessionStart(e):e.end_at-e.start_at;
 const starts=dates.length?dates.map(d=>startOnDay(d,e)):[e.start_at];
 if(starts.some(start=>start<=at&&at<start+duration))return 'in-progress';
 if(starts.some(start=>start>at))return 'upcoming';
 return dailyKey(e.end_at)===dailyKey(at)?'ended':'past';
}
function armenianDayStart(at=now()){return Date.parse(dailyKey(at)+'T00:00:00+04:00');}
function schedulePayload(e){
 const dates=sessionDates(e),current=now(),next=nextEventStart(e,current),phase=eventPhase(e,current);
 const duration=dates.length?e.end_at-lastSessionStart(e):e.end_at-e.start_at;
 const starts=dates.length?dates.map(d=>startOnDay(d,e)):[e.start_at];
 const running=starts.find(start=>start<=current&&current<start+duration);
 return {scheduleDates:dates,dailyRepeat:dates.length>1,dailyUntil:e.daily_until||null,nextStartAt:next,phase,displayStartAt:running??next??starts.at(-1)};
}
// Validate every chosen session date independently, not as an uninterrupted interval.
function eventScheduleFromInput(b,quick){
 const start=Date.parse(b.startAt),end=Date.parse(b.endAt),isDaily=b.dailyRepeat===true;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<now()+60000||end<=start)fail(400,'Choose valid future start and end times.');
 if(quick){
   if(isDaily||b.dailyUntil||(Array.isArray(b.scheduleDates)&&b.scheduleDates.length))fail(400,'Quick meetups cannot repeat.');
   if(start>now()+24*3600000||end-start!==3600000||start%900000!==0)fail(400,'Quick meetups must start in a 15-minute slot within 24 hours.');
   return {start,end,dailyUntil:null,scheduleDates:[]};
 }
 if(start>auaYearEndMillis()||end>auaYearEndMillis())fail(400,'Events must finish by December 31 of the current year.');
 const first=dailyKey(start);
 if(b.scheduleDates!==undefined){
   if(!Array.isArray(b.scheduleDates)||b.scheduleDates.length>366||b.scheduleDates.some(day=>typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T12:00:00+04:00'))||dailyKey(Date.parse(day+'T12:00:00+04:00'))!==day||day.slice(0,4)!==first.slice(0,4)))fail(400,'Choose valid dates within this calendar year.');
   const dates=[...new Set(b.scheduleDates)].sort();
   if(dates.length!==b.scheduleDates.length||dates.length<1||dates[0]!==first||dates.at(-1)!==dailyKey(end))fail(400,'The first and last chosen dates must match the event start and end.');
   const startTime=auaClock(start),endTime=auaClock(end);
   if(endTime<=startTime||dates.some(d=>startOnDay(d,{start_at:start})<now()+60000))fail(400,'Every selected session must be in the future and end after its start time.');
   if(b.dailyUntil)fail(400,'Choose specific days instead of a repeat-until range.');
   return {start,end,dailyUntil:null,scheduleDates:dates.length>1?dates:[]};
 }
 // Backward compatibility for pre-v7.11 clients and existing v7.10 tests.
 if(isDaily){
   const until=String(b.dailyUntil||'');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(until)||until<=first||until.slice(0,4)!==first.slice(0,4))fail(400,'Repeat-until day must be after the start day and in the same calendar year.');
   const days=(Date.parse(until+'T00:00:00+04:00')-Date.parse(first+'T00:00:00+04:00'))/dayMillis;
   if(!Number.isSafeInteger(days)||days<1||days>365||dailyKey(end)!==until||end-start-days*dayMillis<=0||end-start-days*dayMillis>dayMillis||dailyKey(start+(end-start-days*dayMillis))!==first)fail(400,'Each daily session must end after it starts on the same day.');
   return {start,end,dailyUntil:until,scheduleDates:[]};
 }
 if(b.dailyUntil)fail(400,'Enable multiple days to choose a repeat-until day.');
 if(dailyKey(start)!==dailyKey(end))fail(400,'End time must be on the same day as start time.');
 return {start,end,dailyUntil:null,scheduleDates:[]};
}
function replaceSessionDates(id,dates){run('DELETE FROM event_session_days WHERE event_id=?',id);for(const day of dates)run('INSERT INTO event_session_days(event_id,day) VALUES(?,?)',id,day);}
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
// Stable offset pagination, with hard server-side limits. Older clients can omit params.
function page(url,defaultLimit=100){
 const rawLimit=url.searchParams.get('limit'),rawOffset=url.searchParams.get('offset');
 const limit=rawLimit===null?defaultLimit:Number(rawLimit),offset=rawOffset===null?0:Number(rawOffset);
 if(!Number.isSafeInteger(limit)||limit<1||limit>200||!Number.isSafeInteger(offset)||offset<0||offset>1000000)fail(400,'Invalid page parameters.');
 return {limit,offset};
}
function pageOutput(entries,limit,offset){return {items:entries.slice(0,limit),nextOffset:entries.length>limit?offset+limit:null};}
function addEventFilters(url,conditions,args){
 const cat=url.searchParams.get('category');
 if(cat==='Quick')conditions.push('e.is_quick=1');
 else if(cat==='Study'||cat==='Social'){conditions.push('e.is_quick=0','e.category=?');args.push(cat);}
 const search=pure(url.searchParams.get('search')||'',100).toLowerCase();
 if(search){
  conditions.push(`instr(lower(e.title || ' ' || e.description || ' ' || e.location || ' ' || host.name || ' ' || coalesce(e.course,'') || ' ' || coalesce(e.topic,'') || ' ' || coalesce(e.study_format,'') || ' ' || coalesce(e.social_activity,'')),?)>0`);
  args.push(search);
 }
 const when=url.searchParams.get('date');
 if(when==='today'||when==='tomorrow'){
  const [y,m,d]=dailyKey(now()+(when==='tomorrow'?86400000:0)).split('-').map(Number);
  const start=Date.UTC(y,m-1,d,-4);
  conditions.push('((e.start_at>=? AND e.start_at<? AND e.daily_until IS NULL AND NOT EXISTS (SELECT 1 FROM event_session_days sx WHERE sx.event_id=e.id)) OR (e.daily_until IS NOT NULL AND e.start_at<? AND e.end_at>=?) OR EXISTS (SELECT 1 FROM event_session_days sd WHERE sd.event_id=e.id AND sd.day=?))');args.push(start,start+dayMillis,start+dayMillis,start,dailyKey(start));
 }else if(['week','thisweek','thismonth'].includes(when)){
   conditions.push(`((e.end_at>=? AND e.start_at<=? AND e.daily_until IS NULL AND NOT EXISTS (SELECT 1 FROM event_session_days sx WHERE sx.event_id=e.id)) OR (e.daily_until IS NOT NULL AND e.start_at<=? AND e.end_at>=?) OR EXISTS (SELECT 1 FROM event_session_days sd WHERE sd.event_id=e.id AND sd.day BETWEEN ? AND ? AND (strftime('%s',sd.day || 'T' || strftime('%H:%M:%S',e.start_at/1000,'unixepoch','+4 hours') || '+04:00')*1000) BETWEEN ? AND ?))`);const endWindow=when==='week'?now()+3*dayMillis:when==='thisweek'?now()+(7-((new Date(now()+4*3600000).getUTCDay()+6)%7))*dayMillis:Date.UTC(Number(dailyKey(now()).slice(0,4)),Number(dailyKey(now()).slice(5,7)),1,-4);args.push(armenianDayStart(),endWindow,endWindow,armenianDayStart(),dailyKey(now()),dailyKey(endWindow),armenianDayStart(),endWindow);
 }
 const place=url.searchParams.get('place');
 if(eventLocations.some(location=>location.toLowerCase()===String(place||'').toLowerCase())){
  conditions.push('lower(trim(e.location))=lower(?)');args.push(place);
 }
 if(url.searchParams.get('join')==='open')conditions.push("e.join_policy='open'");
 if(url.searchParams.get('join')==='closed')conditions.push("e.join_policy='closed'");
 if(url.searchParams.get('available')==='1'){
  conditions.push("(e.capacity=0 OR (SELECT count(*) FROM event_members em WHERE em.event_id=e.id AND em.state='joined')<e.capacity)");
 }
}


// Campus Moments are permanent unless a member or moderator explicitly removes them.
// The calendar month still bounds the active Moment-of-the-Day contest, not retention.
function currentMonthStart(){
 const [year,month]=dailyKey(now()).split('-').map(Number);
 return Date.UTC(year,month-1,1,-4);
}
function armenianPreviousDay(){
 const key=dailyKey(now()-86400000),[y,m,d]=key.split('-').map(Number);
 const start=Date.UTC(y,m-1,d,-4);return [start,start+86400000];
}
function winningMoment(publicOnly,userId=null){
 const [,end]=armenianPreviousDay();
 const visible=publicOnly?' AND m.public_visible=1':'';
 const row=one(`SELECT m.id,m.caption,m.created_at AS createdAt,m.user_id AS userId,m.event_id AS eventId,u.name,u.moderator,u.email_verified AS emailVerified,CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END AS eventTitle,
 (SELECT count(*) FROM moment_day_votes v WHERE v.moment_id=m.id) AS likes
 FROM moments m JOIN users u ON u.id=m.user_id LEFT JOIN events e ON e.id=m.event_id
 WHERE m.hidden=0 AND m.created_at>=? AND m.created_at<?${visible}
 ORDER BY m.created_at DESC LIMIT 1`,currentMonthStart(),end);
 // The most recent completed Armenian day with a qualifying photo wins.
 // If yesterday was empty, the previous day's winner remains featured.
 if(!row)return null;
 const winningDay=dailyKey(row.createdAt);
 const [y,mo,d]=winningDay.split('-').map(Number);
 const dayStart=Date.UTC(y,mo-1,d,-4);
 const champion=one(`SELECT m.id,m.caption,m.created_at AS createdAt,m.user_id AS userId,m.event_id AS eventId,u.name,u.moderator,u.email_verified AS emailVerified,CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END AS eventTitle,
 (SELECT count(*) FROM moment_day_votes v WHERE v.moment_id=m.id) AS likes
 FROM moments m JOIN users u ON u.id=m.user_id LEFT JOIN events e ON e.id=m.event_id
 WHERE m.hidden=0 AND m.created_at>=? AND m.created_at<?${visible}
 ORDER BY likes DESC,m.created_at ASC,m.id ASC LIMIT 1`,dayStart,end<dayStart+86400000?end:dayStart+86400000);
 if(!champion)return null;
 return {...champion,liked:!!(userId&&one('SELECT 1 FROM moment_likes WHERE moment_id=? AND user_id=?',champion.id,userId)),image:publicOnly?`/api/public/moments/${champion.id}/image`:`/api/moments/${champion.id}/image`,day:winningDay};

}

// Saturday/Sunday are frozen streak days in the Asia/Yerevan calendar.
function weekdayOfKey(key){return new Date(key+'T12:00:00Z').getUTCDay();}
function weekendFrozen(){return [0,6].includes(weekdayOfKey(dailyKey(now())));}
function missedWeekdayBetween(older,newer){
 const before=Date.parse(older+'T00:00:00Z'),after=Date.parse(newer+'T00:00:00Z');
 for(let date=before+86400000;date<after;date+=86400000){const w=new Date(date).getUTCDay();if(w!==0&&w!==6)return true;}
 return false;
}
function photoStreak(userId){
 const days=sql('SELECT day FROM photo_streak_days WHERE user_id=? ORDER BY day DESC LIMIT 10000',userId);
 if(!days.length)return 0;
 const today=dailyKey(now());
 if(missedWeekdayBetween(days[0].day,today))return 0;
 let consecutive=0,previous=null;
 for(const {day} of days){
  if(previous&&missedWeekdayBetween(day,previous))break;
  consecutive++;previous=day;
 }
 return consecutive;
}
// Achievements still use the highest uninterrupted run, with weekends skipped.
const STREAK_MILESTONES=[{days:10,name:'Rookie'},{days:25,name:'Bronze'},{days:50,name:'Silver'},{days:75,name:'Diamond'},{days:100,name:'True AUA Student'}];
function streakRecord(userId){
 const days=sql('SELECT day FROM photo_streak_days WHERE user_id=? ORDER BY day ASC LIMIT 10000',userId);
 let peak=0,run=0,last=null;
 for(const {day} of days){
  const connected=last!==null&&!missedWeekdayBetween(last,day);
  run=connected?run+1:1;peak=Math.max(peak,run);last=day;
 }
 return {current:photoStreak(userId),best:peak,achievements:STREAK_MILESTONES.filter(badge=>peak>=badge.days).map(badge=>badge.name)};
}
function avatarUrl(u){return u?.avatarUpdatedAt?`/api/public/avatars/${encodeURIComponent(u.id)}?v=${u.avatarUpdatedAt}`:null;}
const emailOk=e=>/^[a-z0-9][a-z0-9._+-]{0,63}@edu\.aua\.am$/.test(e);
// New student sign-ups require the explicit first_last@edu.aua.am format.
// Existing accounts can still log in and recover passwords with their original addresses.
const registrationEmailOk=e=>/^[a-z][a-z0-9]*_[a-z][a-z0-9]*@edu\.aua\.am$/.test(e);
const sql=(q,...args)=>db.prepare(q).all(...args);
const one=(q,...args)=>db.prepare(q).get(...args);
const run=(q,...args)=>db.prepare(q).run(...args);
const pure=(s,max=200)=>typeof s==='string'?s.trim().slice(0,max):'';
const studyLevels=['','Any level','Introductory','Intermediate','Advanced'];
const studyFormats=['','Quiet study','Problem-solving','Peer teaching','Group discussion'];
const socialTypes=['','Coffee & conversation','Board games','Sports & outdoors','Movie night','Campus walk','Meet new people','Other'];
const eventLocations=['Library','Aquarium','Triangular Park','PAB','AUA Main','LAB','AUA Gym','Cafeteria','Student Union'];
function ensureInPersonLocation(location){
 if(/^(?:online|virtual|zoom|google meet|microsoft teams|discord)(?:\b|\s|$)/i.test(location))fail(400,'Online events are not supported yet. Please choose an in-person location.');
}

function eventDetailsFromInput(b,category,isQuick=false){
 // Keep legacy metadata columns for old records; no new social activity classification.
 return {course:'',topic:'',difficulty:'',studyFormat:'',socialActivity:''};
}
const isMod=u=>!!u && u.moderator===1;
const ADMIN_SCOPES=['reports','events','photos','messages','users','ratings','audit'];
function primaryAdmin(u){return isMod(u)&&(!!u.admin_owner||(!one('SELECT 1 FROM users WHERE admin_owner=1')&&Number(one('SELECT count(*) AS n FROM users WHERE moderator=1').n)===1));}
function adminScopes(u){if(!isMod(u))return [];if(primaryAdmin(u))return ADMIN_SCOPES;try{return JSON.parse(u.admin_scopes||'[]').filter(x=>ADMIN_SCOPES.includes(x));}catch{return [];}}
function adminOnly(u,scope){if(!isMod(u)||scope&&!adminScopes(u).includes(scope))fail(403,'Administrator permission required.');}
function ownerOnly(u){if(!primaryAdmin(u))fail(403,'Only the primary administrator may manage admin privileges.');}

const ADMIN_AUDIT_RETENTION_MS=7*86400000;
function pruneAdminActions(at=now()){return run('DELETE FROM admin_actions WHERE created_at<=?',at-ADMIN_AUDIT_RETENTION_MS);}
function adminLog(u,action,type,id,detail=''){run('INSERT INTO admin_actions(id,admin_email,action,target_type,target_id,detail,created_at) VALUES(?,?,?,?,?,?,?)',sid(),u.email,action,type,id,pure(detail,300),now());}


async function optionalModerationReason(req){
 // DELETE requests may have no Content-Length when proxies use chunked transport.
 // Parse the optional JSON regardless of transfer framing, with a strict size bound.
 const chunks=[];let size=0;
 for await(const part of req){size+=part.length;if(size>4000)fail(413,'Moderation reason is too long.');chunks.push(part);}
 if(!size)return 'it violates FindAUA policies';
 if((req.headers['content-type']||'').split(';')[0]!=='application/json')fail(415,'JSON requests required.');
 let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail(400,'Invalid moderation request.');}
 if(!data||Array.isArray(data)||typeof data!=='object'||(data.reason!==undefined&&typeof data.reason!=='string'))fail(400,'Invalid moderation reason.');
 return pure(data.reason,250)||'it violates FindAUA policies';
}
function moderationMessage(subject,reason){return `An administrator deleted your ${subject} because ${reason}.`;}

function notifyAdmins(message){for(const m of sql('SELECT id FROM users WHERE moderator=1'))note(m.id,message,null,'admin-report');}
const prod=process.env.NODE_ENV==='production';
const cookieOpts=(age=3*86400)=>`Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.FINDAUA_SECURE_COOKIE==='true'?'; Secure':''}`;
function cookies(req){const obj={}; for(const piece of String(req.headers.cookie||'').split(';')){const i=piece.indexOf('='); if(i>0)obj[piece.slice(0,i).trim()]=piece.slice(i+1).trim();} return obj;}
function getUser(req){const tok=cookies(req).findaua_sid; if(!tok||!/^\w{32,128}$/.test(tok))return null; const row=one(`SELECT u.id,u.email,u.name,u.major,u.year,u.bio,u.moderator,u.admin_owner,u.admin_scopes,u.pending_admin_scopes AS pendingAdminScopes,u.event_blocked,u.content_blocked AS contentBlocked,u.email_verified AS emailVerified,u.created_at,u.avatar_updated_at AS avatarUpdatedAt FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`,hash(tok),now());return row||null;}
function issue(res,userId){run('DELETE FROM sessions WHERE user_id=? AND expires_at<?',userId,now());let token=crypto.randomBytes(32).toString('hex');const age=3*86400;run('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)',hash(token),userId,now()+age*1000);res.setHeader('Set-Cookie',`findaua_sid=${token}; ${cookieOpts(age)}`);}
const send=(res,status,body,headers={})=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(prod&&process.env.FINDAUA_SECURE_COOKIE==='true'?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{}),...headers});res.end(JSON.stringify(body));};
function fail(code,message){const err=new Error(message);err.status=code;throw err;}
async function body(req,limit=7000000){if(Number(req.headers['content-length']||0)>limit)fail(413,'Upload too large.');const chunks=[];let size=0; for await (const ch of req){size+=ch.length;if(size>limit)fail(413,'Upload too large.');chunks.push(ch);} let obj; try{obj=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail(400,'Invalid JSON request.')}if(!obj||typeof obj!=='object'||Array.isArray(obj))fail(400,'Invalid request.');return obj;}
function checkWrite(req){const type=(req.headers['content-type']||'').split(';')[0];if(type!=='application/json')fail(415,'JSON requests required.');const origin=req.headers.origin;if(origin){try{const u=new URL(origin);const host=req.headers.host;if(u.host!==host)fail(403,'Cross-site request rejected.');}catch{fail(403,'Cross-site request rejected.');}}}
function auth(u){if(!u)fail(401,'Please sign in first.');}
function blocked(a,b){return !!one('SELECT 1 FROM user_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)',a,b,b,a);}
function note(userId,message,eventId=null,kind='event',dedupe=null){
 if(!userId)return;
 run('INSERT OR IGNORE INTO notifications(id,user_id,event_id,kind,message,dedupe,created_at) VALUES(?,?,?,?,?,?,?)',sid(),userId,eventId,kind,pure(message,280),dedupe,now());
}
// Keep unread notices until viewed; delete read notices three days after creation.
// The cutoff uses the notification's original creation time, not the time it was read.
const READ_NOTIFICATION_RETENTION_MS=3*86400000;
function pruneReadNotifications(at=now()){
 return run('DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at<=?',at-READ_NOTIFICATION_RETENTION_MS);
}
function notifyMembers(eventId,message,kind='event',except=null){for(const x of sql("SELECT user_id AS id FROM event_members WHERE event_id=? AND state='joined'",eventId)){if(x.id!==except)note(x.id,message,eventId,kind);}}
function promote(eventId){
 const e=getEvent(eventId); if(e.status!=='active'||eventPhase(e)!=='upcoming'||!nextEventStart(e))return;
 while(e.join_policy==='open' && (e.capacity===0 || Number(one("SELECT count(*) AS n FROM event_members WHERE event_id=? AND state='joined'",eventId).n)<e.capacity)){
   const next=one("SELECT w.user_id FROM event_waitlist w LEFT JOIN event_members m ON m.event_id=w.event_id AND m.user_id=w.user_id WHERE w.event_id=? AND coalesce(m.state,'left')!='removed' ORDER BY w.created_at,w.rowid LIMIT 1",eventId);
   if(!next)break;
   run('DELETE FROM event_waitlist WHERE event_id=? AND user_id=?',eventId,next.user_id);
   if(blocked(e.host_id,next.user_id))continue;
   run("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?) ON CONFLICT(event_id,user_id) DO UPDATE SET state='joined',joined_at=excluded.joined_at",eventId,next.user_id,now());
   note(next.user_id,`A spot opened! You are now attending ${e.title}.`,eventId,'waitlist');note(e.host_id,`${one('SELECT name FROM users WHERE id=?',next.user_id)?.name||'A student'} joined ${e.title} from the waitlist.`,eventId,'join');
 }
}
function sendReminders(userId){
 for(const e of sql(`SELECT e.id,e.title,e.start_at,e.end_at,e.daily_until FROM events e JOIN event_members m ON m.event_id=e.id AND m.user_id=? AND m.state='joined' WHERE e.status='active' AND e.end_at>? LIMIT 75`,userId,now())){
   const upcoming=nextEventStart(e);if(upcoming&&upcoming<=now()+10*60000)note(userId,`Starting in 10 minutes: ${e.title}`,e.id,'reminder',`reminder:${e.id}:${dailyKey(upcoming)}`);
 }
}
function isMember(eventId,userId){return !!one(`SELECT 1 FROM event_members WHERE event_id=? AND user_id=? AND state='joined'`,eventId,userId);}
function ratingInfo(userId){if(one('SELECT moderator FROM users WHERE id=?',userId)?.moderator)return null;const r=one('SELECT count(*) AS total, round(avg(score),1) AS average FROM ratings WHERE to_user=?',userId);return {count:r?.total||0,average:(r?.total||0)>=1?r.average:null};}
function userPublic(u){const streak=streakRecord(u.id);return {bestStreak:streak.best,achievements:streak.achievements,id:u.id,name:u.name,major:u.major,year:u.year,bio:u.bio,emailVerified:!!u.email_verified,moderator:!!u.moderator,rating:u.moderator?null:ratingInfo(u.id),avatarUpdatedAt:u.avatarUpdatedAt??u.avatar_updated_at??null,avatarUrl:avatarUrl({...u,avatarUpdatedAt:u.avatarUpdatedAt??u.avatar_updated_at})};}
function eventData(e,u){
 const state=u?one('SELECT state FROM event_members WHERE event_id=? AND user_id=?',e.id,u.id)?.state:null;
 const memberCount=one("SELECT count(*) AS n FROM event_members WHERE event_id=? AND state='joined'",e.id).n;
 // Event participation is visible in event details for all event types, including
 // Quick Meetups and approval-required sessions. Pending requests stay private.
 // Never expose participants' email addresses or other login credentials.
 const members=sql(`SELECT us.id,us.name,us.major,us.year,us.moderator,us.email_verified AS emailVerified,us.avatar_updated_at AS avatarUpdatedAt FROM event_members m JOIN users us ON us.id=m.user_id WHERE m.event_id=? AND m.state='joined' ORDER BY m.joined_at`,e.id).map(a=>({...a,rating:ratingInfo(a.id)}));
 const waitCount=one('SELECT count(*) AS n FROM event_waitlist WHERE event_id=?',e.id).n;
 const waitPos=u?one('SELECT count(*) AS pos FROM event_waitlist WHERE event_id=? AND created_at <=(SELECT created_at FROM event_waitlist WHERE event_id=? AND user_id=?)',e.id,e.id,u.id):null;
 const waitlisted=!!(u&&one('SELECT 1 FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,u.id));
 const requested=!!(u&&one('SELECT 1 FROM event_requests WHERE event_id=? AND user_id=?',e.id,u.id));
 const pending=e.host_id===u?.id ? sql('SELECT us.id,us.name,us.major,us.year,us.moderator,us.email_verified AS emailVerified,us.avatar_updated_at AS avatarUpdatedAt FROM event_requests r JOIN users us ON us.id=r.user_id WHERE r.event_id=? ORDER BY r.created_at',e.id).map(person=>({...person,rating:ratingInfo(person.id)})) : [];
 const saved=!!(u&&one('SELECT 1 FROM saved_events WHERE event_id=? AND user_id=?',e.id,u.id));
 return {id:e.id,title:e.title,category:e.category,description:e.description,location:e.location,course:e.course||'',topic:e.topic||'',difficulty:e.difficulty||'',studyFormat:e.study_format||'',socialActivity:e.social_activity||'',startAt:e.start_at,endAt:e.end_at,capacity:e.capacity,joinPolicy:e.join_policy||'open',status:e.status,hostId:e.host_id,hostName:e.host_name || one('SELECT name FROM users WHERE id=?',e.host_id)?.name,hostVerified:!!(e.host_verified??one('SELECT email_verified FROM users WHERE id=?',e.host_id)?.email_verified),hostModerator:!!(e.host_moderator??one('SELECT moderator FROM users WHERE id=?',e.host_id)?.moderator),memberCount,members,state:state||null,waitCount,waitlisted,requested,pending,pendingCount:pending.length,waitPosition:waitlisted?waitPos?.pos||1:null,saved,quick:!!e.is_quick,recurring:sessionDates(e).length>1,...schedulePayload(e),isHost:u?.id===e.host_id,canJoin:e.status==='active'&&eventPhase(e)==='upcoming'&&!!nextEventStart(e)&&state!=='removed'&&!blocked(e.host_id,u?.id||'')};
}
function eventListData(e,u){
 const state=u?one('SELECT state FROM event_members WHERE event_id=? AND user_id=?',e.id,u.id)?.state:null;
 const memberCount=one("SELECT count(*) AS n FROM event_members WHERE event_id=? AND state='joined'",e.id).n;
 const waitCount=one('SELECT count(*) AS n FROM event_waitlist WHERE event_id=?',e.id).n;
 const waitlisted=!!(u&&one('SELECT 1 FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,u.id));
 const requested=!!(u&&one('SELECT 1 FROM event_requests WHERE event_id=? AND user_id=?',e.id,u.id));
 const saved=!!(u&&one('SELECT 1 FROM saved_events WHERE event_id=? AND user_id=?',e.id,u.id));
 return {id:e.id,title:e.title,category:e.category,description:e.description,location:e.location,course:e.course||'',topic:e.topic||'',difficulty:e.difficulty||'',studyFormat:e.study_format||'',socialActivity:e.social_activity||'',startAt:e.start_at,endAt:e.end_at,capacity:e.capacity,joinPolicy:e.join_policy||'open',status:e.status,hostId:e.host_id,hostName:e.host_name,hostVerified:!!(e.host_verified??one('SELECT email_verified FROM users WHERE id=?',e.host_id)?.email_verified),hostModerator:!!(e.host_moderator??one('SELECT moderator FROM users WHERE id=?',e.host_id)?.moderator),memberCount,waitCount,state:state||null,waitlisted,requested,saved,quick:!!e.is_quick,recurring:sessionDates(e).length>1,...schedulePayload(e),isHost:u?.id===e.host_id,canJoin:e.status==='active'&&eventPhase(e)==='upcoming'&&!!nextEventStart(e)&&state!=='removed'};
}
function publicEventList(rows){
 // Public feeds expose attendee counts, never attendee identities.
 return rows.map(e=>eventListData(e,null));
}
function getEvent(id){const e=one('SELECT e.*,u.name AS host_name,u.email_verified AS host_verified,u.moderator AS host_moderator FROM events e JOIN users u ON u.id=e.host_id WHERE e.id=?',id);if(!e)fail(404,'Event not found.');return e;}
const jsonTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'};
const requests=new Map();
const authAttempts=new Map();
const accountFingerprint=email=>hash(email).slice(0,24);
function bucket(map,key,limit,windowMs=60000){
 const ts=now();let entry=map.get(key);
 if(!entry||entry.reset<=ts){entry={n:0,reset:ts+windowMs};map.set(key,entry);}
 if(++entry.n>limit)fail(429,'Too many requests. Please try again shortly.');
 if(map.size>5000){for(const [k,v] of map){if(v.reset<=ts)map.delete(k);}if(map.size>10000)map.clear();}
}
function throttle(req,u){
 // Authenticated users never share a quota simply because they use the same campus Wi-Fi.
 // Guests have a more generous read quota; expensive writes have separate safeguards.
 const ip=clientAddress(req);
 if(u)bucket(requests,'user:'+u.id,300);
 else bucket(requests,'public:'+ip,900);
}
// One university Wi-Fi may NAT hundreds of legitimate students behind one IP.
// Keep the stricter per-email limit to resist credential guessing, and retain
// an IP-wide emergency cap rather than counting 200 different accounts as abuse.
function limitLoginAttempt(email,req){bucket(authAttempts,'email:'+accountFingerprint(email),12,5*60000);bucket(authAttempts,'ip:'+clientAddress(req),800,5*60000);}
function verificationCode(){return crypto.randomInt(0,100000000).toString().padStart(8,'0');}
function codeHash(email,kind,code,salt){return hash([email,kind,code,salt].join(':'));}
function useCode(email,kind,code){const entry=one('SELECT * FROM account_codes WHERE email=? AND purpose=?',email,kind);if(!entry||entry.expires_at<now()||entry.attempts>=5)fail(400,'Invalid or expired verification code.');run('UPDATE account_codes SET attempts=attempts+1 WHERE email=? AND purpose=?',email,kind);if(!/^\d{8}$/.test(String(code||''))||!crypto.timingSafeEqual(Buffer.from(codeHash(email,kind,code,entry.salt)),Buffer.from(entry.code_hash)))fail(400,'Invalid or expired verification code.');return entry;}
async function dispatchCode(email,kind,fields={}){const previous=one('SELECT expires_at FROM account_codes WHERE email=? AND purpose=?',email,kind);if(previous&&previous.expires_at>now()+9*60000)return false;const code=verificationCode(),salt=crypto.randomBytes(16).toString('hex');await sendAccountCode(email,code,kind);run('INSERT INTO account_codes(email,purpose,code_hash,salt,pending_name,pending_salt,pending_hash,expires_at,attempts) VALUES(?,?,?,?,?,?,?,?,0) ON CONFLICT(email,purpose) DO UPDATE SET code_hash=excluded.code_hash,salt=excluded.salt,pending_name=excluded.pending_name,pending_salt=excluded.pending_salt,pending_hash=excluded.pending_hash,expires_at=excluded.expires_at,attempts=0',email,kind,codeHash(email,kind,code,salt),salt,fields.name||null,fields.salt||null,fields.hash||null,now()+10*60000);}

// Backpressure protects memory and keeps the event loop responsive during burst photo uploads.
const writeWindows=new Map();
function contentQuota(userId,kind,limit,windowMs){bucket(writeWindows,kind+':'+userId,limit,windowMs);}
const MAX_PHOTOS_PER_DAY=3;
const MAX_GLOBAL_IMAGE_BYTES=(Number.isFinite(Number(process.env.FINDAUA_MAX_PHOTO_GB))&&Number(process.env.FINDAUA_MAX_PHOTO_GB)>=1&&Number(process.env.FINDAUA_MAX_PHOTO_GB)<=100?Number(process.env.FINDAUA_MAX_PHOTO_GB):4)*1024**3;
function photoQuota(userId,bytes,isAdministrator=false){
 const daily=one('SELECT posts FROM photo_daily_posts WHERE user_id=? AND day=?',userId,dailyKey(now()))?.posts||0;
 if(!isAdministrator&&daily>=MAX_PHOTOS_PER_DAY)fail(429,'Daily photo limit reached. Maximum 3 Campus Moments per student per day (Armenia time).');
 const total=one('SELECT coalesce(sum(file_bytes),0) AS bytes FROM moments').bytes;
 if(total+bytes>MAX_GLOBAL_IMAGE_BYTES)fail(507,'Photo storage is temporarily full. Please contact FindAUA support.');
 try{const st=fs.statfsSync(DATA);if(st.bavail*st.bsize < Math.max(2*1024**3,bytes*2))fail(507,'Insufficient photo storage.');}catch(error){if(error.status)throw error;}
}
// Bound pending uploads. This accommodates an expected ~200-student launch burst
// without processing more than eight image writes concurrently.
const PHOTO_UPLOAD_CONCURRENCY=8, PHOTO_UPLOAD_QUEUE_MAX=200, photoUploadQueue=[];
let uploadsInFlight=0;
async function withUploadSlot(work){
 if(uploadsInFlight>=PHOTO_UPLOAD_CONCURRENCY)await new Promise((resolve,reject)=>{
   if(photoUploadQueue.length>=PHOTO_UPLOAD_QUEUE_MAX)return reject(Object.assign(new Error('Photo uploads are busy. Your photo was not submitted; please retry in a moment.'),{status:503,code:'UPLOAD_BUSY',retryAfter:2}));
   photoUploadQueue.push(resolve);
 });
 else uploadsInFlight++;
 try{return await work();}
 // Hand the occupied slot directly to the next waiter, avoiding queue jumping
 // or briefly exceeding the concurrency cap when multiple requests arrive.
 finally{const next=photoUploadQueue.shift();if(next)next();else uploadsInFlight--;}
}

// Lightweight live invalidations: no student data, message text, or tokens in the stream.
// Browsers fetch their own permission-checked APIs after receiving an invalidation.
const liveConnections=new Set();
const LIVE_MAX_CONNECTIONS=250, LIVE_PING_MS=20000;
let liveRevision=0, pendingLiveTopics=new Set(), liveFlushTimer=null;
function publishLive(topics){
 for(const topic of topics)pendingLiveTopics.add(topic);
 if(liveFlushTimer)return;
 liveFlushTimer=setTimeout(()=>{
   liveFlushTimer=null;
   if(!pendingLiveTopics.size)return;
   const payload=`event: update\ndata: ${JSON.stringify({topics:[...pendingLiveTopics],revision:++liveRevision})}\n\n`;
   pendingLiveTopics.clear();
   for(const client of [...liveConnections]){
     if(client.res.destroyed||client.res.writableEnded){client.close();continue;}
     // Never allow a stuck connection to build an unlimited output buffer.
     if(client.res.writableLength>65536){client.close();continue;}
     try{client.res.write(payload);}catch{client.close();}
   }
 },160);
 liveFlushTimer.unref();
}
function liveMutationTopics(method,pathname){
 if(!['POST','PATCH','DELETE'].includes(method))return [];
 if(pathname.endsWith('/messages/read')||pathname==='/api/notifications/read')return [];
 if(pathname==='/api/notifications/clear')return ['notifications'];
 if(/^\/api\/events\/[^/]+\/messages$/.test(pathname))return ['chat','notifications'];
 if(pathname.startsWith('/api/events'))return ['events','notifications','chat'];
 if(pathname.startsWith('/api/moments')||pathname.startsWith('/api/mod/moments'))return ['moments','notifications'];
 if(pathname.startsWith('/api/admin/moments'))return ['moments','notifications','admin'];
 if(pathname.startsWith('/api/admin/messages'))return ['chat','notifications','admin'];
 if(pathname.startsWith('/api/admin')||pathname.startsWith('/api/mod'))return ['events','moments','chat','notifications','admin'];
 if(pathname.startsWith('/api/profile')||pathname.startsWith('/api/auth'))return ['events','moments','notifications','profiles'];
 if(pathname.startsWith('/api/giveaway'))return ['giveaway','notifications'];
 if(pathname.startsWith('/api/reports'))return ['moments','notifications','admin'];
 if(pathname.startsWith('/api/'))return ['events','moments','notifications'];
 return [];
}
function openLiveStream(req,res,u){
 const identity=u?'member:'+u.id:'guest:'+clientAddress(req);
 const count=[...liveConnections].filter(client=>client.identity===identity).length;
 if(liveConnections.size>=LIVE_MAX_CONNECTIONS||count>=(u?4:40))fail(503,'Live updates are busy. Automatic refresh remains available.');
 req.setTimeout(0);
 res.setTimeout(0);
 req.socket?.setNoDelay?.(true);
 res.writeHead(200,{
   'Content-Type':'text/event-stream; charset=utf-8',
   'Cache-Control':'no-cache, no-store, no-transform',
   'Connection':'keep-alive',
   'X-Accel-Buffering':'no',
   'X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'none'",
 });
 res.flushHeaders();
 res.write('retry: 2500\nevent: ready\ndata: {}\n\n');
 const client={res,identity,close:null};
 const pulse=setInterval(()=>{
   if(res.destroyed||res.writableEnded){client.close();return;}
   try{res.write('event: heartbeat\ndata: {}\n\n');}catch{client.close();}
 },LIVE_PING_MS);
 pulse.unref();
 client.close=()=>{if(!liveConnections.delete(client))return;clearInterval(pulse);if(!res.destroyed&&!res.writableEnded)res.end();};
 liveConnections.add(client);
 res.on('close',client.close);
}

async function api(req,res,url){
 const method=req.method;const parts=url.pathname.split('/').filter(Boolean);const u=getUser(req);
 throttle(req,u);
 if(method==='GET'&&url.pathname==='/api/live')return openLiveStream(req,res,u);
 const topics=liveMutationTopics(method,url.pathname);
 if(topics.length)res.once('finish',()=>{if(res.statusCode>=200&&res.statusCode<300)publishLive(topics);});
 if(method==='GET'&&parts[1]==='public'&&parts[2]==='avatars'&&parts.length===4){
   if(!/^[a-f0-9-]{10,80}$/i.test(parts[3]))fail(404,'Avatar not found.');
   const row=one('SELECT avatar_jpeg,avatar_updated_at FROM users WHERE id=?',parts[3]);
   if(!row?.avatar_jpeg)fail(404,'Avatar unavailable.');
   const etag=`W/"av-${parts[3]}-${row.avatar_updated_at||row.avatar_jpeg.length}"`;
   const cache=url.searchParams.has('v')?'public, max-age=604800, immutable':'public, max-age=300';
   if(req.headers['if-none-match']===etag){res.writeHead(304,{'Cache-Control':cache,'ETag':etag});res.end();return;}
   res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':String(row.avatar_jpeg.length),'Cache-Control':cache,'ETag':etag,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});res.end(row.avatar_jpeg);return;
 }
 if(method==='GET'&&url.pathname==='/api/public/giveaway')return send(res,200,giveawayPublic(u));
 if(method==='POST'&&url.pathname==='/api/giveaway/join')return send(res,200,giveawayJoin(u));
 if(method==='GET'&&url.pathname==='/api/health'){const ready=one('SELECT 1 AS ok');return send(res,ready?.ok===1?200:503,{ok:ready?.ok===1,service:'FindAUA'});}
 if(method==='GET'&&url.pathname==='/api/session'){
   if(u){const token=cookies(req).findaua_sid;run('UPDATE sessions SET expires_at=? WHERE token_hash=?',now()+3*86400000,hash(token));res.setHeader('Set-Cookie',`findaua_sid=${token}; ${cookieOpts(3*86400)}`);}
   return send(res,200,{user:u?{...u,adminOwner:primaryAdmin(u),adminScopes:adminScopes(u),adminInvitePending:!isMod(u)&&JSON.parse(u.pendingAdminScopes||'[]').length>0,rating:ratingInfo(u.id),moderator:isMod(u),streak:photoStreak(u.id),streakFrozen:weekendFrozen(),bestStreak:streakRecord(u.id).best,achievements:streakRecord(u.id).achievements,avatarUrl:avatarUrl(u)}:null,verification:'email-format-only'});
 }
 // Public read-only feed. No student emails, authentication tokens, requests, messages or private photos.
 if(method==='GET'&&url.pathname==='/api/public/events'){
   const {limit,offset}=page(url,20);
   const conditions=["e.status='active'",'e.end_at>=?'],args=[armenianDayStart()];addEventFilters(url,conditions,args);
   const rows=sql(`SELECT e.*,host.name AS host_name,host.email_verified AS host_verified,host.moderator AS host_moderator FROM events e JOIN users host ON host.id=e.host_id WHERE ${conditions.join(' AND ')} ORDER BY e.created_at DESC,e.id DESC LIMIT ? OFFSET ?`,...args,limit+1,offset);
   const results=pageOutput(rows,limit,offset);
   return send(res,200,{events:publicEventList(results.items),nextOffset:results.nextOffset});
 }
 if(method==='GET'&&parts[1]==='public'&&parts[2]==='events'&&parts.length===4){
   const e=getEvent(parts[3]);
   if(e.status!=='active'||!['upcoming','in-progress'].includes(eventPhase(e)))fail(404,'Event details unavailable after it has ended.');
   return send(res,200,{event:eventData(e,null)});
 }
 if(method==='GET'&&url.pathname==='/api/public/moments'){
   const {limit,offset}=page(url,60);
   const rows=sql(`SELECT m.id,m.caption,m.created_at AS createdAt,m.user_id AS userId,m.event_id AS eventId,u.name,u.moderator,u.email_verified AS emailVerified,CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END AS eventTitle,(SELECT count(*) FROM moment_likes l WHERE l.moment_id=m.id) AS likes FROM moments m JOIN users u ON u.id=m.user_id LEFT JOIN events e ON e.id=m.event_id WHERE m.hidden=0 AND m.public_visible=1 ORDER BY m.created_at DESC,m.id DESC LIMIT ? OFFSET ?`,limit+1,offset);
   const results=pageOutput(rows,limit,offset);
   const entries=results.items.map(m=>({...m,liked:false,image:`/api/public/moments/${m.id}/image`,day:dailyKey(m.createdAt)}));
   return send(res,200,{moments:entries,nextOffset:results.nextOffset,winner:winningMoment(true),timezone:'Asia/Yerevan',currentDay:dailyKey(now())});
 }
 if(method==='GET'&&parts[1]==='public'&&parts[2]==='moments'&&parts.length>=4){
   const m=one('SELECT * FROM moments WHERE id=? AND hidden=0 AND public_visible=1',parts[3]);
   if(!m)fail(404,'Photo unavailable.');
   if(parts.length===5&&parts[4]==='image'){
     const imageFile=path.join(UPLOADS,m.image_file);if(!fs.existsSync(imageFile))fail(404,'Photo missing.');
     const st=fs.statSync(imageFile);
     const etag=`W/"pub-m-${m.id}-${st.size}"`;
     const cache='public, max-age=86400, stale-while-revalidate=604800';
     if(req.headers['if-none-match']===etag){res.writeHead(304,{'Cache-Control':cache,'ETag':etag});res.end();return;}
     res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':String(st.size),'Cache-Control':cache,'ETag':etag,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});fs.createReadStream(imageFile).pipe(res);return;
   }
   if(parts.length===5&&parts[4]==='comments')fail(404,'Photo comments are no longer available.');
 }

 if(['POST','PATCH','DELETE'].includes(method)){
   if(method==='DELETE'){const origin=req.headers.origin;if(origin){try{if(new URL(origin).host!==req.headers.host)fail(403,'Cross-site request rejected.');}catch{fail(403,'Cross-site request rejected.');}}}
   else checkWrite(req);
 }
 if(method==='POST'&&url.pathname==='/api/auth/register'){
   // Registrations are disabled in production until the owner explicitly selects format-only.
   // Domain-shaped addresses are NOT proof of ownership or current enrollment.
   if(prod && process.env.FINDAUA_SIGNUP_MODE!=='format-only')fail(403,'Registrations are temporarily closed. Contact the FindAUA administrator.');
   const b=await body(req,10000);const email=pure(b.email,128).toLowerCase(), password=b.password;
   limitLoginAttempt(email,req);
   // Limit mass fake-account creation while allowing a campus NAT to onboard 200+ students.
   bucket(authAttempts,'registration-ip:'+clientAddress(req),300,3600000);
   if(one('SELECT 1 FROM banned_emails WHERE email_hash=?',hash(email)))fail(403,'This email address is not eligible for registration.');
   if(!registrationEmailOk(email))fail(400,'Use the format name_surname@edu.aua.am (letters or digits).');
   if(typeof password!=='string'||password.length<8||password.length>128)fail(400,'Choose a password between 8 and 128 characters.');
   const name=validatedName(b.name);const nameKey=canonicalName(name);if(one('SELECT 1 FROM users WHERE name_key=?',nameKey))fail(409,'This display name is already taken. Please choose another.');
   if(one('SELECT id FROM users WHERE email=?',email))fail(409,'An account already exists for this email.');
   const salt=crypto.randomBytes(16).toString('hex'),passhash=(await scryptAsync(password,salt,64)).toString('hex'),id=sid();
   // Sign-up is immediate. An @edu.aua.am suffix does NOT prove ownership.
   // The product intentionally does not show any verified/unverified labels.
   run('INSERT INTO users(id,email,salt,password_hash,name,name_key,email_verified,created_at) VALUES(?,?,?,?,?,?,0,?)',id,email,salt,passhash,name,nameKey,now());issue(res,id);
   return send(res,201,{ok:true});
 }
 if(method==='POST'&&url.pathname==='/api/auth/request-reset'){
   const b=await body(req,3000),email=pure(b.email,128).toLowerCase();
   if(!emailOk(email))fail(400,'Use an @edu.aua.am email.');limitLoginAttempt(email,req);
   if(one('SELECT id FROM users WHERE email=?',email))await dispatchCode(email,'reset');
   return send(res,200,{ok:true,message:'If this account exists, a password reset code has been emailed.'});
 }
 if(method==='POST'&&url.pathname==='/api/auth/reset'){
   const b=await body(req,5000),email=pure(b.email,128).toLowerCase(),password=b.password;
   if(!emailOk(email))fail(400,'Invalid email.');limitLoginAttempt(email,req);
   if(typeof password!=='string'||password.length<12||password.length>128)fail(400,'New password must contain 12–128 characters.');
   useCode(email,'reset',b.code);const salt=crypto.randomBytes(16).toString('hex'),passhash=(await scryptAsync(password,salt,64)).toString('hex');
   const user=one('SELECT id FROM users WHERE email=?',email);if(!user)fail(400,'Invalid or expired verification code.');
   db.exec('BEGIN IMMEDIATE');try{
     run('UPDATE users SET salt=?,password_hash=? WHERE id=?',salt,passhash,user.id);
     run('DELETE FROM sessions WHERE user_id=?',user.id);
     run('DELETE FROM account_codes WHERE email=?',email);
     db.exec('COMMIT');
   }catch(err){db.exec('ROLLBACK');throw err;}
   return send(res,200,{ok:true});
 }
 if(method==='POST'&&url.pathname==='/api/auth/login'){
   const b=await body(req,10000);const email=pure(b.email,128).toLowerCase();const pw=typeof b.password==='string'?b.password:'';
   limitLoginAttempt(email,req);
   const found=one('SELECT * FROM users WHERE email=?',email);
   const candidate=await scryptAsync(pw.slice(0,128),found?.salt||'0'.repeat(32),64);
   if(!found||!crypto.timingSafeEqual(candidate,Buffer.from(found.password_hash,'hex')))fail(401,'Incorrect email or password.');
   if(found.moderator){if(prod&&!found.admin_totp_secret&&found.admin_owner)fail(403,'Primary administrator authenticator setup is required.');if(found.admin_totp_secret&&!b.otp)return send(res,401,{error:'Enter the six-digit authenticator code.',code:'SECOND_FACTOR_REQUIRED'});if(found.admin_totp_secret&&!totpValid(found.admin_totp_secret,b.otp))fail(401,'Invalid authenticator code.');}
   issue(res,found.id);return send(res,200,{ok:true});
 }
 // v7.14.1 optional verification: owning a domain-shaped address is NOT
 // proof of identity. Only a delivered, single-use code can set this flag.
 if(method==='POST'&&url.pathname==='/api/profile/email-verification/request'){
   auth(u);if(u.emailVerified)return send(res,200,{ok:true,verified:true});
   bucket(authAttempts,'profile-email-hour:'+u.id,5,3600000);
   // Shared campus NAT: per-account 5/hour plus resend cooldown remain active.
   bucket(authAttempts,'profile-email-ip:'+clientAddress(req),600,3600000);
   const sent=await dispatchCode(u.email,'profile-verify');
   return send(res,200,{ok:true,sent:sent!==false,message:sent===false?'Wait one minute before requesting another code.':'Verification code sent to your AUA email.'});
 }
 if(method==='POST'&&url.pathname==='/api/profile/email-verification/confirm'){
   auth(u);const b=await body(req,2000);
   if(u.emailVerified)return send(res,200,{ok:true,verified:true});
   bucket(authAttempts,'profile-email-verify:'+u.id,12,10*60000);
   useCode(u.email,'profile-verify',b.code);
   db.exec('BEGIN IMMEDIATE');try{
     run('UPDATE users SET email_verified=1 WHERE id=? AND email=?',u.id,u.email);
     run("DELETE FROM account_codes WHERE email=? AND purpose='profile-verify'",u.email);
     db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e;}
   return send(res,200,{ok:true,verified:true});
 }
 if(method==='POST'&&url.pathname==='/api/profile/admin-2fa/start'){
   auth(u);if(u.moderator&&one('SELECT admin_totp_secret FROM users WHERE id=?',u.id)?.admin_totp_secret)fail(409,'Administrator authenticator is already configured.');if(!u.moderator&&!(JSON.parse(u.pendingAdminScopes||'[]').length))fail(403,'An administrator invitation is required.');const secret=crypto.randomBytes(20).toString('hex'); // Converted to RFC 4648 base32 below.
   const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bit=0,value=0,base32='';for(const byte of Buffer.from(secret,'hex')){value=(value<<8)|byte;bit+=8;while(bit>=5){base32+=chars[(value>>>(bit-=5))&31];}}if(bit)base32+=chars[(value<<(5-bit))&31];
   run('INSERT INTO admin_totp_enrollment(user_id,secret,created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,created_at=excluded.created_at',u.id,base32,now());
   return send(res,200,{secret:base32});
 }
 if(method==='POST'&&url.pathname==='/api/profile/admin-2fa/confirm'){
   auth(u);const b=await body(req,1000),row=one('SELECT * FROM admin_totp_enrollment WHERE user_id=?',u.id);
   if(!row||row.created_at<now()-10*60000||!totpValid(row.secret,b.code))fail(400,'Invalid or expired authenticator code.');
   db.exec('BEGIN IMMEDIATE');let promoted=false;
   try{
     const pending=one('SELECT pending_admin_scopes FROM users WHERE id=?',u.id)?.pending_admin_scopes||'[]';
     let scopes=[];try{scopes=JSON.parse(pending);}catch{}
     scopes=Array.isArray(scopes)?scopes.filter(x=>ADMIN_SCOPES.includes(x)):[];
     run('UPDATE users SET admin_totp_secret=?,moderator=CASE WHEN ? THEN 1 ELSE moderator END,admin_scopes=CASE WHEN ? THEN ? ELSE admin_scopes END,pending_admin_scopes=? WHERE id=?',row.secret,scopes.length?1:0,scopes.length?1:0,JSON.stringify(scopes),'[]',u.id);
     run('DELETE FROM admin_totp_enrollment WHERE user_id=?',u.id);
     if(scopes.length){run('DELETE FROM sessions WHERE user_id=?',u.id);promoted=true;}
     db.exec('COMMIT');
   }catch(error){db.exec('ROLLBACK');throw error;}
   return send(res,200,{ok:true,promoted});
 }
 if(method==='POST'&&url.pathname==='/api/auth/logout-all'){auth(u);run('DELETE FROM sessions WHERE user_id=?',u.id);res.setHeader('Set-Cookie','findaua_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');return send(res,200,{ok:true});}
 if(method==='POST'&&url.pathname==='/api/auth/logout'){
   if(u){const tok=cookies(req).findaua_sid;if(tok)run('DELETE FROM sessions WHERE token_hash=?',hash(tok));}
   res.setHeader('Set-Cookie','findaua_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');return send(res,200,{ok:true});
 }
 auth(u);
 if(method==='PATCH'&&url.pathname==='/api/profile/avatar'){
   contentQuota(u.id,'avatar',12,3600000);
   const b=await body(req,650000);
   if(typeof b.image!=='string'||!b.image.startsWith('data:image/jpeg;base64,'))fail(400,'Please upload a JPEG profile photo.');
   const raw=b.image.slice('data:image/jpeg;base64,'.length);
   if(raw.length>550000||!/^[A-Za-z0-9+/=]+$/.test(raw))fail(413,'Profile photo is too large.');
   const jpeg=Buffer.from(raw,'base64');
   if(jpeg.length<100||jpeg.length>400*1024)fail(413,'Profile photo must be under 400 KB.');
   let safe,dimensions;
   try{dimensions=jpegDimensions(jpeg);safe=sanitizeJpeg(jpeg);}catch{fail(400,'Invalid profile JPEG.');}
   if(safe.length>400*1024)fail(413,'Profile photo must be under 400 KB.');
   if(dimensions.width>512||dimensions.height>512||dimensions.width<64||dimensions.height<64)fail(400,'Profile photo dimensions must be between 64 and 512 pixels.');
   run('UPDATE users SET avatar_jpeg=?,avatar_updated_at=? WHERE id=?',safe,now(),u.id);
   return send(res,200,{ok:true});
 }
 if(method==='DELETE'&&url.pathname==='/api/profile/avatar'){
   run('UPDATE users SET avatar_jpeg=NULL,avatar_updated_at=NULL WHERE id=?',u.id);
   return send(res,200,{ok:true});
 }
 if(method==='PATCH'&&url.pathname==='/api/profile'){
   const b=await body(req,12000);const name=validatedName(b.name,{allowReserved:isMod(u)}),nameKey=canonicalName(name),major=pure(b.major,100),year=pure(b.year,35),bio=pure(b.bio,350);
   if(one('SELECT 1 FROM users WHERE name_key=? AND id<>?',nameKey,u.id))fail(409,'This display name is already taken. Please choose another.');
   run('UPDATE users SET name=?,name_key=?,major=?,year=?,bio=? WHERE id=?',name,nameKey,major,year,bio,u.id);return send(res,200,{ok:true});
 }
 if(method==='GET'&&url.pathname==='/api/notifications'){
   pruneReadNotifications();
   sendReminders(u.id);
   const items=sql('SELECT id,event_id AS eventId,kind,message,read_at AS readAt,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 75',u.id);
   return send(res,200,{items,unread:items.filter(n=>!n.readAt).length});
 }
 if(method==='POST'&&url.pathname==='/api/notifications/clear'){
   run('DELETE FROM notifications WHERE user_id=?',u.id);
   return send(res,200,{ok:true});
 }
 if(method==='POST'&&url.pathname==='/api/notifications/read'){
   const b=await body(req,5000);if(b.all===true)run('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL',now(),u.id);
   else if(typeof b.id==='string')run('UPDATE notifications SET read_at=? WHERE user_id=? AND id=?',now(),u.id,b.id);
   return send(res,200,{ok:true});
 }
 if(method==='GET'&&url.pathname==='/api/blocks'){
   return send(res,200,{users:sql('SELECT usr.id,usr.name FROM user_blocks b JOIN users usr ON usr.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC',u.id)});
 }
 if(parts[1]==='users'&&parts[2]&&parts[3]==='block'){
   const other=parts[2];if(other===u.id)fail(400,'You cannot block yourself.');const target=one('SELECT moderator FROM users WHERE id=?',other);if(!target)fail(404,'Member not found.');if(target.moderator)fail(403,'Administrator accounts cannot be blocked.');
   if(method==='POST'){
     run('INSERT OR IGNORE INTO user_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)',u.id,other,now());
     for(const e of sql("SELECT e.id FROM events e JOIN event_members m ON m.event_id=e.id WHERE e.host_id=? AND m.user_id=? AND m.state='joined' AND e.start_at>?",other,u.id,now())){
       run("UPDATE event_members SET state='left' WHERE event_id=? AND user_id=?",e.id,u.id);promote(e.id);
     }
     for(const e of sql("SELECT e.id,e.title FROM events e JOIN event_members m ON m.event_id=e.id WHERE e.host_id=? AND m.user_id=? AND m.state='joined' AND e.start_at>?",u.id,other,now())){
       run("UPDATE event_members SET state='removed' WHERE event_id=? AND user_id=?",e.id,other);
       run('DELETE FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,other);
       note(other,`You can no longer join ${e.title}.`,e.id,'removed');promote(e.id);
     }
     run('DELETE FROM event_waitlist WHERE user_id=? AND event_id IN (SELECT id FROM events WHERE host_id=?)',u.id,other);
     run('DELETE FROM event_waitlist WHERE user_id=? AND event_id IN (SELECT id FROM events WHERE host_id=?)',other,u.id);
     run('DELETE FROM event_requests WHERE user_id=? AND event_id IN (SELECT id FROM events WHERE host_id=?)',u.id,other);
     run('DELETE FROM event_requests WHERE user_id=? AND event_id IN (SELECT id FROM events WHERE host_id=?)',other,u.id);
     return send(res,200,{ok:true});
   }
   if(method==='DELETE'){run('DELETE FROM user_blocks WHERE blocker_id=? AND blocked_id=?',u.id,other);return send(res,200,{ok:true});}
 }
 if(method==='POST'&&url.pathname==='/api/reports'){
   const b=await body(req,4000),type=pure(b.type,12),target=pure(b.targetId,60),reason=pure(b.reason,350);
   if(!['user','event','message','comment'].includes(type)||reason.length<5)fail(400,'Choose content and provide a reason of at least five characters.');
   if(type==='user'){const reported=one('SELECT moderator FROM users WHERE id=?',target);if(!reported)fail(404,'User not found.');if(reported.moderator)fail(403,'Administrator accounts cannot be reported.');}
   if(type==='event'){const reported=one('SELECT host.moderator FROM events e JOIN users host ON host.id=e.host_id WHERE e.id=?',target);if(!reported)fail(404,'Event not found.');if(reported.moderator)fail(403,'Administrator content cannot be reported.');}
   if(type==='message'){const msg=one("SELECT usr.moderator FROM messages m JOIN users usr ON usr.id=m.user_id JOIN event_members em ON em.event_id=m.event_id AND em.user_id=? AND em.state='joined' WHERE m.id=?",u.id,target);if(!msg)fail(404,'Discussion message unavailable.');if(msg.moderator)fail(403,'Administrator messages cannot be reported.');}
   if(type==='comment'&&!one("SELECT 1 FROM moment_comments c JOIN moments m ON m.id=c.moment_id WHERE c.id=? AND m.hidden=0",target))fail(404,'Comment unavailable.');
   const result=run('INSERT OR IGNORE INTO reports(id,target_type,target_id,user_id,reason,created_at) VALUES(?,?,?,?,?,?)',sid(),type,target,u.id,reason,now());
   if(result.changes)notifyAdmins('New '+type+' report from '+u.name+'. Review in Admin Center.');
   return send(res,201,{ok:true});
 }
 if(method==='GET'&&parts[1]==='users'&&parts.length===3){const who=one('SELECT id,name,major,year,bio,email_verified,moderator,avatar_updated_at AS avatarUpdatedAt FROM users WHERE id=?',parts[2]);if(!who)fail(404,'User not found.');return send(res,200,{user:userPublic(who)});}
 if(method==='GET'&&url.pathname==='/api/events'){
   const {limit,offset}=page(url,20);
   const conditions=["e.status='active'",'e.end_at>=?','NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id=? AND ub.blocked_id=e.host_id)'];
   const args=[armenianDayStart(),u.id];addEventFilters(url,conditions,args);
   const rows=sql(`SELECT e.*,host.name AS host_name,host.email_verified AS host_verified,host.moderator AS host_moderator FROM events e JOIN users host ON host.id=e.host_id WHERE ${conditions.join(' AND ')} ORDER BY e.created_at DESC,e.id DESC LIMIT ? OFFSET ?`,...args,limit+1,offset);
   const results=pageOutput(rows,limit,offset);
   return send(res,200,{events:results.items.map(e=>eventListData(e,u)),nextOffset:results.nextOffset});
 }
 if(method==='GET'&&url.pathname==='/api/rateable'){
   if(isMod(u))return send(res,200,{sessions:[]});
   const recent=sql(`SELECT e.id,e.title,e.end_at AS endAt FROM events e JOIN event_members own ON own.event_id=e.id AND own.user_id=? AND own.state='joined' WHERE e.status='active' AND e.end_at<=? AND e.end_at>=? ORDER BY e.end_at DESC LIMIT 40`,u.id,now(),now()-7*86400000);
   const list=[];
   for(const e of recent){
     const participants=sql(`SELECT usr.id,usr.name,usr.major,usr.year,usr.moderator,usr.email_verified AS emailVerified,r.score AS yourScore FROM event_members em JOIN users usr ON usr.id=em.user_id LEFT JOIN ratings r ON r.event_id=em.event_id AND r.from_user=? AND r.to_user=usr.id WHERE em.event_id=? AND em.state='joined' AND usr.id<>? AND usr.moderator=0 ORDER BY usr.name`,u.id,e.id,u.id);
     if(participants.length)list.push({...e,participants});
   }
   return send(res,200,{sessions:list});
 }
 if(method==='GET'&&url.pathname==='/api/saved-events'){
   const rows=sql(`SELECT e.*,h.name AS host_name,h.email_verified AS host_verified,h.moderator AS host_moderator FROM saved_events se JOIN events e ON e.id=se.event_id JOIN users h ON h.id=e.host_id WHERE se.user_id=? AND e.status='active' AND e.end_at>? ORDER BY e.created_at DESC,e.id DESC LIMIT 100`,u.id,now());
   // Return both lists without changing existing saved-event clients. A user
   // can save and waitlist the same event; the UI places it in the waitlist group.
   const waiting=sql(`SELECT e.*,h.name AS host_name,h.email_verified AS host_verified,h.moderator AS host_moderator FROM event_waitlist w JOIN events e ON e.id=w.event_id JOIN users h ON h.id=e.host_id WHERE w.user_id=? AND e.status='active' AND e.end_at>? ORDER BY w.created_at DESC,e.id DESC LIMIT 100`,u.id,now());
   return send(res,200,{events:rows.filter(e=>!blocked(e.host_id,u.id)).map(e=>eventListData(e,u)),waitlistedEvents:waiting.filter(e=>!blocked(e.host_id,u.id)).map(e=>eventListData(e,u))});
 }
 if(method==='GET'&&url.pathname==='/api/my-events'){
   const rows=sql(`SELECT DISTINCT e.*,h.name AS host_name,h.email_verified AS host_verified,h.moderator AS host_moderator FROM events e JOIN users h ON e.host_id=h.id LEFT JOIN event_members m ON m.event_id=e.id WHERE (e.host_id=? OR (m.user_id=? AND m.state='joined')) AND e.end_at>? ORDER BY e.start_at DESC LIMIT 150`,u.id,u.id,now()-30*86400000);
   return send(res,200,{events:rows.map(e=>({...eventListData(e,u),photoPosted:!!one('SELECT 1 FROM photo_event_posts WHERE event_id=? AND user_id=?',e.id,u.id)}))});
 }
 if(method==='POST'&&url.pathname==='/api/events'){
   if(u.event_blocked)fail(403,'Your event posting privileges have been restricted. Contact the administrator.');
   const b=await body(req,16000);const title=pure(b.title,110),description=pure(b.description,1500),location=pure(b.location,120),quick=b.quick===true,cat=quick?'Social':b.category,capacity=Number(b.capacity),joinPolicy=b.joinPolicy||'open';
   if(!['Study','Social'].includes(cat))fail(400,'Choose Study or Social.');
   if(title.length<4||location.length<2)fail(400,'Add an event title and location.');
   ensureInPersonLocation(location);
   if(!Number.isInteger(capacity)||capacity<0||capacity===1||capacity>100)fail(400,'Choose unlimited places or a limit between 2 and 100.');
   if(!['open','closed'].includes(joinPolicy))fail(400,'Choose an open or approval-required event.');
   const {start,end,dailyUntil,scheduleDates}=eventScheduleFromInput(b,quick);
   if(b.repeat&&b.repeat!=='none')fail(400,'Recurring study sessions are no longer available.');
   const details=eventDetailsFromInput(b,cat,quick);
   const id=sid(),ts=now();
   run('INSERT INTO events(id,host_id,category,title,description,location,start_at,end_at,capacity,is_quick,join_policy,course,topic,difficulty,study_format,social_activity,created_at,daily_until) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,u.id,cat,title,description,location,start,end,capacity,quick?1:0,joinPolicy,details.course,details.topic,details.difficulty,details.studyFormat,details.socialActivity,ts,dailyUntil);
   replaceSessionDates(id,scheduleDates);
   run("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES (?,?,'joined',?)",id,u.id,ts);
   return send(res,201,{event:eventData(getEvent(id),u),created:1});
 }
 if(parts[1]==='events'&&parts[2]&&parts.length>=3){
   const e=getEvent(parts[2]);
   if(blocked(e.host_id,u.id))fail(403,'Event unavailable.');
   if(method==='GET'&&parts.length===3){
     if((e.status!=='active'||['ended','past'].includes(eventPhase(e)))&&u.id!==e.host_id&&!isMember(e.id,u.id))fail(403,'Event details unavailable after it has ended.');
     return send(res,200,{event:eventData(e,u)});
   }
   if(method==='PATCH'&&parts.length===3){
     if(e.host_id!==u.id)fail(403,'Only the organizer can edit this event.');
     if(e.status!=='active'||e.end_at<=now())fail(400,'This event can no longer be edited.');
     const b=await body(req,16000);const title=pure(b.title,110),description=pure(b.description,1500),location=pure(b.location,120),category=e.is_quick?'Social':b.category,capacity=Number(b.capacity),joinPolicy=b.joinPolicy||'open';
     const participants=Number(one("SELECT count(*) AS n FROM event_members WHERE event_id=? AND state='joined'",e.id).n);
     ensureInPersonLocation(location);
     if(!['Study','Social'].includes(category)||title.length<4||location.length<2||!Number.isInteger(capacity)||capacity<0||capacity===1||capacity>100||(capacity>0&&capacity<participants)||!['open','closed'].includes(joinPolicy))fail(400,'Check event details, access and participant limit.');
     if(e.start_at<=now())fail(400,'Events cannot be rescheduled after their first session begins.');
     const {start,end,dailyUntil,scheduleDates}=eventScheduleFromInput(b,!!e.is_quick);
     const details=eventDetailsFromInput(b,category,!!e.is_quick);
     run('UPDATE events SET title=?,category=?,description=?,location=?,capacity=?,join_policy=?,start_at=?,end_at=?,course=?,topic=?,difficulty=?,study_format=?,social_activity=?,daily_until=? WHERE id=?',title,category,description,location,capacity,joinPolicy,start,end,details.course,details.topic,details.difficulty,details.studyFormat,details.socialActivity,dailyUntil,e.id);
     replaceSessionDates(e.id,scheduleDates);
     if(joinPolicy==='closed') {
       for(const w of sql('SELECT user_id FROM event_waitlist WHERE event_id=? ORDER BY created_at',e.id)){run('INSERT OR IGNORE INTO event_requests(event_id,user_id,created_at) VALUES(?,?,?)',e.id,w.user_id,now());}
       run('DELETE FROM event_waitlist WHERE event_id=?',e.id);
     } else promote(e.id);
     notifyMembers(e.id,`Details changed for ${title}. Please check the event.`,'update',u.id);
     return send(res,200,{event:eventData(getEvent(e.id),u)});
   }
   if(method==='POST'&&parts[3]==='cancel'){if(e.host_id!==u.id)fail(403,'Only the organizer can cancel this event.');notifyMembers(e.id,`Cancelled: ${e.title}.`,'cancelled',u.id);run(`UPDATE events SET status='cancelled' WHERE id=?`,e.id);run('DELETE FROM event_waitlist WHERE event_id=?',e.id);run('DELETE FROM event_requests WHERE event_id=?',e.id);return send(res,200,{ok:true});}
   if(method==='POST'&&parts[3]==='join'){
     if(e.status!=='active'||eventPhase(e)!=='upcoming'||!nextEventStart(e))fail(400,'This event is not open for joining while in progress or ended.');
     const row=one('SELECT state FROM event_members WHERE event_id=? AND user_id=?',e.id,u.id);
     if(row?.state==='removed')fail(403,'The organizer has removed you from this activity.');
     if(row?.state==='joined')return send(res,200,{event:eventData(e,u)});
     if(e.join_policy==='closed'){
       run('DELETE FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,u.id);
       const result=run('INSERT OR IGNORE INTO event_requests(event_id,user_id,created_at) VALUES (?,?,?)',e.id,u.id,now());
       if(result.changes)note(e.host_id,`${u.name} requested to join ${e.title}.`,e.id,'request');
       return send(res,200,{requested:true,event:eventData(e,u)});
     }
     db.exec('BEGIN IMMEDIATE');try{
       const current=Number(one("SELECT count(*) AS n FROM event_members WHERE event_id=? AND state='joined'",e.id).n);
       if(e.capacity>0 && current>=e.capacity){run('INSERT OR IGNORE INTO event_waitlist(event_id,user_id,created_at) VALUES(?,?,?)',e.id,u.id,now());db.exec('COMMIT');return send(res,200,{event:eventData(e,u),waitlisted:true});}
       run('DELETE FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,u.id);
       run('DELETE FROM event_requests WHERE event_id=? AND user_id=?',e.id,u.id);
       run("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES(?,?,'joined',?) ON CONFLICT(event_id,user_id) DO UPDATE SET state='joined',joined_at=excluded.joined_at",e.id,u.id,now());db.exec('COMMIT');
     }catch(err){db.exec('ROLLBACK');throw err;}
     note(e.host_id,`${u.name} joined ${e.title}.`,e.id,'join');return send(res,200,{event:eventData(e,u)});
   }
   if(method==='POST'&&parts[3]==='request'&&parts[4]&&['approve','decline'].includes(parts[5])){
     if(e.host_id!==u.id)fail(403,'Only the host can decide requests.');
     if(e.status!=='active'||eventPhase(e)!=='upcoming'||!nextEventStart(e))fail(400,'Requests are closed for this event.');
     const applicant=parts[4],decision=parts[5];
     db.exec('BEGIN IMMEDIATE');try{
       const pending=one('SELECT 1 FROM event_requests WHERE event_id=? AND user_id=?',e.id,applicant);
       if(!pending)fail(404,'Request not found.');
       if(decision==='approve'){
         const current=Number(one("SELECT count(*) AS n FROM event_members WHERE event_id=? AND state='joined'",e.id).n);
         if(e.capacity>0&&current>=e.capacity)fail(409,'The participant limit is reached. Make a spot available or increase the limit first.');
         const prev=one('SELECT state FROM event_members WHERE event_id=? AND user_id=?',e.id,applicant);
         if(prev?.state==='removed'||blocked(e.host_id,applicant))fail(403,'This student cannot join.');
         run("INSERT INTO event_members(event_id,user_id,state,joined_at) VALUES (?,?,'joined',?) ON CONFLICT(event_id,user_id) DO UPDATE SET state='joined',joined_at=excluded.joined_at",e.id,applicant,now());
         note(applicant,`Your request to join ${e.title} was accepted.`,e.id,'accepted');
         note(e.host_id,`${one('SELECT name FROM users WHERE id=?',applicant)?.name||'A student'} joined ${e.title}.`,e.id,'join');
       }
       run('DELETE FROM event_requests WHERE event_id=? AND user_id=?',e.id,applicant);
       db.exec('COMMIT');
     }catch(err){db.exec('ROLLBACK');throw err;}
     return send(res,200,{event:eventData(e,u),approved:decision==='approve'});
   }
   if(method==='POST'&&parts[3]==='leave'){
     if(e.host_id===u.id)fail(400,'Organizers cannot leave their own event. You may cancel it instead.');
     db.exec('BEGIN IMMEDIATE');try{
       run('DELETE FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,u.id);
       run('DELETE FROM event_requests WHERE event_id=? AND user_id=?',e.id,u.id);
       const left=run("UPDATE event_members SET state='left' WHERE event_id=? AND user_id=? AND state='joined'",e.id,u.id).changes;
       if(left)note(e.host_id,`${u.name} left ${e.title}.`,e.id,'leave');
       promote(e.id);db.exec('COMMIT');
     }catch(err){db.exec('ROLLBACK');throw err;}
     return send(res,200,{event:eventData(e,u)});
   }
   if(method==='POST'&&parts[3]==='remove'&&parts[4]){
     if(e.host_id!==u.id)fail(403,'Only the organizer can remove someone.');if(e.end_at<=now())fail(400,'Past events cannot be changed.');if(parts[4]===e.host_id)fail(400,'Cannot remove the organizer.');
     const b=await body(req,5000),reason=pure(b.reason,220);if(reason.length<5)fail(400,'Please provide a reason for removal (at least 5 characters).');
     db.exec('BEGIN IMMEDIATE');try{
       const result=run("UPDATE event_members SET state='removed' WHERE event_id=? AND user_id=? AND state='joined'",e.id,parts[4]);if(!result.changes)fail(404,'Participant not found.');
       run('DELETE FROM event_waitlist WHERE event_id=? AND user_id=?',e.id,parts[4]);
       run('DELETE FROM event_requests WHERE event_id=? AND user_id=?',e.id,parts[4]);
       note(parts[4],`You were removed from ${e.title}. Reason: ${reason}`,e.id,'removed');
       promote(e.id);db.exec('COMMIT');
     }catch(err){db.exec('ROLLBACK');throw err;}
     return send(res,200,{event:eventData(e,u)});
   }
   if(method==='POST'&&parts[3]==='save'){
     const b=await body(req,400);
     const prev=!!one('SELECT 1 FROM saved_events WHERE event_id=? AND user_id=?',e.id,u.id);
     // New clients send the desired state. Retried writes must never undo a save.
     // Older clients that send {} retain their original toggle behavior.
     const desired=typeof b.saved==='boolean'?b.saved:!prev;
     if(desired)run('INSERT OR IGNORE INTO saved_events(event_id,user_id) VALUES(?,?)',e.id,u.id);
     else run('DELETE FROM saved_events WHERE event_id=? AND user_id=?',e.id,u.id);
     return send(res,200,{saved:desired});
   }
   if(parts[3]==='messages'){
     if(!isMember(e.id,u.id))fail(403,'Only event participants can read or post messages.');
     if(method==='GET'){
       const {limit,offset}=page(url,200);
       const rows=sql(`SELECT m.id,m.user_id AS userId,u.name,u.moderator,u.email_verified AS emailVerified,m.body,m.created_at AS createdAt FROM messages m JOIN users u ON u.id=m.user_id WHERE m.event_id=? ORDER BY m.created_at DESC,m.rowid DESC LIMIT ? OFFSET ?`,e.id,limit+1,offset);
       const result=pageOutput(rows,limit,offset);
       return send(res,200,{messages:result.items,nextOffset:result.nextOffset,total:one('SELECT count(*) AS n FROM messages WHERE event_id=?',e.id).n});
     }
     if(method==='POST'&&parts[4]==='read'){
       run("UPDATE notifications SET read_at=? WHERE user_id=? AND event_id=? AND kind='message' AND read_at IS NULL",now(),u.id,e.id);
       return send(res,200,{ok:true});
     }
     if(method==='POST'){if(u.contentBlocked)fail(403,'Your ability to post messages and photos has been restricted.');if(e.status!=='active'||['ended','past'].includes(eventPhase(e)))fail(400,'Event discussion is closed.');const b=await body(req,12000),txt=pure(b.body,600);if(!txt)fail(400,'Enter a message.');contentQuota(u.id,'message',30,60000);run('INSERT INTO messages(id,event_id,user_id,body,created_at) VALUES(?,?,?,?,?)',sid(),e.id,u.id,txt,now());
       for(const m of sql("SELECT user_id AS id FROM event_members WHERE event_id=? AND state='joined'",e.id)){if(m.id!==u.id && !one("SELECT 1 FROM notifications WHERE user_id=? AND event_id=? AND kind='message' AND read_at IS NULL",m.id,e.id))note(m.id,`You have messages in ${e.title} chat.`,e.id,'message');}
       return send(res,201,{ok:true});}
   }
   if(method==='POST'&&parts[3]==='rate'){
     const b=await body(req,10000),target=pure(b.userId,60),score=Number(b.score);
     if(e.status!=='active'||e.end_at>now())fail(400,'Ratings open only after the session ends.');
     if(isMod(u)||one('SELECT moderator FROM users WHERE id=?',target)?.moderator)fail(403,'Administrators do not participate in student ratings.');
     if(!isMember(e.id,u.id)||!isMember(e.id,target)||target===u.id)fail(403,'You can only rate other participants from sessions you attended.');
     if(now()>e.end_at+7*86400000)fail(400,'Rating window has closed. You can only rate up to seven days after the session.');
     if(!Number.isInteger(score)||score<1||score>10)fail(400,'Rating must be 1 to 10.');
     const wasRated=!!one('SELECT 1 FROM ratings WHERE event_id=? AND from_user=? AND to_user=?',e.id,u.id,target);
     run('INSERT INTO ratings(event_id,from_user,to_user,score,created_at) VALUES(?,?,?,?,?) ON CONFLICT(event_id,from_user,to_user) DO UPDATE SET score=excluded.score, created_at=excluded.created_at',e.id,u.id,target,score,now());
     if(!wasRated)note(target,`You received a new anonymous rating after ${e.title}.`,e.id,'rating');
     return send(res,200,{ok:true});
   }
 }
 if(method==='GET'&&url.pathname==='/api/moments'){
   const {limit,offset}=page(url,60);
   const rows=sql(`SELECT m.id,m.caption,m.hidden,m.created_at AS createdAt,m.user_id AS userId,m.event_id AS eventId,u.name,u.moderator,u.email_verified AS emailVerified,CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END AS eventTitle,(SELECT count(*) FROM moment_likes l WHERE l.moment_id=m.id) AS likes FROM moments m JOIN users u ON u.id=m.user_id LEFT JOIN events e ON e.id=m.event_id WHERE (m.hidden=0 OR m.user_id=?) ORDER BY m.created_at DESC,m.id DESC LIMIT ? OFFSET ?`,u.id,limit+1,offset);
   const results=pageOutput(rows,limit,offset);
   const moments=results.items.map(m=>({...m,liked:!!one('SELECT 1 FROM moment_likes WHERE moment_id=? AND user_id=?',m.id,u.id),image:`/api/moments/${m.id}/image`,day:dailyKey(m.createdAt)}));
   return send(res,200,{moments,nextOffset:results.nextOffset,winner:winningMoment(false,u.id),streak:photoStreak(u.id),streakFrozen:weekendFrozen(),timezone:'Asia/Yerevan',currentDay:dailyKey(now())});
 }
 if(method==='POST'&&url.pathname==='/api/moments'){if(u.contentBlocked)fail(403,'Your ability to post messages and photos has been restricted.');return withUploadSlot(async()=>{
   const b=await body(req),eventId=pure(b.eventId,100),e=eventId?getEvent(eventId):null,caption=pure(b.caption,250);
   if(e&&(e.end_at>now()||e.status!=='active'||!isMember(e.id,u.id)))fail(403,'Only participants can associate a photo with a completed session they joined.');
   if(e&&!isMod(u)&&one('SELECT 1 FROM photo_event_posts WHERE event_id=? AND user_id=?',e.id,u.id))fail(409,'You have already posted a photo for this event.');
   photoQuota(u.id,0,isMod(u));
   if(typeof b.image!=='string'||!b.image.startsWith('data:image/jpeg;base64,'))fail(400,'Upload a JPEG photo.');
   const raw=b.image.slice('data:image/jpeg;base64,'.length);if(raw.length>5500000||!/^[A-Za-z0-9+/=]+$/.test(raw))fail(413,'Photo is too large or invalid.');
   const photo=Buffer.from(raw,'base64');if(photo.length>4*1024*1024||photo.length<100)fail(400,'Invalid JPEG photo.');
   try{jpegDimensions(photo);}catch{fail(400,'Invalid JPEG photo or dimensions.');}
   // No native image-processing packages required. Browsers re-encode source
   // photos as JPEG before uploading; the server checks scan/segment structure,
   // pixel dimensions, size, and strips EXIF/GPS/XMP/other metadata blocks.
   // This is lighter-weight than full pixel decoding, not equivalent to it.
   let safePhoto;
   try{safePhoto=sanitizeJpeg(photo);}catch{fail(400,'Photo has an invalid JPEG structure.');}
   if(safePhoto.length>4*1024*1024)fail(413,'Photo is too large after processing.');
   photoQuota(u.id,safePhoto.length,isMod(u));
   const id=sid(),file=id+'.jpg',visible=b.publicConsent===true?1:0;await fsAsync.writeFile(path.join(UPLOADS,file),safePhoto,{flag:'wx'});
   try{
     db.exec('BEGIN IMMEDIATE');
     try{
       photoQuota(u.id,safePhoto.length,isMod(u)); // Reserve quota together with the insert, even during concurrent writes.
       const uploadedAt=now();
       if(e&&!isMod(u)&&one('SELECT 1 FROM photo_event_posts WHERE event_id=? AND user_id=?',e.id,u.id))fail(409,'You have already posted a photo for this event.');
       if(e&&!isMod(u))run('INSERT INTO photo_event_posts(event_id,user_id,created_at) VALUES(?,?,?)',e.id,u.id,uploadedAt);
       run('INSERT INTO photo_daily_posts(user_id,day,posts) VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET posts=posts+1',u.id,dailyKey(uploadedAt));
       run('INSERT INTO moments(id,event_id,user_id,caption,image_file,public_visible,created_at,file_bytes) VALUES(?,?,?,?,?,?,?,?)',id,e?.id||null,u.id,caption,file,visible,uploadedAt,safePhoto.length);
       run('INSERT OR IGNORE INTO photo_streak_days(user_id,day,created_at) VALUES(?,?,?)',u.id,dailyKey(uploadedAt),uploadedAt);
       db.exec('COMMIT');
     }catch(error){db.exec('ROLLBACK');throw error;}
   }catch(err){await fsAsync.rm(path.join(UPLOADS,file),{force:true});throw err;}
   if(e)notifyMembers(e.id,`${u.name} shared a Campus Moment photo from ${e.title}.`, 'new-photo',u.id);
   return send(res,201,{ok:true});
 });}
 if(parts[1]==='moments'&&parts[2]){
   const m=one('SELECT * FROM moments WHERE id=?',parts[2]);if(!m)fail(404,'Moment not found.');
   if(method==='GET'&&parts[3]==='image'){
     if(m.hidden && m.user_id!==u.id&&!isMod(u))fail(404,'Photo unavailable.');
     const f=path.join(UPLOADS,m.image_file);if(!fs.existsSync(f))fail(404,'Photo missing.');
     const st=fs.statSync(f);
     const etag=`W/"mem-m-${m.id}-${st.size}"`;
     const cache='private, max-age=86400';
     if(req.headers['if-none-match']===etag){res.writeHead(304,{'Cache-Control':cache,'ETag':etag});res.end();return;}
     res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':String(st.size),'Cache-Control':cache,'ETag':etag,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});fs.createReadStream(f).pipe(res);return;
   }
   if(m.hidden&&!isMod(u)&&m.user_id!==u.id)fail(404,'Moment unavailable.');
   if(method==='POST'&&parts[3]==='like'){
     if(m.hidden)fail(403,'Photo is under review.');
     const b=await body(req,400);
     const prev=!!one('SELECT 1 FROM moment_likes WHERE moment_id=? AND user_id=?',m.id,u.id);
     const desired=typeof b.liked==='boolean'?b.liked:!prev;
     const isVotingDay=dailyKey(m.created_at)===dailyKey(now());
     db.exec('BEGIN IMMEDIATE');
     try{
       if(!desired){
         run('DELETE FROM moment_likes WHERE moment_id=? AND user_id=?',m.id,u.id);
         if(isVotingDay)run('DELETE FROM moment_day_votes WHERE moment_id=? AND user_id=?',m.id,u.id);
       }else if(!prev){
         const likedAt=now();
         run('INSERT OR IGNORE INTO moment_likes(moment_id,user_id,created_at) VALUES(?,?,?)',m.id,u.id,likedAt);
         if(isVotingDay)run('INSERT OR IGNORE INTO moment_day_votes(moment_id,user_id,voted_at) VALUES(?,?,?)',m.id,u.id,likedAt);
       }
       db.exec('COMMIT');
     }catch(error){db.exec('ROLLBACK');throw error;}
     if(desired&&!prev&&m.user_id!==u.id)note(m.user_id,`${u.name} liked your Campus Moment photo.`,null,'photo-like',`photo-like:${m.id}:${u.id}`);
     return send(res,200,{liked:desired});
   }
   if(parts[3]==='comments')fail(404,'Photo comments are no longer available.');
   if(method==='POST'&&parts[3]==='report'){
     if(m.user_id===u.id)fail(400,'You can delete your own photo instead.');if(one('SELECT moderator FROM users WHERE id=?',m.user_id)?.moderator)fail(403,'Administrator content cannot be reported.');const b=await body(req,5000),reason=pure(b.reason,350);if(reason.length<5)fail(400,'Please explain the issue.');
     const result=run('INSERT OR IGNORE INTO reports(id,target_type,target_id,user_id,reason,created_at) VALUES(?,?,?,?,?,?)',sid(),'moment',m.id,u.id,reason,now());run('UPDATE moments SET hidden=1 WHERE id=?',m.id);if(result.changes)notifyAdmins('New photo report from '+u.name+'. Review in Admin Center.');return send(res,200,{ok:true});
   }
   if(method==='DELETE'&&parts.length===3){
     if(m.user_id!==u.id)fail(403,'Only the owner can delete a photo here; use Admin Center to moderate photos.');
     db.exec('BEGIN IMMEDIATE');try{
       run("DELETE FROM reports WHERE target_type='comment' AND target_id IN (SELECT id FROM moment_comments WHERE moment_id=?)",m.id);
       run("DELETE FROM reports WHERE target_type='moment' AND target_id=?",m.id);
       run('DELETE FROM moments WHERE id=?',m.id);
       db.exec('COMMIT');
     }catch(err){db.exec('ROLLBACK');throw err;}
     try{fs.rmSync(path.join(UPLOADS,m.image_file),{force:true});}catch(err){console.error('Photo disk cleanup:',err);}
     return send(res,200,{ok:true});
   }
 }

 
function adminStudentActivityRows(userId,section,limit=25,offset=0){
 switch(section){
  case 'hosted':return sql(`SELECT id,title,category,status,start_at AS startAt,end_at AS endAt FROM events WHERE host_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'joined':return sql(`SELECT e.id,e.title,e.category,e.status,e.start_at AS startAt,e.end_at AS endAt,em.state,em.joined_at AS joinedAt
          FROM event_members em JOIN events e ON e.id=em.event_id WHERE em.user_id=? ORDER BY em.joined_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'photos':return sql(`SELECT m.id,m.caption,m.created_at AS createdAt,CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END AS eventTitle,m.hidden
          FROM moments m LEFT JOIN events e ON e.id=m.event_id WHERE m.user_id=? ORDER BY m.created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'messages':return sql(`SELECT m.id,m.body,m.created_at AS createdAt,e.title AS eventTitle
          FROM messages m JOIN events e ON e.id=m.event_id WHERE m.user_id=? ORDER BY m.created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'ratings':return sql(`SELECT r.score,r.created_at AS createdAt,e.title AS eventTitle FROM ratings r JOIN events e ON e.id=r.event_id
          WHERE r.to_user=? ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'ratingsGiven':return sql(`SELECT r.score,r.created_at AS createdAt,e.title AS eventTitle,u.name AS recipient
          FROM ratings r JOIN events e ON e.id=r.event_id JOIN users u ON u.id=r.to_user
          WHERE r.from_user=? ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'likes':return sql(`SELECT l.created_at AS createdAt,m.caption,u.name AS photoAuthor
          FROM moment_likes l JOIN moments m ON m.id=l.moment_id JOIN users u ON u.id=m.user_id
          WHERE l.user_id=? ORDER BY l.created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'saved':return sql(`SELECT e.title,e.status,e.start_at AS startAt FROM saved_events se JOIN events e ON e.id=se.event_id
          WHERE se.user_id=? ORDER BY e.start_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  case 'reports':return sql(`SELECT target_type AS targetType,reason,created_at AS createdAt FROM reports
          WHERE user_id=? ORDER BY created_at DESC LIMIT ? OFFSET ?`,userId,limit+1,offset);
  default:fail(400,'Unknown activity section.');
 }
}

 // Owner-only administration. All mutations require signed-in moderator, are logged,
 // and reject actions against an administrator account.
 if(parts[1]==='admin'){
   adminOnly(u);
   if(parts[2]==='team'||parts[2]==='bans')ownerOnly(u);
   else if(['moments','messages','comments','events','users','ratings','audit'].includes(parts[2])){
     const scope=['moments','comments'].includes(parts[2])?'photos':parts[2];if(scope==='users'&&method==='GET'&&parts.length===3&&(adminScopes(u).includes('users')||adminScopes(u).includes('ratings'))){}else if(scope==='users'&&parts[4]==='reset-ratings')adminOnly(u,'ratings');else adminOnly(u,scope);
   }

   // Content moderation: view and remove public photos, event-group discussion
   // messages, and comments. Never expose private email-verification codes.
   if(method==='GET'&&parts[2]==='moments'&&parts.length===3){
     const q=pure(url.searchParams.get('q')||'',100).toLowerCase(),{limit,offset}=page(url,60);
     const rows=sql(`SELECT m.id,m.caption,m.hidden,m.public_visible AS publicVisible,m.created_at AS createdAt,
       m.user_id AS userId,us.name AS author,us.email AS authorEmail,CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END AS eventTitle
       FROM moments m JOIN users us ON us.id=m.user_id LEFT JOIN events e ON e.id=m.event_id
       WHERE instr(lower(m.caption || ' ' || us.name || ' ' || us.email || ' ' || CASE WHEN m.event_id IS NULL THEN '' ELSE e.title END),?)>0
       ORDER BY m.created_at DESC,m.id DESC LIMIT ? OFFSET ?`,q,limit+1,offset);
     const result=pageOutput(rows,limit,offset);
     return send(res,200,{moments:result.items.map(m=>({...m,image:'/api/admin/moments/'+m.id+'/image'})),nextOffset:result.nextOffset});
   }
   if(method==='GET'&&parts[2]==='moments'&&parts.length===5&&parts[4]==='image'){
     const photo=one('SELECT image_file FROM moments WHERE id=?',parts[3]);if(!photo)fail(404,'Photo not found.');
     const filename=path.join(UPLOADS,photo.image_file);if(!fs.existsSync(filename))fail(404,'Photo file missing.');
     res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});
     fs.createReadStream(filename).pipe(res);return;
   }
   if(method==='DELETE'&&parts[2]==='moments'&&parts.length===4){
     const m=one('SELECT id,user_id,image_file FROM moments WHERE id=?',parts[3]);if(!m)fail(404,'Photo not found.');
     const reason=await optionalModerationReason(req);
     run("DELETE FROM reports WHERE target_type='comment' AND target_id IN (SELECT id FROM moment_comments WHERE moment_id=?)",m.id);
     run('DELETE FROM moments WHERE id=?',m.id);
     run("DELETE FROM reports WHERE target_type='moment' AND target_id=?",m.id);
     adminLog(u,'remove-photo','moment',m.id,reason);
     note(m.user_id,moderationMessage('Campus Moment photo',reason),null,'admin');
     try{fs.rmSync(path.join(UPLOADS,m.image_file),{force:true});}catch(err){console.error('Photo disk cleanup:',err);}
     return send(res,200,{ok:true});
   }
   if(method==='GET'&&parts[2]==='messages'&&parts.length===3){
     const q=pure(url.searchParams.get('q')||'',100).toLowerCase(),{limit,offset}=page(url,60);
     const rows=sql(`SELECT m.id,m.body,m.created_at AS createdAt,us.name AS author,us.email AS authorEmail,e.title AS eventTitle
       FROM messages m JOIN users us ON m.user_id=us.id JOIN events e ON m.event_id=e.id
       WHERE instr(lower(m.body || ' ' || us.name || ' ' || e.title),?)>0 ORDER BY m.created_at DESC,m.id DESC LIMIT ? OFFSET ?`,q,limit+1,offset);
     const result=pageOutput(rows,limit,offset);return send(res,200,{messages:result.items,nextOffset:result.nextOffset});
   }
   if(method==='DELETE'&&parts[2]==='messages'&&parts.length===4){
     const msg=one('SELECT id,user_id FROM messages WHERE id=?',parts[3]);if(!msg)fail(404,'Message not found.');
     const reason=await optionalModerationReason(req);
     run('DELETE FROM messages WHERE id=?',msg.id);run("DELETE FROM reports WHERE target_type='message' AND target_id=?",msg.id);adminLog(u,'remove-message','message',msg.id,reason);
     note(msg.user_id,moderationMessage('event discussion message',reason),null,'admin');
     return send(res,200,{ok:true});
   }
   if(method==='GET'&&parts[2]==='comments'&&parts.length===3){
     const q=pure(url.searchParams.get('q')||'',100).toLowerCase(),{limit,offset}=page(url,60);
     const rows=sql(`SELECT c.id,c.body,c.created_at AS createdAt,us.name AS author,us.email AS authorEmail,m.caption AS photoCaption
       FROM moment_comments c JOIN users us ON c.user_id=us.id JOIN moments m ON c.moment_id=m.id
       WHERE instr(lower(c.body || ' ' || us.name || ' ' || m.caption),?)>0 ORDER BY c.created_at DESC,c.id DESC LIMIT ? OFFSET ?`,q,limit+1,offset);
     const result=pageOutput(rows,limit,offset);return send(res,200,{comments:result.items,nextOffset:result.nextOffset});
   }
   if(method==='DELETE'&&parts[2]==='comments'&&parts.length===4){
     const comment=one('SELECT id,user_id FROM moment_comments WHERE id=?',parts[3]);if(!comment)fail(404,'Comment not found.');
     const reason=await optionalModerationReason(req);
     run('DELETE FROM moment_comments WHERE id=?',comment.id);run("DELETE FROM reports WHERE target_type='comment' AND target_id=?",comment.id);adminLog(u,'remove-comment','comment',comment.id,reason);
     note(comment.user_id,moderationMessage('photo comment',reason),null,'admin');
     return send(res,200,{ok:true});
   }
   if(method==='GET'&&parts[2]==='events'&&parts.length===3){
     const q=pure(url.searchParams.get('q')||'',100).toLowerCase(),{limit,offset}=page(url,80);
     const where=q?"WHERE instr(lower(e.title || ' ' || us.name || ' ' || us.email),?)>0":'';
     const args=q?[q]:[];
     const rows=sql(`SELECT e.id,e.title,e.status,e.category,e.start_at AS startAt,us.name AS hostName,us.email AS hostEmail
       FROM events e JOIN users us ON us.id=e.host_id ${where?where+' AND':'WHERE'} e.status='active' AND e.end_at>? ORDER BY e.created_at DESC,e.id DESC LIMIT ? OFFSET ?`,...args,now(),limit+1,offset);
     const result=pageOutput(rows,limit,offset);
     return send(res,200,{events:result.items,nextOffset:result.nextOffset});
   }
   if(method==='GET'&&parts[2]==='users'&&parts.length===3){
     const q=pure(url.searchParams.get('q')||'',100).toLowerCase(),{limit,offset}=page(url,80);
     const where=q?"WHERE instr(lower(us.name || ' ' || us.email || ' ' || coalesce(us.major,'')),?)>0":'';
     const args=q?[q]:[];
     const rows=sql(`SELECT us.id,us.name,us.email,us.major,us.year,us.moderator,us.admin_owner AS adminOwner,us.admin_scopes AS adminScopes,us.pending_admin_scopes AS pendingAdminScopes,us.pending_admin_scopes!='[]' AS adminPending,us.admin_totp_secret IS NOT NULL AS hasAdmin2fa,us.email_verified AS emailVerified,us.content_blocked AS contentBlocked,us.event_blocked AS eventBlocked,
        (SELECT count(*) FROM ratings r WHERE r.to_user=us.id) AS ratingCount,
        (SELECT round(avg(score),1) FROM ratings r WHERE r.to_user=us.id) AS ratingAvg
        FROM users us ${where} ORDER BY us.created_at DESC,us.id DESC LIMIT ? OFFSET ?`,...args,limit+1,offset);
     const result=pageOutput(rows,limit,offset);
     return send(res,200,{users:result.items,nextOffset:result.nextOffset});
   }
   if(method==='GET'&&parts[2]==='users'&&parts[3]&&parts[4]==='activity'&&parts.length===5){
     adminOnly(u,'users');
     if(!one('SELECT 1 FROM users WHERE id=?',parts[3]))fail(404,'Student not found.');
     const section=url.searchParams.get('section')||'',{limit,offset}=page(url,25);
     const result=pageOutput(adminStudentActivityRows(parts[3],section,limit,offset),limit,offset);
     return send(res,200,{items:result.items,nextOffset:result.nextOffset});
   }
   if(method==='GET'&&parts[2]==='users'&&parts[3]&&parts.length===4){
     adminOnly(u,'users');
     const member=one(`SELECT id,name,email,major,year,bio,created_at AS createdAt,
       email_verified AS emailVerified,moderator,admin_owner AS adminOwner,
       admin_scopes AS adminScopes,event_blocked AS eventBlocked,content_blocked AS contentBlocked,
       avatar_updated_at AS avatarUpdatedAt FROM users WHERE id=?`,parts[3]);
     if(!member)fail(404,'Student not found.');
     const activity={
       hosted:adminStudentActivityRows(member.id,'hosted',25,0).slice(0,25),
       joined:adminStudentActivityRows(member.id,'joined',25,0).slice(0,25),
       photos:adminStudentActivityRows(member.id,'photos',25,0).slice(0,25),
       messages:adminStudentActivityRows(member.id,'messages',25,0).slice(0,25),
       ratings:adminStudentActivityRows(member.id,'ratings',25,0).slice(0,25),
       ratingsGiven:adminStudentActivityRows(member.id,'ratingsGiven',25,0).slice(0,25),
       likes:adminStudentActivityRows(member.id,'likes',25,0).slice(0,25),
       saved:adminStudentActivityRows(member.id,'saved',25,0).slice(0,25),
       reports:adminStudentActivityRows(member.id,'reports',25,0).slice(0,25),
       counts:{hosted:one('SELECT COUNT(*) AS n FROM events WHERE host_id=?',member.id).n,
          joined:one('SELECT COUNT(*) AS n FROM event_members WHERE user_id=?',member.id).n,
          photos:one('SELECT COUNT(*) AS n FROM moments WHERE user_id=?',member.id).n,
          messages:one('SELECT COUNT(*) AS n FROM messages WHERE user_id=?',member.id).n,
          ratings:one('SELECT COUNT(*) AS n FROM ratings WHERE to_user=?',member.id).n,
          ratingsGiven:one('SELECT COUNT(*) AS n FROM ratings WHERE from_user=?',member.id).n,
          likes:one('SELECT COUNT(*) AS n FROM moment_likes WHERE user_id=?',member.id).n,
          saved:one('SELECT COUNT(*) AS n FROM saved_events WHERE user_id=?',member.id).n,
          reports:one('SELECT COUNT(*) AS n FROM reports WHERE user_id=?',member.id).n}
     };
     return send(res,200,{member:{...member,adminScopes:JSON.parse(member.adminScopes||'[]')},activity});
   }
   if(method==='GET'&&parts[2]==='team'&&parts.length===3){
     ownerOnly(u);
     const {limit,offset}=page(url,25);
     const team=sql(`SELECT id,name,email,email_verified AS emailVerified,admin_scopes AS adminScopes,
       admin_totp_secret IS NOT NULL AS hasAdmin2fa FROM users
       WHERE moderator=1 AND admin_owner=0 ORDER BY name COLLATE NOCASE,id LIMIT ? OFFSET ?`,limit+1,offset);
     const result=pageOutput(team,limit,offset);
     return send(res,200,{team:result.items.map(m=>({...m,adminScopes:JSON.parse(m.adminScopes||'[]')})),nextOffset:result.nextOffset});
   }
   if(method==='GET'&&parts[2]==='ratings'&&parts.length===3){
     const target=pure(url.searchParams.get('userId')||'',80);
     if(!one('SELECT 1 FROM users WHERE id=?',target))fail(404,'Student not found.');
     const {limit,offset}=page(url,30);
     const ratings=sql(`SELECT r.rowid AS id,r.score,r.created_at AS createdAt,fr.name AS fromName,
        fr.email AS fromEmail,e.title AS eventTitle FROM ratings r
        JOIN users fr ON fr.id=r.from_user JOIN events e ON e.id=r.event_id
        WHERE r.to_user=? ORDER BY r.created_at DESC,r.rowid DESC LIMIT ? OFFSET ?`,target,limit+1,offset);
     const result=pageOutput(ratings,limit,offset);
     return send(res,200,{ratings:result.items,nextOffset:result.nextOffset});
   }
   if(method==='GET'&&parts[2]==='audit'&&parts.length===3){
     pruneAdminActions();
     const {limit,offset}=page(url,25);
     const actions=sql('SELECT admin_email AS adminEmail,action,target_type AS targetType,target_id AS targetId,detail,created_at AS createdAt FROM admin_actions ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',limit+1,offset);
     const result=pageOutput(actions,limit,offset);
     return send(res,200,{actions:result.items,nextOffset:result.nextOffset});
   }
   // Lightweight launch-day snapshot. Owner-only; never publishes student emails.
   if(method==='GET'&&parts[2]==='overview'&&parts.length===3){
     ownerOnly(u);
     return send(res,200,{stats:{
       students:Number(one('SELECT COUNT(*) AS n FROM users').n),
       verified:Number(one('SELECT COUNT(*) AS n FROM users WHERE email_verified=1').n),
       events:Number(one("SELECT COUNT(*) AS n FROM events WHERE status='active' AND end_at>?",now()).n),
       reports:Number(one(`SELECT COUNT(*) AS n FROM reports r WHERE r.resolved_at IS NULL AND (
         (r.target_type='moment' AND EXISTS (SELECT 1 FROM moments m WHERE m.id=r.target_id)) OR
         (r.target_type='event' AND EXISTS (SELECT 1 FROM events e WHERE e.id=r.target_id AND e.status='active' AND e.end_at>?)) OR
         (r.target_type='message' AND EXISTS (SELECT 1 FROM messages m JOIN events e ON e.id=m.event_id WHERE m.id=r.target_id AND e.status='active' AND e.end_at>?)) OR
         (r.target_type='user' AND EXISTS (SELECT 1 FROM users us WHERE us.id=r.target_id)) OR
         (r.target_type='comment' AND EXISTS (SELECT 1 FROM moment_comments c WHERE c.id=r.target_id))
       )`,now(),now()).n),
       photos:Number(one('SELECT COUNT(*) AS n FROM moments').n),
       giveawayEntries:Number(one('SELECT COUNT(*) AS n FROM giveaway_entries').n)
     }});
   }
   // Only the owner can see and lift email bans. No public ban-enumeration endpoint.
   if(method==='GET'&&parts[2]==='bans'&&parts.length===3){
     ownerOnly(u);const {limit,offset}=page(url,25);
     const q=pure(url.searchParams.get('q')||'',150).toLowerCase();
     const records=sql(`SELECT email_hash AS emailHash,email,banned_at AS bannedAt FROM banned_emails
       WHERE instr(lower(coalesce(email,'')),?)>0 ORDER BY banned_at DESC,email_hash DESC LIMIT ? OFFSET ?`,q,limit+1,offset);
     const result=pageOutput(records,limit,offset);
     return send(res,200,{bans:result.items,nextOffset:result.nextOffset});
   }
   if(method==='POST'&&parts[2]==='bans'&&parts[3]==='unban'&&parts.length===4){
     ownerOnly(u);const b=await body(req,2000),email=String(b.email||'').trim().toLowerCase();
     if(email.length>254||!email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/))fail(400,'Enter the exact banned email.');
     const found=one('SELECT email_hash FROM banned_emails WHERE email_hash=?',hash(email));
     if(!found)fail(404,'No ban found for that email.');
     run('DELETE FROM banned_emails WHERE email_hash=?',found.email_hash);
     adminLog(u,'unban-email','email',found.email_hash,'Email made eligible for new registration');
     return send(res,200,{ok:true});
   }
   if(parts[2]==='events'&&parts[3]&&parts[4]==='remove'&&method==='POST'){
     const e=getEvent(parts[3]);const b=await body(req,4000),reason=pure(b.reason,250)||'it violates FindAUA policies';
     if(e.status==='cancelled')fail(409,'Event was already removed.');
     notifyMembers(e.id,moderationMessage(`event ${e.title}`,reason),'admin');
     note(e.host_id,moderationMessage(`event ${e.title}`,reason),null,'admin');
     run("UPDATE events SET status='cancelled' WHERE id=?",e.id);
     run('DELETE FROM event_requests WHERE event_id=?',e.id);run('DELETE FROM event_waitlist WHERE event_id=?',e.id);
     adminLog(u,'remove-event','event',e.id,reason);
     return send(res,200,{ok:true});
   }
   if(parts[2]==='ratings'&&parts[3]&&parts.length===4&&method==='DELETE'){
     const row=one('SELECT rowid AS id,to_user AS target FROM ratings WHERE rowid=?',Number(parts[3]));
     if(!row)fail(404,'Rating not found.');
     run('DELETE FROM ratings WHERE rowid=?',row.id);
     adminLog(u,'delete-rating','user',row.target,'Rating #'+row.id);
     return send(res,200,{ok:true});
   }
   if(parts[2]==='team'&&parts[3]&&method==='POST'){
     ownerOnly(u);if(parts[3]===u.id)fail(400,'You cannot change your own administrator privileges.');
     const target=one('SELECT id,moderator,admin_owner,admin_totp_secret FROM users WHERE id=?',parts[3]);if(!target)fail(404,'Student not found.');
     if(target.admin_owner)fail(403,'The primary administrator cannot be modified.');
     const b=await body(req,3000),scopes=b.scopes;
     if(!Array.isArray(scopes)||scopes.length>ADMIN_SCOPES.length||scopes.some(x=>!ADMIN_SCOPES.includes(x)||scopes.indexOf(x)!==scopes.lastIndexOf(x)))fail(400,'Invalid administrator permissions.');
     db.exec('BEGIN IMMEDIATE');
     try{
       run('UPDATE users SET moderator=?,admin_scopes=?,pending_admin_scopes=? WHERE id=?',scopes.length?1:0,JSON.stringify(scopes),'[]',target.id);
       // Existing sessions cannot silently gain new administrator privileges.
       run('DELETE FROM sessions WHERE user_id=?',target.id);
       run('DELETE FROM admin_totp_enrollment WHERE user_id=?',target.id);
       db.exec('COMMIT');
     }catch(error){db.exec('ROLLBACK');throw error;}
     note(target.id,scopes.length?'Administrator access assigned. Sign in again to use your permissions.':'Your administrator access was revoked.',null,'admin');
     adminLog(u,scopes.length?'grant-admin':'revoke-admin','user',target.id,scopes.join(','));
     return send(res,200,{ok:true,pending:false,requiresLogin:true});
   }
   if(parts[2]==='users'&&parts[3]&&parts.length>=4){
     const who=one('SELECT * FROM users WHERE id=?',parts[3]);
     if(!who)fail(404,'Member not found.');
     if(who.moderator)fail(403,'Administrator accounts cannot be managed here.');
     if(parts[4]==='restrict'&&method==='POST'){
       const b=await body(req,5000);if(typeof b.blocked!=='boolean')fail(400,'Expected blocked true or false.');
       run('UPDATE users SET event_blocked=? WHERE id=?',b.blocked?1:0,who.id);
       note(who.id,b.blocked?'An administrator has restricted your ability to create events. Contact findauahelp@gmail.com if needed.':'Your event creation privileges have been restored.',null,'admin');
       adminLog(u,b.blocked?'restrict-events':'restore-events','user',who.id);
       return send(res,200,{ok:true});
     }
     if(parts[4]==='restrict-content'&&method==='POST'){
       const b=await body(req,5000);if(typeof b.blocked!=='boolean')fail(400,'Expected blocked true or false.');
       run('UPDATE users SET content_blocked=? WHERE id=?',b.blocked?1:0,who.id);
       note(who.id,b.blocked?'An administrator has restricted your ability to post photos, comments and event messages. Contact findauahelp@gmail.com if needed.':'Your content posting privileges have been restored.',null,'admin');
       adminLog(u,b.blocked?'restrict-content':'restore-content','user',who.id);
       return send(res,200,{ok:true});
     }
     if(parts[4]==='warn'&&method==='POST'){
       const b=await body(req,5000),message=pure(b.message,350);
       if(message.length<5)fail(400,'Warning must contain at least five characters.');
       note(who.id,'Administrator message: '+message,null,'admin-warning');
       adminLog(u,'send-warning','user',who.id,message);
       return send(res,200,{ok:true});
     }
     if(parts[4]==='reset-ratings'&&method==='POST'){
       const count=run('DELETE FROM ratings WHERE to_user=?',who.id).changes;
       adminLog(u,'reset-ratings','user',who.id,String(count)+' ratings');
       return send(res,200,{ok:true,deleted:count});
     }
     if(parts.length===4&&method==='DELETE'){
       // Remove authored events and private media first, respecting all foreign keys.
       // Actions are logged by immutable ID/email, without retaining deleted account data.
       const owned=sql('SELECT id,title FROM events WHERE host_id=?',who.id);
       const files=sql('SELECT image_file FROM moments WHERE user_id=? OR event_id IN (SELECT id FROM events WHERE host_id=?)',who.id,who.id).map(x=>x.image_file);
       db.exec('BEGIN IMMEDIATE');try{
         for(const e of owned){notifyMembers(e.id,`The event ${e.title} was removed because its organizer account was deleted.`,'admin',who.id);}
         run("DELETE FROM reports WHERE target_type='message' AND target_id IN (SELECT id FROM messages WHERE user_id=?)",who.id);
         run("DELETE FROM reports WHERE target_type='comment' AND target_id IN (SELECT id FROM moment_comments WHERE user_id=?)",who.id);
         run('DELETE FROM moments WHERE user_id=? OR event_id IN (SELECT id FROM events WHERE host_id=?)',who.id,who.id);
         run('DELETE FROM messages WHERE user_id=?',who.id);
         run('DELETE FROM ratings WHERE from_user=? OR to_user=?',who.id,who.id);
         run('DELETE FROM moment_comments WHERE user_id=?',who.id);
         run('DELETE FROM reports WHERE user_id=?',who.id);
         run('DELETE FROM reports WHERE target_type=? AND target_id=?','user',who.id);
         for(const e of owned)run('DELETE FROM reports WHERE target_type=? AND target_id=?','event',e.id);
         run('DELETE FROM events WHERE host_id=?',who.id);
         run('INSERT INTO banned_emails(email_hash,banned_at,email) VALUES(?,?,?) ON CONFLICT(email_hash) DO UPDATE SET banned_at=excluded.banned_at,email=excluded.email',hash(who.email.toLowerCase()),now(),who.email.toLowerCase());
         run('DELETE FROM users WHERE id=?',who.id);
         adminLog(u,'delete-account','user',who.id,'Deleted student account');
         db.exec('COMMIT');
       }catch(err){db.exec('ROLLBACK');throw err;}
       for(const f of files)fs.rmSync(path.join(UPLOADS,f),{force:true});
       return send(res,200,{ok:true});
     }
   }
 }
 if(method==='GET'&&url.pathname==='/api/mod/reports'){
   adminOnly(u,'reports');const {limit,offset}=page(url,25);const rows=sql(`SELECT r.*, m.caption, msg.body AS reportedMessage,c.body AS reportedComment,u.name AS reportedName,e.title AS reportedEvent FROM reports r LEFT JOIN moments m ON r.target_type='moment' AND m.id=r.target_id LEFT JOIN messages msg ON r.target_type='message' AND msg.id=r.target_id LEFT JOIN moment_comments c ON r.target_type='comment' AND c.id=r.target_id LEFT JOIN users u ON r.target_type='user' AND u.id=r.target_id LEFT JOIN events e ON r.target_type='event' AND e.id=r.target_id WHERE r.resolved_at IS NULL AND (
      (r.target_type='moment' AND EXISTS (SELECT 1 FROM moments mm WHERE mm.id=r.target_id)) OR
      (r.target_type='message' AND EXISTS (SELECT 1 FROM messages ms JOIN events ev ON ev.id=ms.event_id WHERE ms.id=r.target_id AND ev.status='active' AND ev.end_at>?) ) OR
      (r.target_type='event' AND EXISTS (SELECT 1 FROM events ev WHERE ev.id=r.target_id AND ev.status='active' AND ev.end_at>?)) OR
      (r.target_type='user' AND EXISTS (SELECT 1 FROM users us WHERE us.id=r.target_id)) OR
      (r.target_type='comment' AND EXISTS (SELECT 1 FROM moment_comments c WHERE c.id=r.target_id))
     ) ORDER BY r.created_at DESC,r.id DESC LIMIT ? OFFSET ?`,now(),now(),limit+1,offset);const result=pageOutput(rows,limit,offset);return send(res,200,{reports:result.items,nextOffset:result.nextOffset});
 }
 if(method==='POST'&&parts[1]==='mod'&&parts[2]==='reports'&&parts[3]&&parts[4]==='resolve'){
   adminOnly(u,'reports');
   const result=run('UPDATE reports SET resolved_at=? WHERE id=? AND resolved_at IS NULL',now(),parts[3]);
   if(!result.changes)fail(404,'Open report not found.');adminLog(u,'resolve-report','report',parts[3]);return send(res,200,{ok:true});
 }
 if(method==='POST'&&parts[1]==='mod'&&parts[2]==='moments'&&parts[3]&&parts[4]==='approve'){
   adminOnly(u,'photos');const restored=run('UPDATE moments SET hidden=0 WHERE id=?',parts[3]);if(!restored.changes)fail(404,'Photo not found.');run(`DELETE FROM reports WHERE target_type='moment' AND target_id=?`,parts[3]);adminLog(u,'restore-photo','moment',parts[3]);return send(res,200,{ok:true});
 }
 fail(404,'API endpoint not found.');
}

const staticCache=new Map();
const compressibleTypes=new Set(['.html','.js','.css','.svg','.txt','.json']);
function readStaticCached(filename,ext,st){
 const key=`${filename}:${st.mtimeMs}:${st.size}`;
 let entry=staticCache.get(key);
 if(entry)return entry;
 const raw=fs.readFileSync(filename);
 const gzip=compressibleTypes.has(ext)&&raw.length>=1024?zlib.gzipSync(raw,{level:6}):null;
 const etag=`W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
 entry={raw,gzip,etag};
 if(staticCache.size>64)staticCache.clear();
 staticCache.set(key,entry);
 return entry;
}

const server=http.createServer(async(req,res)=>{
 try{
   if(req.url.length>2048)fail(414,'URL too long.');
   let url;try{url=new URL(req.url,'http://localhost');}catch{fail(400,'Invalid request URL.');}
   if(prod&&process.env.FINDAUA_DOMAIN){
     if(req.headers.host==='www.'+process.env.FINDAUA_DOMAIN){
       const safePath=url.pathname.replace(/^\/+/,'/');
       const dest='https://'+process.env.FINDAUA_DOMAIN+safePath+url.search;
       res.writeHead(301,{Location:dest,'Cache-Control':'public, max-age=3600',...(process.env.FINDAUA_SECURE_COOKIE==='true'?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{})});
       res.end();return;
     }
     if(req.headers.host!==process.env.FINDAUA_DOMAIN)fail(421,'Invalid request host.');
   }
   if(url.pathname.startsWith('/api/'))return await api(req,res,url);
   if(req.method!=='GET'&&req.method!=='HEAD')fail(405,'Method not allowed.');
   let decoded;try{decoded=decodeURIComponent(url.pathname);}catch{fail(400,'Invalid URL encoding.');}
   const relative=decoded==='/'?'index.html':decoded.slice(1);
   const filename=path.resolve(PUBLIC,relative);if(!filename.startsWith(PUBLIC+path.sep))fail(403,'Not allowed.');
   if(!fs.existsSync(filename))fail(404,'Page not found.');
   const st=fs.statSync(filename);if(!st.isFile())fail(404,'Page not found.');
   const ext=path.extname(filename);
   const versioned=relative.startsWith('assets/')||(url.searchParams.has('v')&&ext!=='.html');
   const cacheControl=versioned?'public, max-age=604800, immutable':'no-cache';
   const cached=st.size<=2*1024*1024?readStaticCached(filename,ext,st):null;
   const etag=cached?cached.etag:`W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
   const secHeaders={'Cache-Control':cacheControl,'ETag':etag,'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Cross-Origin-Resource-Policy':'same-origin',...(prod&&process.env.FINDAUA_SECURE_COOKIE==='true'?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{}),'Content-Security-Policy':"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'"};
   if(req.headers['if-none-match']===etag){res.writeHead(304,secHeaders);res.end();return;}
   const wantsGzip=!!(cached?.gzip&&/\bgzip\b/i.test(String(req.headers['accept-encoding']||'')));
   const payload=cached?(wantsGzip?cached.gzip:cached.raw):null;
   res.writeHead(200,{'Content-Type':jsonTypes[ext]||'application/octet-stream',...(payload?{'Content-Length':String(payload.length)}:{'Content-Length':String(st.size)}),...(wantsGzip?{'Content-Encoding':'gzip','Vary':'Accept-Encoding'}:compressibleTypes.has(ext)?{'Vary':'Accept-Encoding'}:{}),...secHeaders});
   if(req.method==='HEAD'){res.end();return;}
   if(payload){res.end(payload);return;}
   fs.createReadStream(filename).pipe(res);
 }catch(e){if(!res.headersSent){const code=e.status||500; if(code>=500&&e.code==='ERR_SQLITE_ERROR'&&/UNIQUE constraint failed: users\.name_key/i.test(e.message||'')){send(res,409,{error:'This display name is already taken. Please choose another.'});}else{if(code>=500&&e.code!=='UPLOAD_BUSY'&&e.code!=='ECONNRESET'&&e.message!=='aborted')console.error(e);
   send(res,code,{error:code===500?'Unexpected server error.':e.message,...(e.code?{code:e.code}:{}),...(e.retryAfter?{retryAfter:e.retryAfter}:{})},e.retryAfter?{'Retry-After':String(e.retryAfter)}:{});}}else res.destroy();}
});
server.headersTimeout=66000;server.requestTimeout=120000;server.keepAliveTimeout=65000;
// Prevent cache growth in an always-on server.
pruneReadNotifications();
pruneAdminActions();
const cleanup=setInterval(()=>{pruneReadNotifications();pruneAdminActions();const time=now();for(const map of [requests,authAttempts,writeWindows])for(const [key,value] of map)if(value.reset<=time)map.delete(key);run('DELETE FROM sessions WHERE expires_at<?',time);run('DELETE FROM account_codes WHERE expires_at<?',time);},3600000);cleanup.unref();
const PORT=Number(process.env.PORT||5173);
server.listen(PORT,process.env.FINDAUA_HOST||'127.0.0.1',()=>console.log(`FindAUA running at http://localhost:${server.address().port}`));
let shuttingDown=false;
function shutdown(){
 if(shuttingDown)return;shuttingDown=true;
 clearInterval(cleanup);
 server.close(()=>{try{db.close();}catch{}process.exit(0);});
 server.closeIdleConnections?.();
 setTimeout(()=>{try{db.close();}catch{}process.exit(0);},3000).unref();
}
process.on('SIGTERM',shutdown);
process.on('SIGINT',shutdown);
export {server,db};
