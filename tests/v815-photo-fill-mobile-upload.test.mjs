import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const css=readFileSync(resolve(root,'public/styles.css'),'utf8');
const html=readFileSync(resolve(root,'public/index.html'),'utf8');
const pkg=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));

test('current release uses a fresh asset token and correct package version',()=>{
 assert.equal(pkg.version,'8.0.18');
 assert.match(html,/styles\.css\?v=8\.0\.18-discover-actions/);
 assert.match(html,/app\.js\?v=8\.0\.18-discover-actions/);
});
test('v8.0.15 fills the uniform photo stage without letterboxing',()=>{
 assert.match(css,/\/\* v8\.0\.15:[\s\S]*?\.photo-card \.photo-media img\{[^}]*object-fit:cover;object-position:center center/);
 assert.match(css,/\.moment-card \.moment-photo:not\(\.empty\)\{object-fit:cover/);
});
test('v8.0.15 centers the compact mobile upload button',()=>{
 assert.match(css,/@media \(max-width:550px\)\{\s*\.page-wrap>\.subheading:has\(\.moments-title-row\)>button\[data-action="post-photo"\]\{\s*justify-self:center;align-self:center;width:auto;margin:1px auto 0;/);
});
