import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const client=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function runtime(){
 const root={innerHTML:''};
 const ctx={document:{getElementById:()=>root,addEventListener:()=>{}},setTimeout:()=>{},setInterval:()=>{},fetch:()=>{},console,Intl,Date};
 const source=client.replace(/\nstart\(\);/,'\nglobalThis.testApi={state,render,showEventForm,showNotifications,discoverMatch};');
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const {state,render,showEventForm,showNotifications,discoverMatch}=ctx.testApi;
 state.user={id:'user1',name:'Student Example',email:'user1_test@edu.aua.am',rating:{count:1,average:8},moderator:false};
 state.events=[{id:'event1',title:'Calculus III study meeting',description:'Practice',category:'Study',location:'AUA Library',startAt:Date.now()+86400000,endAt:Date.now()+9e7,state:null,memberCount:1,capacity:8,canJoin:true,hostName:'Host Example',saved:false,quick:true,recurring:false,waitCount:0}];
 state.myEvents=[];state.savedEvents=[];state.moments=[];state.notifications=[];state.blocks=[];state.rateable=[];
 return {root,state,render,showEventForm,showNotifications,discoverMatch};
}
test('Discover keeps Study/Social only and offers quick meetups, saved events, notification bell and original bear',()=>{
 const {root,render}=runtime();render();const html=root.innerHTML;
 for(const required of ['FindAUA','Anyone free?','Create Event','Campus Moments','My Activities','Study','Social','data-action="save-event"','data-action="notifications"','bear-head.png','bear-guide.png','Quick meetup']) assert.ok(html.includes(required),`Missing ${required}`);
 assert.ok(!html.includes('data-category="Campus"'),'Unexpected third category');
});
test('Create Event preserves Study/Social selections and Quick Meetup has a separate simpler form',()=>{
 const {root,showEventForm}=runtime();showEventForm();let html=root.innerHTML;
 for(const required of ['name="category"','name="joinPolicy"','name="sizeType"','value="closed"','value="unlimited"','choice-tile','Study','Social','startDate','startTime','endTime','dailyRepeat','scheduleDates','dayPicker'])assert.ok(html.includes(required),`Missing ${required}`);
 assert.ok(!html.includes('name="quick"'));assert.ok(!html.includes('name="difficulty"'));assert.ok(!html.includes('datetime-local'));
 showEventForm(null,true);html=root.innerHTML;
 for(const required of ['name="quick"','value="true"','name="joinPolicy"','name="sizeType"','quickStart','Coffee break, anyone?'])assert.ok(html.includes(required),`Missing ${required}`);
 for(const removed of ['name="category"','name="socialActivity"','name="course"','name="description"','⚡ Quick meetup (starts'])assert.ok(!html.includes(removed),`Quick form should omit: ${removed}`);
 assert.ok(!html.includes('id="startDate"'), 'Quick form must not show a calendar');
 assert.ok(!html.includes('Create a meetup starting within the next 24 hours.'));
 assert.equal((html.match(/<nav class="header-nav"/g)||[]).length,1);
});
test('profile exposes ratings and block list while keeping report controls inside existing UI',()=>{
 const {root,state,render,showNotifications}=runtime();state.view='profile';render();
 for(const required of ['People you can rate this week','8.0','Blocked members','Students together, in one place.'])assert.ok(root.innerHTML.includes(required),`Missing ${required}`);
 showNotifications();assert.ok(root.innerHTML.includes('Notifications'));assert.ok(root.innerHTML.includes('Mark all as read'));
});
test('all on-site bear placements use original uploaded mascot assets',()=>{
 const asset=fs.readFileSync(new URL('../public/assets/bear-head.png',import.meta.url));
 assert.ok(asset.length>10000);
 const guide=fs.readFileSync(new URL('../public/assets/bear-guide.png',import.meta.url));
 assert.deepEqual(guide,asset);
});

test('V4 keeps a clean footer and removes old recurrence/welcome/bear clutter',()=>{
 const {root,state,render,showEventForm}=runtime();render();
 assert.ok(!root.innerHTML.includes('WELCOME TO FINDAUA'));
 assert.ok(!root.innerHTML.includes('footer-bear'));
 assert.ok(root.innerHTML.includes('Students together, in one place.'));
 state.view='moments';render();assert.ok(!root.innerHTML.includes('note-bear'));
 state.view='profile';render();assert.ok(!root.innerHTML.includes('profile-bear'));
 assert.ok(!root.innerHTML.includes('rating-bear'));
 showEventForm();assert.ok(!root.innerHTML.includes('Repeat study session'));
 assert.ok(!root.innerHTML.includes('name="repeat"'));
});

test('V4.1 Discover adds date, place and available-place filters without changing navigation',()=>{
 const {root,state,render}=runtime();render();
 for(const k of ['id="dateFilter"','id="placeFilter"','id="additionalFilter"','Any date','Today','Tomorrow','Next 3 days','Available places only']) assert.ok(root.innerHTML.includes(k),`Missing filter: ${k}`);
 state.availableOnly=true;state.events[0].capacity=1;state.events[0].memberCount=1;render();
 assert.ok(root.innerHTML.includes('No activities found')||root.innerHTML.includes('No matching activities'));
});

test('Planned event form removes redundant course, difficulty and social activity type',()=>{
 const {root,showEventForm}=runtime();showEventForm();
 assert.ok(!root.innerHTML.includes('name="socialActivity"'));
 assert.ok(!root.innerHTML.includes('Type of social activity'));
 assert.ok(!root.innerHTML.includes('name="course"'));
 assert.ok(!root.innerHTML.includes('name="difficulty"'));
 assert.ok(!root.innerHTML.includes('name="topic"'));
 assert.ok(!root.innerHTML.includes('name="studyFormat"'));
 assert.ok(!root.innerHTML.includes('Topic or exam (optional)'));
 assert.ok(!root.innerHTML.includes('How will you study? (optional)'));
 assert.ok(root.innerHTML.includes('id="eventTitle"'));
 assert.ok(!root.innerHTML.includes('name="repeat"'));
 assert.ok(!root.innerHTML.includes('data-category="Campus"'));
});


test('Course search, dates and location filters narrow events without extra tabs',()=>{
 const {state,discoverMatch}=runtime();
 const event=state.events[0];event.course='Calculus III';event.topic='Partial derivatives';event.studyFormat='Problem-solving';
 state.search='Partial derivatives';assert.ok(discoverMatch(event));
 state.search='not a real topic';assert.equal(discoverMatch(event),false);
 state.search='';state.dateFilter='today';assert.equal(discoverMatch(event),false);
 state.dateFilter='week';assert.equal(discoverMatch(event),true);
 state.dateFilter='any';state.placeFilter='Library';assert.equal(discoverMatch(event),false);
 event.location='Library';assert.equal(discoverMatch(event),true);
 state.placeFilter='Aquarium';assert.equal(discoverMatch(event),false);
 state.placeFilter='any';state.availableOnly=true;event.capacity=1;event.memberCount=1;assert.equal(discoverMatch(event),false);
 event.capacity=0;assert.equal(discoverMatch(event),true);
});


test('V4.2 selects list current bachelors and masters, and modal does not close from backdrop',()=>{
 const {root,state,render,showEventForm}=runtime();state.view='profile';render();
 for(const program of ['BS in Engineering Sciences','BS in Economics','BA in Politics and Governance','MA in Education','Master of Public Health (MPH)','MS in Management and Analytics']) assert.ok(root.innerHTML.includes(program),program);
 for(const phrase of ['People you can rate this week','Select your year']) assert.ok(root.innerHTML.includes(phrase));
 for(const removed of ['AUA email format accepted','Customize how other members see you.','AFTER YOUR SESSION','Student email addresses are never shown on event attendee lists']) assert.ok(!root.innerHTML.includes(removed),removed);
 showEventForm();assert.ok(root.innerHTML.includes('data-action="close-modal"'));
 assert.ok(client.includes("document.addEventListener('click',e=>{") && client.includes('action(()=>handleClick(control))'));
 assert.ok(!client.includes("if(e.target.id==='overlay'){closeModal()"));
});

test('Quick filter shows only short meetups; Study/Social lists exclude them',()=>{
 const {state,discoverMatch}=runtime();const quick={...state.events[0],quick:true,category:'Social',title:'Coffee now',socialActivity:''};
 const planned={...state.events[0],quick:false,category:'Study'};
 state.category='Quick';assert.equal(discoverMatch(quick),true);assert.equal(discoverMatch(planned),false);
 state.category='Study';assert.equal(discoverMatch(quick),false);assert.equal(discoverMatch(planned),true);
 state.category='Social';assert.equal(discoverMatch(quick),false);
 state.category='All';assert.equal(discoverMatch(quick),true);
 const {root,render}=runtime();render();assert.ok(root.innerHTML.includes('data-category="Quick"'));
});

test('Quick hours are within 24 hours; ordinary events allow optional daily dates through year-end',()=>{
 const {root,showEventForm}=runtime();showEventForm(null,true);
 const quick=root.innerHTML;
 assert.ok(quick.includes('name="quickStart"'));
 assert.ok(!quick.includes('name="quickDuration"'));
 assert.ok(quick.includes('next 24 hours'));
 assert.ok(!quick.includes('Times use Armenia'));
 assert.ok(quick.includes('Today ·')||quick.includes('Tomorrow ·'));
 assert.ok(!quick.includes('type="date"'));
 assert.ok(!quick.includes('Something happening soon?'));
 showEventForm();const planned=root.innerHTML;
 assert.ok(!planned.includes('type="date"'));
 assert.ok(planned.includes('data-action="open-start-day-picker"'));
 assert.ok(planned.includes('data-action="open-time-picker"'));
 assert.ok(planned.includes('id="startDate" name="startDate" type="hidden"'));
 assert.ok(planned.includes('id="timePicker"'));
 assert.ok(!planned.includes('special-fields'));
 assert.ok(!planned.includes('name="quick"'));
});

test('optional email verification and two-step owner login have no visible special admin sign-in',()=>{
 const {root,state,render}=runtime();state.user=null;state.guestView='auth';state.authMode='register';render();
 assert.ok(root.innerHTML.includes('Create account'));
 assert.ok(!root.innerHTML.includes('publicParticipationConsent'));
 assert.ok(!root.innerHTML.includes('I understand that event organizer'));
 state.authMode='login';render();assert.ok(!root.innerHTML.includes('Administrator sign-in'));
 state.authMode='otp';state.otpPending={email:'owner_test@edu.aua.am',password:'example'};render();
 assert.ok(root.innerHTML.includes('Authenticator code'));
});


test('v7.7 removes student verification labels and keeps password recovery, while preserving admin badge',()=>{
 const {root,state,render}=runtime();state.view='profile';state.user.emailVerified=0;render();
 assert.ok(!root.innerHTML.includes('Unverified'));
 assert.ok(!root.innerHTML.includes('Verify email'));
 assert.ok(!root.innerHTML.includes('Verified profiles'));
 assert.ok(root.innerHTML.includes('People you can rate this week'));
 assert.ok(!root.innerHTML.includes('href="/privacy.html"'));
 state.user.emailVerified=1;render();
 assert.ok(!root.innerHTML.includes('Verified email'));
 assert.ok(!client.includes('Ratings appear immediately from the first anonymous review'));
 state.user.moderator=true;render();assert.ok(root.innerHTML.includes('Admin'));
});
