import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const ROOT=new URL('../',import.meta.url);
const js=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('partner card and Telegram link removed, shortened callout and stable action present',()=>{
 assert.doesNotMatch(js,/partner-tg-card|t\.me\/aua_anonymous_bot|Chat and make connections with our partner/);
 assert.match(js,/class="soft-callout-copy"/);assert.match(js,/Share a campus moment\./);
 assert.match(css,/\.side-column \.soft-callout\{display:flex;flex-wrap:nowrap/);
 assert.match(css,/\.side-column \.soft-callout>\.btn\{[\s\S]*?flex:0 0 auto/);
 assert.match(index,/8\.0\.18-discover-actions/);
});
test('clock list has all 24 hours and 60 minutes, stable lists and immediate scrolling',()=>{
 assert.match(js,/\['hour',24\],\['minute',60\]/);
 assert.match(js,/if\(!list\.children\.length\)list\.innerHTML=buttons/);
 assert.match(css,/\.time-picker-scroll\{[\s\S]*?scroll-behavior:auto/);
 assert.match(css,/\.day-picker\{backdrop-filter:none/);
 assert.match(js,/function confirmTime\(\)/);
});
test('quick meetup restores the pre-v8.0.6 compact dropdown and keeps correct 15-minute times',()=>{
 assert.match(js,/function quickScheduleFields\(e\)/);
 const block=js.slice(js.indexOf('function quickScheduleFields(e)'),js.indexOf('function accessAndCapacity(e)'));
 assert.match(block,/<select class="field pretty-select-input" id="quickStart" name="quickStart" required>/);
 assert.match(block,/<option value="\$\{o.value\}"/);
 assert.doesNotMatch(block,/data-field="quickStart"|timePicker\(\)/);
 assert.match(js,/slot\+=900000/);
 assert.match(js,/slot%900000!==0/);
 assert.match(css,/\.quick-schedule-grid \.pretty-select-trigger/);
});
