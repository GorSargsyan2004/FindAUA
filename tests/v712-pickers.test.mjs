import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function setup(user){
 const root={innerHTML:''};const ctx={document:{getElementById:()=>root,addEventListener:()=>{}},setTimeout:()=>{},setInterval:()=>{},fetch:()=>{},console,Intl,Date};
 vm.createContext(ctx);vm.runInContext(code.replace(/\nstart\(\);/,'\nglobalThis.testV712={state,render,showEventForm};'),ctx);
 ctx.testV712.state.user=user;ctx.testV712.state.moments=[];ctx.testV712.state.events=[];ctx.testV712.state.view='moments';
 return {...ctx.testV712,root};
}
test('v7.12 guest sees sign-in note; authenticated members do not',()=>{
 const guest=setup(null);guest.render();assert.match(guest.root.innerHTML,/Sign in to like or share a campus moment/);
 const signed=setup({id:'123',name:'Student',email:'test@edu.aua.am'});signed.render();assert.doesNotMatch(signed.root.innerHTML,/Sign in to like or share a campus moment/);
});
test('v7.12 event scheduling uses custom day picker and minute-accurate time picker without mobile keyboard entry',()=>{
 const v=setup({id:'123',name:'Student',email:'test@edu.aua.am'});v.showEventForm();const html=v.root.innerHTML;
 for(const required of ['data-action="open-start-day-picker"','data-action="open-day-picker"','data-action="open-time-picker"','data-action="confirm-time"','id="timePicker"','id="dayPicker"','name="startTime"','name="endTime"'])assert.ok(html.includes(required),`Missing ${required}`);
 assert.match(code,/data-action="choose-time-\${kind}"/);assert.doesNotMatch(html,/type="date"/);assert.doesNotMatch(html,/class="field clock-input"/);assert.match(html,/id="startTime" name="startTime" type="hidden"/);
 assert.match(html,/id="endTime" name="endTime" type="hidden"/);
});
