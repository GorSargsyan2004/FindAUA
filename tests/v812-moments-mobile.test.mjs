import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const server=fs.readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
test('all current-month photos remain likeable after live refresh',()=>{
 assert.match(app,/button\.disabled=!!moment\.hidden/);
 assert.doesNotMatch(app,/Not in current gallery/);
 assert.match(app,/body:photo\?\{liked:!photo\.liked\}:\{\}/);
 assert.match(app,/photo\.liked=!!result\.liked/);
 assert.match(app,/control\.dataset\.action==='save-event'&&Date\.now/);
 assert.match(server,/DELETE FROM moment_likes WHERE moment_id=\? AND user_id=\?/);
});
test('photo stage preserves full uploads and provides subtle hover affordance',()=>{
 assert.match(app,/<div class="photo-media"><img loading="lazy" decoding="async"/);
 assert.match(css,/\.photo-card \.photo-media img\{[^}]*object-fit:contain/);
 assert.match(css,/\.photo-card:hover\{transform:translateY\(-3px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
});
test('mobile Campus Moments stacks header and upload button',()=>{
 assert.match(css,/\.page-wrap>\.subheading:has\(\.moments-title-row\)\{display:grid/);
 assert.match(css,/justify-self:start;justify-content:center;width:auto/);
});
test('past activities are shown only for 30 days, without saving completed sessions',()=>{
 assert.match(app,/past=state\.myEvents\.filter\(e=>e\.endAt<=Date\.now\(\)&&e\.endAt>Date\.now\(\)-30\*86400000/);
 assert.match(server,/AND e\.end_at>\? ORDER BY e\.start_at DESC LIMIT 150`,u\.id,u\.id,now\(\)-30\*86400000/);
 assert.match(app,/Completed activities are available for 30 days after they end/);
 assert.match(app,/\$\{!ended\?`<button class="btn outline saved-action/);
 assert.match(app,/locked\|\|e\.endAt<=Date\.now\(\)\?'':`<button class="event-save/);
});
