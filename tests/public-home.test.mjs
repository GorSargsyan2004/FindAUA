import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function browserMock(){
  const root={innerHTML:''};
  const ctx={document:{getElementById:()=>root,addEventListener:()=>{}},window:{scrollTo:()=>{}},setTimeout:()=>{},setInterval:()=>{},fetch:()=>{},console,Intl,Date};
  vm.createContext(ctx);
  vm.runInContext(source.replace(/\nstart\(\);/,'\nglobalThis.testApi={state,render,handleClick};'),ctx);
  return {root,...ctx.testApi};
}
test('guests see the SAME Discover homepage with real events and Moment of the Day',()=>{
 const {root,state,render}=browserMock();
 state.events=[{id:'visible1',title:'Real student calculus session',description:'Group homework',category:'Study',location:'AUA Library',startAt:Date.now()+86400000,endAt:Date.now()+90000000,memberCount:2,capacity:8,joinPolicy:'open',hostName:'Example Host',canJoin:true}];
 state.winner={id:'p1',image:'/api/public/moments/p1/image',caption:'Campus photo from yesterday',eventTitle:'Study group',name:'Example Student',likes:2};
 render();
 for(const phrase of ['Real student calculus session','Campus photo from yesterday','Moment of the Day','id="eventSearch"','Study','Social','Quick','Sign in','Create Event','bear-guide.png'])assert.ok(root.innerHTML.includes(phrase),`Missing ${phrase}`);
 assert.ok(!root.innerHTML.includes('id="authForm"'));
 assert.ok(!root.innerHTML.includes('guest-feature-grid'));
 assert.ok(!root.innerHTML.includes('data-action="notifications"'));
 assert.ok(root.innerHTML.includes('data-action="open-auth"'));
 assert.ok(root.innerHTML.includes('data-action="details" data-id="visible1"'));
});
test('guest navigation opens actual Campus Moments without login and profile redirects to sign in',async()=>{
 const {root,state,render,handleClick}=browserMock();
 state.moments=[{id:'m1',caption:'Real public moment',image:'/api/public/moments/m1/image',eventTitle:'Study time',name:'Someone',likes:2,createdAt:Date.now(),day:'x'}];
 render();
 await handleClick({closest:()=>({dataset:{nav:'moments'}})});
 assert.equal(state.view,'moments');assert.ok(root.innerHTML.includes('Real public moment'));
 await handleClick({closest:()=>({dataset:{nav:'profile'}})});
 assert.equal(state.guestView,'auth');assert.ok(root.innerHTML.includes('id="authForm"'));
});
test('guest clicks Join or Create Event to sign in, and can return without losing the feed',async()=>{
 const {root,state,render,handleClick}=browserMock();render();
 const hit=action=>handleClick({closest:()=>({dataset:{action}})});
 await hit('join');assert.equal(state.guestView,'auth');assert.equal(state.authMode,'login');assert.ok(root.innerHTML.includes('id="authForm"'));
 await hit('back-home');assert.equal(state.guestView,'feed');assert.ok(root.innerHTML.includes('id="eventSearch"'));
 await hit('create');assert.equal(state.guestView,'auth');
 await hit('back-home');await hit('open-register');assert.equal(state.authMode,'register');assert.ok(root.innerHTML.includes('Create account'));
 await hit('back-home');assert.equal(state.guestView,'feed');
});
test('signed-in users retain private Discover feed and profile controls',()=>{
 const {root,state,render}=browserMock();
 state.user={id:'test-user',email:'testing_test@edu.aua.am',name:'Example Student',rating:{average:null,count:0}};
 render();
 for(const phrase of ['data-nav="profile"','data-action="notifications"','id="eventSearch"','Create Event','Campus Moments'])assert.ok(root.innerHTML.includes(phrase),phrase);
 assert.ok(!root.innerHTML.includes('guest-signin'));
});
