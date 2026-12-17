import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
test('student rows are rendered via defined helper rather than missing function',()=>{
 assert.match(js,/function adminMemberRow\(m\)/);
 assert.match(js,/result\.users\.map\(adminMemberRow\)/);
 assert.match(js,/data-action="admin-student-profile"/);
 assert.match(js,/data-action="admin-restrict"/);
});
test('each expanded admin panel loads lazily, reports failures and supports retry',()=>{
 assert.match(js,/async function loadAdminSection\(key,/);
 assert.match(js,/if\(!fold\|\|!fold\.open\|\|!state\.moderator\)return/);
 assert.match(js,/Could not load this section:/);
 assert.match(js,/data-action="admin-retry-section"/);
 assert.match(js,/case 'admin-retry-section':await loadAdminSection/);
 assert.doesNotMatch(js,/Promise\.allSettled\(\[hasAdminScope\('reports'\)/);
});
test('quick meetup participant visibility help text is removed, not member functionality',()=>{
 assert.doesNotMatch(js,/Joined participants are visible in event details to visitors and members\./);
 assert.doesNotMatch(js,/Pending join requests are private\./);
 assert.match(js,/quickMeetupForm\(e=null\)/);
});
test('release version',()=>assert.equal(pkg.version,'8.0.18'));
