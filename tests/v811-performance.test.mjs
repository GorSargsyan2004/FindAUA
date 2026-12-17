import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const js=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('Discover featured moment updates do not rebuild the whole Discover tree',()=>{
 const refresh=js.slice(js.indexOf('function updateLiveDiscoverExtras('),js.indexOf('function patchMomentLikes('));
 assert.ok(refresh.includes('momentOfDayCard()'));
 assert.ok(refresh.includes('giveawayButton()'));
 assert.ok(!refresh.includes('discover()'),'Must not regenerate event cards just to update the featured moment');
 assert.match(js,/function momentOfDayCard\(\)/);
 assert.match(js,/\$\{momentOfDayCard\(\)\}/);
});
test('like-only updates patch counters and preserve photo card DOM',()=>{
 assert.match(js,/function patchMomentLikes\(previous,current/);
 assert.match(js,/querySelectorAll\('\.liker\[data-id\]'\)/);
 assert.match(js,/class="like-count"/);
 assert.match(js,/if\(!patchMomentLikes\(previousMoments,state\.moments/);
});
test('image conversion uses asynchronous JPEG encoding with browser fallback',()=>{
 assert.match(js,/function jpegCanvasDataUrl/);
 assert.match(js,/canvas\.toBlob\(blob=>/);
 assert.match(js,/const data=await jpegCanvasDataUrl\(canvas,\.79\)/);
 assert.match(js,/const data=await jpegCanvasDataUrl\(canvas,\.77\)/);
 assert.match(js,/typeof canvas\.toBlob!=='function'/);
});
test('offscreen card containment and lower-cost mobile overlay keep layout responsive',()=>{
 assert.match(css,/\.event-card\{content-visibility:auto/);
 assert.match(css,/\.photo-card\{content-visibility:auto/);
 assert.match(css,/\.overlay\{backdrop-filter:none/);
 assert.match(html,/8\.0\.18-discover-actions/);
});
