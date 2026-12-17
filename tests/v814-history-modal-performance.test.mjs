import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const server=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');

test('Campus Moments retain archive photos without monthly destructive cleanup',()=>{
 assert.doesNotMatch(server,/pruneExpiredMoments|DELETE FROM moments WHERE created_at</);
 assert.match(server,/function currentMonthStart\(\)/);
 assert.match(server,/moment_day_votes/);
 assert.match(app,/Same people\. Different stories\. Share yours\.<\/p>/);
 assert.doesNotMatch(app,/gallery resets monthly|Not in current gallery/);
});
test('old photos can receive hearts without changing past daily votes',()=>{
 assert.match(server,/const isVotingDay=dailyKey\(m.created_at\)===dailyKey\(now\(\)\)/);
 assert.match(server,/if\(isVotingDay\)run\('INSERT OR IGNORE INTO moment_day_votes/);
 assert.match(app,/button.disabled=!!moment.hidden/);
});
test('file picker and header remain compact, usable and keyboard accessible',()=>{
 assert.match(app,/id="momentPhotoInput"/);
 assert.match(app,/id="momentSelectedFile"/);
 assert.match(app,/role="status" aria-live="polite"/);
 assert.match(css,/\.moment-file-picker:focus-within/);
 assert.match(css,/justify-self:start;justify-content:center;width:auto/);
});
test('clear all notifications is authenticated, user scoped and separate from mark read',()=>{
 assert.match(server,/POST'&&url.pathname==='\/api\/notifications\/clear'/);
 assert.match(server,/DELETE FROM notifications WHERE user_id=\?'/);
 assert.match(app,/data-action="clear-notifications"/);
 assert.match(app,/data-action="read-notifications"/);
 assert.match(css,/\.notification-modal \.notice-list\{[^}]*overflow-y:auto/);
});
test('ended event discussion fetches history in small pages without full-dialog blur',()=>{
 assert.match(app,/const CHAT_PAGE_SIZE=80/);
 assert.match(app,/data-action="older-chat"/);
 assert.doesNotMatch(app,/while\(offset!==null&&offset!==undefined\)/);
 assert.match(css,/\.overlay\{backdrop-filter:none!important/);
 assert.match(html,/8\.0\.18-discover-actions/);
});
