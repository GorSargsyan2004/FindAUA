import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const css=fs.readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('Campus Moments photos share fixed stage heights without cropping',()=>{
 assert.match(css,/\.photo-card \.photo-media\{height:280px;min-height:0;max-height:none;flex:0 0 280px/);
 assert.match(css,/\.photo-card \.photo-media img\{width:100%;height:100%;max-height:100%;object-fit:contain\}/);
 assert.match(css,/\.photo-card\{display:flex;flex-direction:column;min-width:0;height:100%\}/);
 assert.match(css,/\.photo-card \.photo-actions\{margin-top:auto\}/);
 assert.match(css,/@media \(max-width:550px\)/);
});
test('photo like buttons have no forbidden cursor during pending requests',()=>{
 assert.match(css,/\.photo-card \.liker:disabled,\.photo-card \.liker\.action-working\{cursor:default;opacity:1\}/);
 assert.match(js,/pendingClicks\.has\(key\)/);
});
test('like/unlike refreshes counters without a full grid rebuild when content is unchanged',()=>{
 assert.match(js,/case 'like':\{const previousMoments=state\.moments,previousDay=state\.currentDay/);
 assert.match(js,/if\(state\.view==='moments'&&!patchMomentLikes\(previousMoments,state\.moments,previousDay,previousStreak\)\)render\(\)/);
 assert.match(html,/8\.0\.18-discover-actions/);
});
