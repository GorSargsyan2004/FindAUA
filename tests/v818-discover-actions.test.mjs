import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('Discover hero has only Create Event and Anyone free and removes giveaway button',()=>{
 const start=js.indexOf('function discover()');
 const end=js.indexOf('function empty(',start);
 const discover=js.slice(start,end);
 assert.ok(start>=0 && end>start);
 assert.match(discover,/class="hero-actions"/);
 assert.match(discover,/data-action="create"/);
 assert.match(discover,/data-action="quick-create"/);
 assert.doesNotMatch(discover,/giveawayButton\(/);
 assert.doesNotMatch(discover,/data-action="giveaway"/);
});
test('Buttons have larger dimensions including touch-friendly narrow phone fallback',()=>{
 const block=css.slice(css.indexOf('/* v8.0.18:'));
 assert.match(block,/grid-template-columns:136px 132px/);
 assert.match(block,/grid-template-rows:44px/);
 assert.match(block,/max-width:350px/);
 assert.match(block,/grid-template-rows:43px 43px/);
});
test('Giveaway participants and admin totals are preserved',()=>{
 assert.match(js,/Giveaway entries/);
 assert.match(js,/function refreshGiveaway\(/);
 assert.match(html,/8\.0\.18-discover-actions/g);
});
