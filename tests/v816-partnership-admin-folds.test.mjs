import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('partnership restored as small card in Discover sidebar with outbound safe link',()=>{
 const discover=js.slice(js.indexOf('function discover(){'),js.indexOf('function empty(',js.indexOf('function discover(){')));
 assert.match(discover,/class="aua-hub-partner" href="https:\/\/auahub\.am\/" target="_blank" rel="noopener noreferrer"/);
 assert.match(discover,/Everything for AUA in one place\./);
 assert.match(discover,/Post photo<\/button><\/div><a class="aua-hub-partner"/);
 assert.match(css,/\.aua-hub-partner\{display:flex/);
 assert.doesNotMatch(discover,/partner-tg-card|t\.me\/aua_anonymous_bot/);
});
test('specified repeated visitor and photo information removed from visible templates',()=>{
 assert.doesNotMatch(js,/Joined participant names are visible in event details to visitors and members\./);
 assert.doesNotMatch(js,/Administrator accounts are exempt from individual photo limits\./);
 assert.doesNotMatch(js,/Share your AUA life, even if you did not join an event\./);
 // Important: admin upload bypass remains a SERVER behavior; removing text is all that was requested.
 assert.match(js,/Maximum 3 photos per day per student \(Armenia time\)/);
});
test('Admin Center uses accessible native disclosure sections and keeps counts at top',()=>{
 assert.match(js,/function adminSection\(key,title,content/);
 assert.match(js,/<details class="panel admin-section admin-fold"/);
 assert.match(js,/<summary class="admin-fold-summary">/);
 const panel=js.slice(js.indexOf('function moderation(){'),js.indexOf('async function loadAdminTeam(',js.indexOf('function moderation(){')));
 assert.ok(panel.indexOf("adminSection('overview'")<panel.indexOf("adminSection('reports'"));
 assert.match(panel,/adminSection\('overview','Launch overview',[\s\S]+?initialOpen:true/);
 assert.match(panel,/adminSection\('photos','All Campus Moments photos'/);
 assert.match(panel,/adminSection\('messages','Event discussion messages'/);
 assert.match(css,/\.admin-fold-summary:focus-visible/);
 assert.match(js,/document\.addEventListener\('toggle'/);
});
test('new JS/CSS asset cache keys and version',()=>{
 assert.match(html,/8\.0\.18-discover-actions/g);
 assert.equal(JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version,'8.0.18');
});
