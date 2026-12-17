'use strict';
const app=document.getElementById('app');
const adminFoldState=new Map();
const state={giveaway:null,user:null,view:'discover',category:'All',search:'',dateFilter:'any',availableOnly:false,joinFilter:'any',placeFilter:'any',events:[],eventDisplayLimit:20,streak:0,streakFrozen:false,myEvents:[],moments:[],winner:null,currentDay:'',selectedEvent:null,modal:null,notifications:[],unread:0,savedEvents:[],waitlistedEvents:[],blocks:[],authMode:'login',authEmail:'',guestView:'feed',profileTarget:null,moderator:false,rateable:[],eventNextOffset:null,momentNextOffset:null,adminEventNext:null,adminUserNext:null,adminEventQuery:'',adminUserQuery:''};

// Degree programs based on the current official AUA Undergraduate and Graduate Admissions program listings.
const degreePrograms={"Undergraduate programs": ["BA in Business", "BA in English and Communications", "BA in Politics and Governance", "BS in Computer Science", "BS in Data Science", "BS in Engineering Sciences", "BS in Nursing", "BS in Environmental and Sustainability Sciences", "BS in Economics"], "Graduate programs": ["Master of Business Administration (MBA)", "MS in Management and Analytics", "MS in Economics", "MEng in Industrial Engineering and Systems Management", "MS in Computer and Information Science", "Master of Laws (LL.M.)", "MA in Human Rights and Social Justice", "MA in International Relations and Diplomacy", "Master of Public Affairs (MPA)", "MA in Education", "MA in Teaching English as a Foreign Language", "MA in Multiplatform Journalism", "Master of Public Health (MPH)"]};
function programOptions(selected){const values=Object.values(degreePrograms).flat();const legacy=selected&&!values.includes(selected)?`<option value="${h(selected)}" selected>${h(selected)} (previously entered)</option>`:'';return `<option value="">Select your AUA program</option>${legacy}`+Object.entries(degreePrograms).map(([section,names])=>`<optgroup label="${h(section)}">${names.map(name=>`<option value="${h(name)}" ${selected===name?'selected':''}>${h(name)}</option>`).join('')}</optgroup>`).join('');}
const ico={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',plus:'<path d="M12 5v14m-7-7h14"/>',close:'<path d="M5 5l14 14M19 5 5 19"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.6"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m14-14a4 4 0 1 1 0 8m6 6v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',book:'<path d="M12 7C9 4 5 4 2 5v14c3-1 7-1 10 2m0-14c3-3 7-3 10-2v14c-3-1-7-1-10 2m0-14v14"/>',coffee:'<path d="M4 8h14v6a7 7 0 0 1-14 0zm14 1h2a3 3 0 0 1 0 6h-2M2 22h18"/>',heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',trophy:'<path d="M7 3h10v8a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 16v5M8 21h8"/>',camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',shield:'<path d="M12 2 3 6v6c0 6 4.5 9 9 10 4.5-1 9-4 9-10V6z"/><path d="m8 12 3 3 5-6"/>',arrow:'<path d="m10 17 5-5-5-5"/>',back:'<path d="m15 18-6-6 6-6"/>',message:'<path d="M21 11a8 8 0 0 1-8 8H6l-4 3v-8a8 8 0 0 1 8-11h3a8 8 0 0 1 8 8z"/>',star:'<path d="m12 2 3.1 6.3L22 9.3l-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1z"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 13h4"/>',bookmark:'<path d="M5 3h14v19l-7-5-7 5z"/>',logout:'<path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5m4-4 5-5-5-5m5 5H9"/>',edit:'<path d="M15 5 19 9m-14 8-1 4 4-1L20 8a3 3 0 0 0-4-4z"/>',report:'<path d="M4 21V4m0 1h15l-3 5 3 5H4"/>',check:'<path d="m5 12 4 4L19 6"/>',trash:'<path d="M4 7h16M10 4h4M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10v1"/>'};
const icon=(name)=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ico[name]||ico.info}</svg>`;
const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
const near=(a,b)=>{if(a===b)return true;if(!a||!b||Math.abs(a.length-b.length)>1)return false;let i=0,j=0,err=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++err>1)return false;if(a.length> b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}return err+(a.length-i)+(b.length-j)<=1;};
const fuzzyIncludes=(text,query)=>{const q=norm(query);if(!q)return true;const source=norm(text);if(source.includes(q))return true;const words=source.split(' ').filter(Boolean);return q.split(' ').filter(Boolean).every(token=>words.some(word=>word.includes(token)||token.includes(word)||word.startsWith(token)||near(word,token)));};
const fmt=(time,options)=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Yerevan',...options}).format(new Date(time));
const dayparts=t=>({d:fmt(t,{day:'2-digit'}),m:fmt(t,{month:'short'}).toUpperCase(),day:fmt(t,{weekday:'short'}).toUpperCase()});
const dt=t=>fmt(t,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function momentMetaLine(m,{includeHidden=false}={}){const parts=[];if(includeHidden&&m.hidden)parts.push('<strong>Under review · Visible only to you</strong>');if(m.eventTitle)parts.push(h(m.eventTitle));const badge=verificationBadge(m);parts.push(displayName(m)+(badge?' '+badge:''));parts.push(h(fmt(m.createdAt,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})));return parts.join(' · ');}
function momentAlt(m){const suffix=m.caption||m.eventTitle||'';return `Campus moment${suffix?`: ${h(suffix)}`:''}`;}
const localInput=t=>{const a=new Date(t||Date.now()+86400000),pad=n=>String(n).padStart(2,'0');return `${a.getFullYear()}-${pad(a.getMonth()+1)}-${pad(a.getDate())}T${pad(a.getHours())}:${pad(a.getMinutes())}`;};
// Calendar input and quick-slot labels follow Armenian local time (UTC+04:00).
const auaParts=(when=Date.now())=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(when));return Object.fromEntries(parts.filter(v=>v.type!=='literal').map(v=>[v.type,v.value]));};
const auaLocalInput=(when)=>{const v=auaParts(when);return `${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}`;};
const auaToday=()=>auaLocalInput(Date.now()).slice(0,10);
const auaYearEnd=()=>auaToday().slice(0,4)+'-12-31';
const auaTimestamp=(day,time)=>Date.parse(`${day}T${time}:00+04:00`);
function quickStartOptions(selected){const current=Date.now(),first=Math.ceil((current+60000)/900000)*900000,last=current+24*3600000;const options=[];for(let slot=first;slot<=last;slot+=900000){const d=auaParts(slot);const date=`${d.year}-${d.month}-${d.day}`;const label=`${date===auaToday()?'Today':'Tomorrow'} · ${d.hour}:${d.minute}`;options.push({value:String(slot),label});}if(selected&&selected>=first-60000&&selected<=last&&!options.some(o=>Number(o.value)===selected)){const d=auaParts(selected);options.unshift({value:String(selected),label:`${d.year}-${d.month}-${d.day} · ${d.hour}:${d.minute}`});}return options;}
const initials=name=>String(name||'U').trim().split(/\s+/).slice(0,2).map(v=>v[0]||'').join('').toUpperCase();
const adminAccount=u=>Boolean(u?.moderator||u?.hostModerator);
const hasAdminScope=scope=>!!state.user?.adminOwner||!!state.user?.adminScopes?.includes(scope);
const verificationBadge=u=>adminAccount(u)?'<span class="staff-badge" title="FindAUA administrator">Admin</span>':'';
const displayName=u=>`<span class="${adminAccount(u)?'staff-name':''}">${h(u?.name||'Student')}</span>`;
const hostDisplay=e=>`${displayName({name:e.hostName,moderator:e.hostModerator})} ${verificationBadge({moderator:e.hostModerator,emailVerified:e.hostVerified})}`;

// Original lightweight badge art, based on the five visual references approved for FindAUA.
// The unlocked award stays permanently visible because eligibility uses bestStreak.
const milestoneInfo=[
 {days:10,name:'Rookie',asset:'rookie',className:'rookie'},
 {days:25,name:'Bronze',asset:'bronze',className:'bronze'},
 {days:50,name:'Silver',asset:'silver',className:'silver'},
 {days:75,name:'Diamond',asset:'diamond',className:'diamond'},
 {days:100,name:'True AUA Student',asset:'true-aua-student',className:'true-aua-student'}
];
function streakBadge(m,unlocked,compact=false){return `<span class="milestone-badge ${m.className} ${unlocked?'earned':'locked'} ${compact?'compact':''}" title="${m.days}-day streak: ${m.name}${unlocked?' earned':' locked'}" aria-label="${m.name} ${unlocked?'earned':'locked'}"><span class="milestone-gem" aria-hidden="true"><img src="/assets/badges/${m.asset}.svg" alt="" loading="lazy" decoding="async"/></span>${compact?`<span class="badge-name">${m.name}</span>`:`<strong>${m.name}</strong><small>${m.days} days</small>`}</span>`;}
function streakAwards(peak,compact=false){return `<div class="milestone-grid ${compact?'mini':''}">${milestoneInfo.filter(m=>!compact||peak>=m.days).map(m=>streakBadge(m,peak>=m.days,compact)).join('')}</div>`;}
const avatar=(u,small=false)=>{const url=u?.avatarUrl || (u?.avatarUpdatedAt&&u?.id?`/api/public/avatars/${encodeURIComponent(u.id)}?v=${encodeURIComponent(u.avatarUpdatedAt)}`:null);return `<span class="avatar ${small?'small':''} ${adminAccount(u)?'staff-avatar':''}">${url?`<img src="${h(url)}" alt="${h(u?.name||'User')} profile picture" loading="lazy"/>`:h(initials(u?.name))}</span>`;};
const trust=r=>r?.average!==null&&r?.average!==undefined?`★ <strong>${h(Number(r.average).toFixed(1))}/10</strong> <span class="muted">(${h(r.count)} ${r.count===1?'rating':'ratings'})</span>`:`<span class="muted">Not rated yet</span>`;
const hintTitle=(type)=>type==='Study'?'Study together':'Social & fun';
const eventLocations=['Library','Aquarium','Triangular Park','PAB','AUA Main','LAB','AUA Gym','Cafeteria','Student Union'];
const locationFilterOptions=()=>eventLocations.map(v=>`<option value="${h(v)}" ${state.placeFilter===v?'selected':''}>${h(v)}</option>`).join('');
const locationFields=e=>{const selected=eventLocations.includes(e?.location)?e.location:e?.location?'custom':'Library';return `<div class="form-field wide"><label>Where?</label><select class="field pretty-select-input" name="locationPreset" id="locationPreset" required><option value="custom" ${selected==='custom'?'selected':''}>Type yours...</option>${eventLocations.map(v=>`<option value="${h(v)}" ${selected===v?'selected':''}>${h(v)}</option>`).join('')}</select><input class="field location-custom-input" id="customLocation" name="customLocation" maxlength="120" minlength="2" placeholder="Enter your location" value="${h(selected==='custom'?(e?.location||''):'')}" ${selected==='custom'?'required':'hidden disabled'}/></div>`;};
function updateLocationCustom(){const select=document.getElementById('locationPreset'),input=document.getElementById('customLocation');if(!select||!input)return;const custom=select.value==='custom';input.hidden=!custom;input.disabled=!custom;input.required=custom;}

const bye=()=>toast('Signed out');
const discoverMatch=e=>{
 if(state.category==='Quick'?!e.quick:state.category!=='All'&&(e.quick||e.category!==state.category))return false;
 const text=[e.title,e.description,e.location,e.hostName,e.course,e.topic,e.difficulty,e.studyFormat,e.socialActivity].join(' ').toLowerCase();
 if(!fuzzyIncludes(text,state.search))return false;
 const date=new Date(e.startAt),local=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Yerevan',year:'numeric',month:'2-digit',day:'2-digit'});
 const today=local.format(new Date()),tomorrow=local.format(new Date(Date.now()+86400000)),scheduled=local.format(date);
 if(state.dateFilter==='today'&&!(e.scheduleDates?.includes(today))&&scheduled!==today)return false;
 if(state.dateFilter==='tomorrow'&&!(e.scheduleDates?.includes(tomorrow))&&scheduled!==tomorrow)return false;
 if(['week','thisweek','thismonth'].includes(state.dateFilter)){
  const upcoming=e.nextStartAt??e.startAt,now=Date.now(),localNow=new Date(now+4*3600000),day=localNow.getUTCDay();
  const bound=state.dateFilter==='week'?now+3*86400000:state.dateFilter==='thisweek'?now+(7-((day+6)%7))*86400000:Date.UTC(localNow.getUTCFullYear(),localNow.getUTCMonth()+1,1)-4*3600000;
  if((e.phase==='upcoming'&&(upcoming<now||upcoming>=bound))||(e.phase==='past'))return false;
 }
 if(state.joinFilter!=='any'&&e.joinPolicy!==state.joinFilter)return false;
 if(state.availableOnly&&e.capacity>0&&e.memberCount>=e.capacity)return false;
 if(state.placeFilter!=='any'&&e.location.trim().toLowerCase()!==state.placeFilter.toLowerCase())return false;
 return true;
};
function updateEventResults(){
 const results=document.querySelector('#eventResults');if(!results)return;
 const filtered=state.events.filter(discoverMatch);
 results.innerHTML=(filtered.length?filtered.map(e=>eventCard(e,true)).join(''):empty('No matching activities','Try adjusting the date, available spots, or search terms.'))+(state.eventNextOffset!==null?'<button class="btn outline load-more" data-action="more-events" aria-label="Show next 20 events">Show 20 more ↓</button>':'');

}
function eventFeedQuery(offset=0){const params=new URLSearchParams();params.set('limit',String(state.eventDisplayLimit));if(offset)params.set('offset',String(offset));if(state.category!=='All')params.set('category',state.category);if(state.search.trim())params.set('search',state.search.trim());if(state.dateFilter!=='any')params.set('date',state.dateFilter);if(state.placeFilter!=='any')params.set('place',state.placeFilter);if(state.availableOnly)params.set('available','1');if(state.joinFilter!=='any')params.set('join',state.joinFilter);const q=params.toString();return q?'?'+q:'';}
let feedRequestSequence=0;
async function reloadEventFeed(){
 const sequence=++feedRequestSequence, endpoint=state.user?'/events':'/public/events';
 const data=await api(endpoint+eventFeedQuery());
 if(sequence!==feedRequestSequence)return;
 state.events=data.events;state.eventNextOffset=data.nextOffset??null;
}
// A membership/bookmark change should not wait for seven unrelated endpoints.
// A failed secondary refresh must not turn a successful write into a false error.
async function refreshEventState(){
 const seq=++feedRequestSequence,query=eventFeedQuery();
 const results=await Promise.allSettled([
  api('/events'+query),api('/my-events'),api('/saved-events')
 ]);
 if(seq===feedRequestSequence&&results[0].status==='fulfilled'){state.events=results[0].value.events;state.eventNextOffset=results[0].value.nextOffset??null;}
 if(results[1].status==='fulfilled')state.myEvents=results[1].value.events;
 if(results[2].status==='fulfilled'){state.savedEvents=results[2].value.events;state.waitlistedEvents=results[2].value.waitlistedEvents||[];}
 if(results.some(r=>r.status==='rejected'))console.warn('A background event refresh will retry on the next page load.');
}
async function refreshMomentsFast(){
 try{const r=await api('/moments');state.moments=r.moments;state.momentNextOffset=r.nextOffset??null;state.winner=r.winner;state.streak=r.streak??state.streak;state.streakFrozen=!!r.streakFrozen;}
 catch(err){console.warn('Moments refresh was deferred:',err);}
}

async function api(path,options={}){const req={credentials:'same-origin',...options};if(options.body!==undefined && typeof options.body!=='string'){req.body=JSON.stringify(options.body);}if(req.body!==undefined)req.headers={'Content-Type':'application/json',...(options.headers||{})};let response;try{response=await fetch('/api'+path,req);}catch{throw new Error('Cannot connect to the server. Start FindAUA with Node.js.');}let data;try{data=await response.json();}catch{throw new Error('Unexpected server response.');}if(!response.ok){if(response.status===401&&state.user){state.user=null;render();}const error=new Error(data.error||'Request failed.');error.code=data.code;error.status=response.status;error.retryAfter=Number(response.headers.get('Retry-After')||data.retryAfter||0);throw error;}return data;}
function toast(message,error=false){const target=document.getElementById('toast');const el=document.createElement('div');el.className='toast'+(error?' error':'');el.textContent=message;target.append(el);setTimeout(()=>el.remove(),3800);}
async function action(fn){try{await fn();}catch(e){toast(e.message||'Something went wrong.',true);}}
async function refresh(){const [e,m,my,ratings,saved,notices,blocks]=await Promise.all([api('/events'+eventFeedQuery()),api('/moments'),api('/my-events'),api('/rateable'),api('/saved-events'),api('/notifications'),api('/blocks')]);state.events=e.events;state.moments=m.moments;state.eventNextOffset=e.nextOffset??null;state.momentNextOffset=m.nextOffset??null;state.winner=m.winner;state.currentDay=m.currentDay;state.streak=m.streak??state.user?.streak??0;state.streakFrozen=!!m.streakFrozen;state.myEvents=my.events;state.rateable=ratings.sessions;state.savedEvents=saved.events;state.waitlistedEvents=saved.waitlistedEvents||[];state.notifications=notices.items;state.unread=notices.unread;state.blocks=blocks.users;}
async function refreshPublic(){const [e,m]=await Promise.all([api('/public/events'+eventFeedQuery()),api('/public/moments')]);state.events=e.events;state.moments=m.moments;state.eventNextOffset=e.nextOffset??null;state.momentNextOffset=m.nextOffset??null;state.winner=m.winner;state.currentDay=m.currentDay;state.streak=0;state.streakFrozen=false;state.savedEvents=[];state.waitlistedEvents=[];state.myEvents=[];state.notifications=[];state.unread=0;state.blocks=[];state.rateable=[];}

// Server-Sent Events keep every open browser synchronized. The stream contains
// invalidation topics only; all real data is re-fetched through existing APIs.
let liveSource=null, liveTopicsPending=new Set(), liveDebounce=null, liveRefreshRunning=false, lastLiveSignal=Date.now(), liveConnectedOnce=false;
function connectLiveUpdates(){
 if(typeof EventSource==='undefined'||liveSource)return;
 try{
   liveSource=new EventSource('/api/live');
   liveSource.addEventListener('ready',()=>{lastLiveSignal=Date.now();if(liveConnectedOnce)scheduleLiveRefresh(['events','moments','notifications','giveaway']);else liveConnectedOnce=true;});
   liveSource.addEventListener('heartbeat',()=>{lastLiveSignal=Date.now();});
   liveSource.addEventListener('update',event=>{
     try{lastLiveSignal=Date.now();const msg=JSON.parse(event.data);if(Array.isArray(msg.topics))scheduleLiveRefresh(msg.topics);}
     catch(error){console.warn('Live update ignored:',error);}
   });
   // EventSource automatically reconnects if the connection drops.
   liveSource.onerror=()=>{lastLiveSignal=0;};
 }catch(error){liveSource=null;console.warn('Live updates unavailable; timed refresh remains active.',error);}
}
function restartLiveUpdates(){if(liveSource){liveSource.close();liveSource=null;}liveConnectedOnce=false;lastLiveSignal=Date.now();connectLiveUpdates();}
function scheduleLiveRefresh(topics){
 for(const topic of topics)if(['events','moments','chat','notifications','giveaway','profiles','admin'].includes(topic))liveTopicsPending.add(topic);
 if(document.visibilityState==='hidden'||liveDebounce!==null)return;
 liveDebounce=setTimeout(()=>{liveDebounce=null;flushLiveRefresh();},200);
}
function updateLiveDiscoverExtras(updateMoment,updateGiveaway){
 const aside=document.querySelector('.side-column'),hero=document.querySelector('.hero');
 if(updateMoment&&aside){
   const old=aside.querySelector('.moment-card');
   if(old){const template=document.createElement('template');template.innerHTML=momentOfDayCard();const next=template.content.firstElementChild;if(next)old.replaceWith(next);}
 }
 if(updateGiveaway&&hero){
   const old=hero.querySelector('.giveaway-button');
   if(old){const template=document.createElement('template');template.innerHTML=giveawayButton();const next=template.content.firstElementChild;if(next)old.replaceWith(next);}
 }
}
// Live like updates change only counters. Keep the gallery DOM and decoded photos intact.
// Fall back to a complete render when content, ownership, visibility or day changes.
function patchMomentLikes(previous,current,previousDay,previousStreak){
 const grid=document.querySelector('.moments-grid');
 if(!grid||previousDay!==state.currentDay||previousStreak!==state.streak||previous.length!==current.length)return false;
 for(let i=0;i<current.length;i++){
   const a=previous[i],b=current[i];
   if(!a||!b||['id','image','caption','eventTitle','createdAt','day','hidden','userId','name','moderator','emailVerified'].some(key=>a[key]!==b[key]))return false;
 }
 const buttons=new Map([...grid.querySelectorAll('.liker[data-id]')].map(b=>[b.dataset.id,b]));
 if(buttons.size!==current.length)return false;
 for(const moment of current){
   const button=buttons.get(moment.id),count=button?.querySelector('.like-count');
   if(!count)return false;
   if(count.textContent!==String(moment.likes))count.textContent=String(moment.likes);
   button.classList.toggle('liked',!!moment.liked);
   button.disabled=!!moment.hidden;
 }
 return true;
}
function refreshBellCount(){
 const el=document.querySelector('.notice-button');if(!el)return;
 el.setAttribute('aria-label',`Notifications (${state.unread} unread)`);
 el.innerHTML=`${icon('bell')} ${state.unread?`<span class="notice-count">${state.unread}</span>`:''}`;
}
async function flushLiveRefresh(){
 if(liveRefreshRunning||document.visibilityState==='hidden')return;
 if(!liveTopicsPending.size)return;
 liveRefreshRunning=true;
 const topics=new Set(liveTopicsPending);liveTopicsPending.clear();
 let changedEvents=false,changedMoments=false,changedGiveaway=false;
 const previousMoments=state.moments,previousMomentDay=state.currentDay,previousStreak=state.streak;
 try{
   const tasks=[];
   if(topics.has('events')||topics.has('profiles'))tasks.push((async()=>{
     if(state.user)await refreshEventState();else await reloadEventFeed();
     changedEvents=true;
   })());
   if(topics.has('moments')||topics.has('profiles'))tasks.push((async()=>{
     const r=await api(state.user?'/moments':'/public/moments');
     state.moments=r.moments;state.momentNextOffset=r.nextOffset??null;state.winner=r.winner;
     state.currentDay=r.currentDay||state.currentDay;
     if(state.user){state.streak=r.streak??state.streak;state.streakFrozen=!!r.streakFrozen;}
     changedMoments=true;
   })());
   if(state.user&&(topics.has('notifications')||topics.has('events')||topics.has('chat')||topics.has('moments'))){
     tasks.push((async()=>{const notices=await api('/notifications');state.notifications=notices.items;state.unread=notices.unread;refreshBellCount();})());
   }
   if(topics.has('giveaway'))tasks.push((async()=>{await refreshGiveaway();changedGiveaway=true;})());
   const completed=await Promise.allSettled(tasks);
   if(completed.some(r=>r.status==='rejected'))console.warn('Some live updates will retry on the next server event or periodic refresh.');
   // Never destroy an active edit form, upload dialog, or chat input.
   if(!state.modal&&!(state.guestView==='auth'&&!state.user)){
     if(state.view==='discover'){
       if(changedEvents)updateEventResults();
       if(changedMoments||changedGiveaway)updateLiveDiscoverExtras(changedMoments,changedGiveaway);
     }else if(changedMoments&&state.view==='moments'){if(!patchMomentLikes(previousMoments,state.moments,previousMomentDay,previousStreak))render();}
     else if(changedEvents&&state.view==='activities')render();
     else if(topics.has('admin')&&state.view==='moderation'&&state.user)loadModeration();
   }
   if(topics.has('chat')&&state.user&&state.selectedEvent?.id&&document.getElementById('chatMessages')){
     await loadChat(state.selectedEvent.id,{quiet:true});
   }
 }finally{
   liveRefreshRunning=false;
   if(liveTopicsPending.size&&!liveDebounce&&document.visibilityState!=='hidden'){
     liveDebounce=setTimeout(()=>{liveDebounce=null;flushLiveRefresh();},250);
   }
 }
}

async function moreEvents(){if(state.eventNextOffset===null)return;const suffix=state.user?'/events':'/public/events';const result=await api(suffix+eventFeedQuery(state.eventNextOffset));const known=new Set(state.events.map(e=>e.id));state.events.push(...result.events.filter(e=>!known.has(e.id)));state.eventNextOffset=result.nextOffset??null;render();}
async function moreMoments(){if(state.momentNextOffset===null)return;const suffix=state.user?'/moments':'/public/moments';const result=await api(suffix+'?offset='+state.momentNextOffset);const known=new Set(state.moments.map(m=>m.id));state.moments.push(...result.moments.filter(m=>!known.has(m.id)));state.momentNextOffset=result.nextOffset??null;render();}
async function start(){try{const [v]=await Promise.all([api('/session'),refreshGiveaway()]);state.user=v.user;state.streak=v.user?.streak||0;state.streakFrozen=!!v.user?.streakFrozen;state.moderator=!!v.user?.moderator;if(state.user)await refresh();else await refreshPublic();
  try{const saved=JSON.parse(sessionStorage.getItem('findaua-ui')||'null');if(saved&&['discover','moments','activities','profile','moderation'].includes(saved.view)&&(!['activities','profile','moderation'].includes(saved.view)||state.user))state.view=saved.view;
     render();if(saved?.form && state.user){const draft=JSON.parse(sessionStorage.getItem('findaua-form')||'null');showEventForm(null,!!draft?.quick);if(draft?.draft){for(const [name,value] of Object.entries(draft.draft)){const el=document.getElementById('eventForm')?.elements.namedItem(name);if(el&&typeof value==='string'){if(el.type==='checkbox')el.checked=value==='on';else el.value=value;}}syncDraftFormControls();updateDayRepeat();updateLocationCustom();}}
   }catch{render();}
   connectLiveUpdates();
  }catch(e){app.innerHTML=`<div class="loading-page">${h(e.message)}<button class="btn primary" data-action="reload">Retry</button></div>`;}}
function syncDraftFormControls(){
 const form=document.getElementById('eventForm');if(!form)return;
 const date=form.elements.namedItem('startDate')?.value,dateDisplay=document.getElementById('startDateDisplay');
 if(date&&dateDisplay)dateDisplay.textContent=displayPickerDay(date);
 for(const field of ['startTime','endTime']){const value=form.elements.namedItem(field)?.value,display=document.getElementById(field+'Display');if(value&&display)display.textContent=value;}
 const quickValue=Number(form.elements.namedItem('quickStart')?.value||0),quickDisplay=document.getElementById('quickStartDisplay');
 if(quickDisplay&&quickValue)quickDisplay.textContent=quickStartLabel(quickValue);
 for(const select of form.querySelectorAll('select')){const wrapper=select.closest('.pretty-select');if(wrapper)syncPrettySelect(wrapper,select);}
 const size=form.querySelector('input[name="sizeType"]:checked')?.value,capacity=document.getElementById('capacityInput');if(capacity)capacity.hidden=size!=='limited';
}
function saveFormDraft(){try{const form=document.getElementById('eventForm');if(!form)return;const draft={};for(const el of form.elements){if(el.name&&el.type!=='file'){draft[el.name]=el.type==='checkbox'?(el.checked?'on':'off'):el.value;}}sessionStorage.setItem('findaua-form',JSON.stringify({quick:form.elements.namedItem('quick')?.value==='true',draft}));}catch{}}
function saveUiLocation(){try{sessionStorage.setItem('findaua-ui',JSON.stringify({view:state.view,guestView:state.guestView,form:!!document.getElementById('eventForm'),quick:document.getElementById('eventForm')?.elements.namedItem('quick')?.value==='true'}));}catch{}}
function nav(key){if(!state.user&&!['discover','moments'].includes(key)){openSignIn();return;}if(!state.user)state.guestView='feed';state.view=key;state.modal=null;state.profileTarget=null;render();saveUiLocation();window.scrollTo(0,0);}
function openSignIn(mode='login'){state.guestView='auth';state.authMode=mode;state.modal=null;render();window.scrollTo(0,0);}
function brand(){return `<button type="button" class="brand brand-home" data-nav="discover" title="Go to Discover" aria-label="FindAUA · Discover"><img class="mascot-logo" src="/assets/bear-head.png" alt="FindAUA bear mascot"/><div><div class="brand-name">FindAUA</div><div class="brand-sub">Students together, in one place.</div></div></button>`;}
// The countdown is shared across everyone and anchored to the server's
// persisted end time. Only the display ticks locally; the deadline never moves.
function giveawayNow(){return Date.now()+(state.giveaway?Number(state.giveaway.serverNow)-Number(state.giveaway.receivedAt||state.giveaway.serverNow):0);}
function giveawayRemaining(){return state.giveaway?Math.min(400*3600000,Math.max(0,Number(state.giveaway.endAt)-giveawayNow())):400*3600000;}
function giveawayTimeText(){const seconds=Math.floor(giveawayRemaining()/1000);return `${String(Math.floor(seconds/3600)).padStart(3,'0')}:${String(Math.floor(seconds%3600/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;}
function giveawayButton(){const expired=state.giveaway&&giveawayRemaining()===0;return `<button type="button" class="giveaway-button" data-action="giveaway" aria-label="Giveaway details, ${expired?'giveaway finished':giveawayTimeText()+' remaining'}" title="FindAUA giveaway"><span class="giveaway-button-top"><span aria-hidden="true">✦</span> Giveaway</span><span class="giveaway-clock" data-giveaway-countdown>${state.giveaway?giveawayTimeText():'400:00:00'}</span></button>`;}
async function refreshGiveaway(){try{const info=await api('/public/giveaway');state.giveaway={...info,receivedAt:Date.now()};}catch{state.giveaway=null;}}
function tickGiveaway(){document.querySelectorAll('[data-giveaway-countdown]').forEach(el=>{el.textContent=giveawayTimeText();});}
function showGiveaway(){
 const g=state.giveaway, expired=g&&giveawayNow()>=g.endAt, future=g&&giveawayNow()<g.startAt, full=g&&g.entries>=g.capacity;
 const unverified=!!state.user&&!state.user.emailVerified;
 let status='';
 if(g?.entered)status='You are participating in the giveaway!';
 else if(unverified)status='you need to be verified first to enter';
 else if(!state.user)status='Sign up and verify your AUA email to participate.';
 else if(expired)status='The giveaway has ended.';
 else if(future)status='Participation opens November 2 at 1:00 PM.';
 else if(full)status='All 200 participant spots have been filled.';
 else status='Your email is verified. Press Participate to enter the giveaway.';
 const showJoin=!!state.user&&g?.eligible&&!g.entered&&!expired;
 modal('Giveaway details','',`<div class="giveaway-dialog"><div class="giveaway-big-countdown" data-giveaway-countdown>${giveawayTimeText()}</div><p>Verify your AUA student email, then press <strong>Participate</strong> to enter. The first 200 students to join have a chance to win prizes. </p><p class="giveaway-terms ${unverified?'giveaway-error':''}" role="status">${h(status)}</p>${g&&state.user?.emailVerified?`<small>${g.entries} of ${g.capacity} participant spots filled.</small>`:''}${showJoin?`<button class="btn primary giveaway-join" type="button" data-action="giveaway-join" ${future||full?'disabled title="Participation unavailable until the giveaway opens or capacity remains."':''}>Participate</button>`:!state.user&&!expired?`<button class="btn primary" type="button" data-action="open-register">Create an account</button>`:unverified?`<button class="btn primary" type="button" data-nav="profile">Verify email in Profile</button>`:''}</div>`);
}

function header(){const tabs=[['discover','home','Discover'],['moments','image','Campus Moments'],['activities','calendar','My Activities']];return `<header class="main-header">${brand()}<nav class="header-nav" aria-label="Main navigation">${tabs.map(([key,i,label])=>`<button data-nav="${key}" class="nav-btn ${state.view===key?'active':''}">${icon(i)}${label}</button>`).join('')}<button data-nav="profile" class="nav-btn ${state.view==='profile'?'active':''}">${icon('user')}Profile</button></nav><div class="user-menu"><button class="notice-button" data-action="notifications" title="Notifications" aria-label="Notifications (${state.unread} unread)">${icon('bell')} ${state.unread?`<span class="notice-count">${state.unread}</span>`:''}</button><button class="header-user" data-nav="profile" aria-label="Your profile">${avatar(state.user)}</button></div></header>`;}
function guestHeader(){return `<header class="main-header guest-header">${brand()}<nav class="header-nav" aria-label="Main navigation"><button data-nav="discover" class="nav-btn ${state.view==='discover'?'active':''}">${icon('home')} Discover</button><button data-nav="moments" class="nav-btn ${state.view==='moments'?'active':''}">${icon('image')} Campus Moments</button><button data-nav="activities" class="nav-btn">${icon('calendar')} My Activities</button></nav><div class="user-menu"><button type="button" class="btn primary guest-signin" data-action="open-auth">${icon('user')} Sign in</button></div></header>`;}
function auth(){
 const mode=state.authMode,register=mode==='register',recover=mode==='recover',reset=mode==='reset',otp=mode==='otp';
 const titles={login:'Welcome back',register:'Join FindAUA',recover:'Recover your account',reset:'Choose a new password',otp:'Confirm sign-in'};
 const intro={login:'Sign in and see what your classmates are planning.',register:'',recover:'Request a password-reset code for your AUA email.',reset:'Enter the emailed reset code and your new password.',otp:'Enter the six-digit code from your authenticator app.'};
 const emailField=`<div class="form-field"><label for="authEmail">AUA student email</label><input class="field" id="authEmail" name="email" type="email" pattern="${register?'[A-Za-z][A-Za-z0-9]*_[A-Za-z][A-Za-z0-9]*@edu\\.aua\\.am':'[A-Za-z0-9][A-Za-z0-9._+\\-]*@edu\\.aua\\.am'}" title="${register?'Use name_surname@edu.aua.am':'Use your @edu.aua.am email'}" placeholder="Name_Surname@edu.aua.am" value="${h(state.authEmail||'')}" required autocomplete="email"/></div>`;
 const passwordField=(label='Password',minimum=8)=>`<div class="form-field"><label for="authPassword">${label}</label><input class="field" id="authPassword" name="password" type="password" required minlength="${minimum}" maxlength="128" autocomplete="${register||reset?'new-password':'current-password'}" placeholder="${minimum===12?'At least 12 characters':'Your password'}"/></div>`;
 const codeField=`<div class="form-field"><label for="authCode">Eight-digit email code</label><input class="field" id="authCode" name="code" inputmode="numeric" pattern="[0-9]{8}" minlength="8" maxlength="8" required autocomplete="one-time-code" placeholder="00000000"/></div>`;
 const form=mode==='login'?emailField+passwordField():
  register?`<div class="form-field"><label for="authName">Your name</label><input class="field" id="authName" name="name" placeholder="First and last name" required minlength="2" maxlength="70" autocomplete="name"/></div>`+emailField+passwordField():
  recover?emailField:otp?`<div class="form-field"><label for="authOtp">Authenticator code</label><input class="field" id="authOtp" name="otp" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required autocomplete="one-time-code" placeholder="000000"/></div>`:emailField+codeField+passwordField('New password',12);
 return `<div class="auth-screen"><section class="auth-visual">${brand()}<h1>Find your people.<br>Make plans.<br><span style="color:#a9d2f1">Make memories.</span></h1><p>Study together, meet new friends, and explore campus life. A community created for AUA students.</p><div class="auth-points"><span class="auth-point">${icon('book')} Study sessions</span><span class="auth-point">${icon('users')} Social meetups</span><span class="auth-point">${icon('camera')} Campus moments</span></div></section><section class="auth-side"><button type="button" class="auth-back" data-action="back-home">${icon('back')} Back to homepage</button><div class="auth-card"><h2>${titles[mode]||titles.login}</h2>${intro[mode]?`<p>${intro[mode]}</p>`:``}<form id="authForm">${form}<button class="btn primary block" type="submit">${({login:'Sign in',register:'Create account',recover:'Send recovery code',reset:'Reset password',otp:'Complete sign-in'})[mode]} ${icon('arrow')}</button></form><div class="auth-switch">${register?'Already have an account?':'New to FindAUA?'} <button data-action="toggle-auth">${register?'Sign in':'Create an account'}</button>${mode==='login'?`<div style="margin-top:12px"><button data-action="forgot-password">Forgot password?</button></div>`:''}${recover||reset||otp?`<div style="margin-top:12px"><button data-action="return-signin">Back to sign in</button></div>`:''}</div><div class="auth-disclaimer">FindAUA protects your data. Your personal information is kept <strong>confidential</strong> and is <strong>never</strong> sold to third parties.</div></div></section></div>`;
}
function eventScheduleText(e){
 if(e.quick)return dt(e.startAt); // Quick Meetup duration is an internal default.
 if(e.dailyRepeat){const days=e.scheduleDates||[];const names=days.length<=5?days.map(d=>fmt(auaTimestamp(d,'12:00'),{month:'short',day:'numeric'})).join(', '):`${days.length} selected days (${days[0]} – ${days.at(-1)})`;return `${names} · ${fmt(e.startAt,{hour:'2-digit',minute:'2-digit',hour12:false})}–${fmt(e.endAt,{hour:'2-digit',minute:'2-digit',hour12:false})}`;}
 return `${dt(e.startAt)} – ${fmt(e.endAt,{hour:'numeric',minute:'2-digit'})}`;
}
// Capacity is calculated by the API from currently joined members.
// No FULL badge on unlimited, cancelled or finished events.
function eventIsFull(e){return e.status==='active'&&e.endAt>Date.now()&&Number(e.capacity)>0&&Number(e.memberCount)>=Number(e.capacity);}
function fullTag(e){return eventIsFull(e)?'<span class="event-full-badge" aria-label="Event full">FULL</span>':'';}
// Keep the FULL badge beside the title's final characters when it wraps.
function eventTitleWithFull(e){const title=(e.quick?'⚡ ':'')+String(e.title||'');const badge=fullTag(e);if(!badge)return h(title);const chars=Array.from(title);const tail=chars.splice(-Math.min(5,chars.length)).join('');return h(chars.join(''))+`<span class="event-title-tail">${h(tail)} ${badge}</span>`;}
function activityStatusTags(e,kind=null){const waitlisted=kind==='waitlist';const saved=e.saved===true;if(!waitlisted&&!saved)return '';return `<div class="saved-waitlist-tags">${waitlisted?'<span class="saved-waitlist-label is-waitlisted">WAITLISTED</span>':''}${saved?'<span class="saved-waitlist-label is-saved">SAVED</span>':''}</div>`;}
function eventCard(e,browse=false,statusKind=null){const phase=e.phase||'upcoming',locked=browse&&(phase==='ended'||phase==='past'),inProgress=phase==='in-progress';
 const day=dayparts(e.displayStartAt||e.nextStartAt||e.startAt),mine=e.state==='joined',joinable=e.canJoin,full=eventIsFull(e);
 const actionLabel=locked?'Ended':inProgress?'In Progress':!state.user?'Join':mine?'Joined':e.requested?'Requested':e.waitlisted?'Waitlisted':joinable?(e.joinPolicy==='closed'?'Request to join':full?'Waitlist':'Join'):e.state==='removed'?'Removed':(e.nextStartAt??e.startAt)<=Date.now()?'Started':'Details';
 const action=locked?`<span class="event-phase ${phase}" aria-label="${actionLabel}">${actionLabel}</span>`:`<button class="btn ${inProgress||mine||e.requested||e.waitlisted?'soft':'primary'} tiny" data-action="${inProgress?'details':!state.user?'open-auth':mine||!joinable||e.requested||e.waitlisted?'details':'join'}" data-id="${h(e.id)}">${actionLabel}</button>`;
 return `<article class="event-card ${e.quick?'is-quick':''} ${locked?'event-locked':''}"><div class="date-chip"><b>${day.d}</b><span>${day.m}</span><small>${day.day}</small></div><div class="event-info"><div class="event-title">${locked?`<span>${eventTitleWithFull(e)}</span>`:`<button data-action="details" data-id="${h(e.id)}">${eventTitleWithFull(e)}</button>`}</div>${activityStatusTags(e,statusKind)}<div class="event-meta"><span class="event-kind">${e.quick?'Quick meetup':h(e.category)}</span><span>${icon('clock')} ${h(e.dailyRepeat?eventScheduleText(e):fmt(e.startAt,{weekday:'short',hour:'numeric',minute:'2-digit'}))}</span><span>${icon('pin')} ${h(e.location)}</span><span>Host: ${hostDisplay(e)}</span>${!e.quick&&e.category==='Study'&&e.studyFormat?`<span>${h(e.studyFormat)}</span>`:''}</div></div><div class="event-action"><span class="count">${icon('users')} ${e.memberCount}${e.capacity?' / '+e.capacity:''} going${e.waitCount?' · '+e.waitCount+' waiting':''}</span>${locked||e.endAt<=Date.now()?'':`<button class="event-save ${e.saved?'on':''}" data-action="save-event" data-id="${h(e.id)}" title="${e.saved?'Remove bookmark':'Save event'}" aria-label="${e.saved?'Remove bookmark':'Save event'}">${icon('bookmark')}</button>`}${action}</div></article>`;
}
// Render the featured photo independently: live updates must not rebuild every event card.
function momentOfDayCard(){return `<div class="panel moment-card"><div class="moment-head"><h3>${icon('trophy')} Moment of the Day</h3></div>${state.winner?`<img class="moment-photo" src="${state.winner.image}" alt="Featured student moment"/>${state.winner.caption?`<div class="moment-title">${h(state.winner.caption)}</div>`:''}<div class="moment-caption">${state.winner.eventTitle?`${h(state.winner.eventTitle)} · `:''}${displayName(state.winner)} ${verificationBadge(state.winner)}</div><div class="moment-foot"><span>${icon('heart')} ${state.winner.likes} likes</span><button data-nav="moments" class="btn text">View moments ${icon('arrow')}</button></div>`:`<div class="moment-photo empty"><span class="big">📸</span><strong>No winning moment yet</strong><span>Capture a moment from campus and share it with AUA!</span></div><div class="moment-title">Tomorrow's featured moment could be yours.</div><div class="moment-caption">Students choose the winner with daily likes.</div><div class="moment-foot"><span>${icon('heart')} Daily voting closes at midnight</span><button class="btn text" data-nav="moments">View gallery ${icon('arrow')}</button></div>`}</div>`;}
function discover(){const filtered=state.events.filter(discoverMatch);return `<section class="hero"><div class="hero-copy"><h1>Students together, in one place.</h1><p>Meet new people, study together, join events, and make the most of your AUA experience.</p></div><div class="hero-actions"><button class="btn primary hero-create" data-action="create">${icon('plus')} Create Event</button><button class="btn outline quick-create" data-action="quick-create">⚡ Anyone free?</button></div><img class="hero-mascot" src="/assets/bear-guide.png" alt="FindAUA bear welcoming students"/></section><div class="layout"><section><div class="section-head"><h2>Upcoming events</h2></div><div class="filters"><div class="searchbox">${icon('search')}<input type="search" id="eventSearch" placeholder="Search classes, activities, locations..." value="${h(state.search)}" aria-label="Search events"/></div><div class="filter-tabs" role="group" aria-label="Event category">${['All','Study','Social','Quick'].map(t=>`<button class="tab ${t===state.category?'active':''} ${t==='Quick'?'tab-quick':''}" data-category="${t}">${t==='Quick'?'⚡ Quick':t}</button>`).join('')}</div></div><div class="discover-extras" aria-label="Narrow down activities"><label class="mini-filter">When<select id="dateFilter" class="filter-select pretty-select-input" aria-label="Event date"><option value="any" ${state.dateFilter==='any'?'selected':''}>Any date</option><option value="today" ${state.dateFilter==='today'?'selected':''}>Today</option><option value="tomorrow" ${state.dateFilter==='tomorrow'?'selected':''}>Tomorrow</option><option value="week" ${state.dateFilter==='week'?'selected':''}>Next 3 days</option><option value="thisweek" ${state.dateFilter==='thisweek'?'selected':''}>This week</option><option value="thismonth" ${state.dateFilter==='thismonth'?'selected':''}>This month</option></select></label><label class="mini-filter">Where<select id="placeFilter" class="filter-select pretty-select-input" aria-label="Event location"><option value="any" ${state.placeFilter==='any'?'selected':''}>Any location</option>${locationFilterOptions()}</select></label><label class="mini-filter">Additional<select id="additionalFilter" class="filter-select pretty-select-input" aria-label="Additional filters"><option value="any" ${!state.availableOnly&&state.joinFilter==='any'?'selected':''}>All events</option><option value="available" ${state.availableOnly?'selected':''}>Available places only</option><option value="closed" ${state.joinFilter==='closed'?'selected':''}>Request to join only</option><option value="open" ${state.joinFilter==='open'?'selected':''}>Open join only</option></select></label></div><div id="eventResults" class="event-list">${filtered.length?filtered.map(e=>eventCard(e,true)).join(''):empty('No activities found',state.search?'Try another search or category.':'Be the first to create a study session or social event.',true)}${state.eventNextOffset!==null?'<button class="btn outline load-more" data-action="more-events" aria-label="Show next 20 events">Show 20 more ↓</button>':''}</div></section><aside class="side-column">${momentOfDayCard()}<div class="soft-callout"><div class="callout-icon">${icon('camera')}</div><div class="soft-callout-copy"><strong>Had a fun session?</strong><small>Share a campus moment.</small></div><button data-action="post-photo" class="btn outline tiny">Post photo</button></div><a class="aua-hub-partner" href="https://auahub.am/" target="_blank" rel="noopener noreferrer" aria-label="Visit AUA Hub, FindAUA partner website"><span class="aua-hub-icon" aria-hidden="true"><span>A</span></span><span class="aua-hub-copy"><span class="aua-hub-eyebrow">🤝 Partner platform</span><strong>AUA Hub</strong><small>Everything for AUA in one place.</small><span class="aua-hub-url">auahub.am ↗</span></span></a></aside></div>`;}
function empty(title,txt,create=false){return `<div class="empty-state"><span class="big">${create?'🗓️':'✨'}</span><h3>${h(title)}</h3><p>${h(txt)}</p>${create?'<button class="btn primary" data-action="create">'+icon('plus')+' Create Event</button>':''}</div>`;}
function activities(){const upcoming=state.myEvents.filter(e=>e.endAt>Date.now()&&e.status==='active').sort((a,b)=>a.startAt-b.startAt),past=state.myEvents.filter(e=>e.endAt<=Date.now()&&e.endAt>Date.now()-30*86400000&&e.status==='active').sort((a,b)=>b.endAt-a.endAt);const waiting=state.waitlistedEvents.filter(e=>e.status==='active'&&e.endAt>Date.now());
 const waitingIds=new Set(waiting.map(e=>e.id));
 const saved=state.savedEvents.filter(e=>!waitingIds.has(e.id));
 return `<div class="page-wrap"><div class="subheading"><div><h1 class="page-title">My Activities</h1><p class="hint">Your sessions, plans, and memories.</p></div><button class="btn primary" data-action="create">${icon('plus')} Create Event</button></div><div class="section-head"><h2>Upcoming & joined</h2></div><div class="activity-list">${upcoming.length?upcoming.map(eventCard).join(''):empty('No events joined yet','Explore activities to meet other students.')}</div><div class="section-head" style="margin-top:31px"><h2>Saved &amp; Waitlist</h2><span class="hint">${saved.length} saved · ${waiting.length} waitlisted</span></div><div class="saved-waitlist-section"><div class="section-head saved-waitlist-subhead"><h3>Saved events</h3><span class="hint">${saved.length} saved</span></div><div class="activity-list">${saved.length?saved.map(e=>eventCard(e,false,'saved')).join(''):empty('Nothing saved yet','Bookmark interesting sessions from Discover to see them here.')}</div><div class="section-head saved-waitlist-subhead"><h3>Waitlisted events</h3><span class="hint">${waiting.length} waiting</span></div><div class="activity-list">${waiting.length?waiting.map(e=>eventCard(e,false,'waitlist')).join(''):empty('No waitlisted events','When you join the waitlist for a full event, it appears here.')}</div></div><div class="section-head" style="margin-top:31px"><h2>Past activities</h2><span class="hint">${past.length} activities</span></div><p class="hint past-retention-note">Completed activities are available for 30 days after they end, then automatically disappear from this list.</p><div class="activity-list">${past.length?past.map(e=>`<article class="event-card"><div class="date-chip"><b>${dayparts(e.startAt).d}</b><span>${dayparts(e.startAt).m}</span></div><div class="event-info"><span class="pill ${e.category==='Social'?'social':''}">${e.quick?'⚡ Quick meetup':h(e.category)} · Completed</span><div class="event-title"><button data-action="details" data-id="${h(e.id)}">${h(e.title)}</button></div><div class="event-meta">${icon('pin')} ${h(e.location)}</div></div><button class="btn outline tiny" data-action="details" data-id="${e.id}">Details</button></article>`).join(''):empty('No past activities yet','Your past events will appear here.')}</div></div>`;}
function moments(){const hasMoments=state.moments.length>0;return `<div class="page-wrap"><div class="subheading"><div><div class="moments-title-row"><h1 class="page-title">Campus Moments</h1>${state.user?`<button class="streak-button" type="button" data-action="view-streak" title="${state.streakFrozen?'Weekend freeze: streak paused, uploads still allowed':state.streak+' day photo streak'}" aria-label="Photo posting streak: ${state.streak} days${state.streakFrozen?' (weekend frozen)':''}" ${state.streakFrozen?'data-frozen="true"':''}><span class="streak-flame" aria-hidden="true">${state.streakFrozen?'<img src="/assets/weekend-freeze-streak.png" alt="" loading="lazy" decoding="async"/>':'🔥'}</span><span class="streak-count">${state.streak}</span></button>`:``}</div><p class="hint">Same people. Different stories. Share yours.</p></div>${hasMoments?`<button class="btn primary" data-action="post-photo">${icon('camera')} Post a photo</button>`:''}</div>${!state.user?`<div class="privacy-note moment-note" style="margin:0 0 20px">${icon('info')} <div>Sign in to like or share a campus moment.</div></div>`:''}${hasMoments?`<div class="moments-grid">${state.moments.map(m=>`<article class="panel photo-card"><div class="photo-media"><img loading="lazy" decoding="async" src="${m.image}" alt="${momentAlt(m)}"/></div><div class="photo-body">${m.caption?`<p class="photo-caption">${h(m.caption)}</p>`:''}<div class="photo-meta">${momentMetaLine(m,{includeHidden:true})}</div><div class="photo-actions">${state.moderator?`<button class="btn danger tiny" data-action="admin-remove-photo" data-id="${h(m.id)}">Remove photo</button>`:''}<button data-action="like" data-id="${m.id}" class="liker ${m.liked?'liked':''}" ${m.hidden?'disabled title="Photo is under review"':''}>${icon('heart')} <span class="like-count">${m.likes}</span></button>${state.user&&m.userId===state.user.id?`<button class="btn danger tiny" data-action="delete-moment" data-id="${h(m.id)}">${icon('trash')} Delete</button>`:state.user?`<button class="btn text tiny" data-action="report-moment" data-id="${h(m.id)}">Report</button>`:''}</div></div></article>`).join('')}</div>`:`${empty('No campus moments yet','Your campus memories will appear here.')}<div style="display:flex;justify-content:center;margin-top:18px"><button class="btn primary" data-action="post-photo">${icon('camera')} Post a photo</button></div>`}${state.momentNextOffset!==null?'<button class="btn outline load-more" data-action="more-moments">Load more photos</button>':''}</div>`;}
function ratingCenter(){const groups=state.rateable||[];return `<section class="panel rating-center"><div class="rating-center-head"><div><h2>People you can rate this week</h2><p>Your feedback is anonymous to other students. You can rate people from a completed shared session during the past 7 days.</p></div></div>${groups.length?groups.map(group=>`<div class="rating-session"><div class="rating-event"><strong>${h(group.title)}</strong><small>${h(fmt(group.endAt,{month:'short',day:'numeric',year:'numeric'}))}</small></div>${group.participants.map(person=>`<div class="rating-person">${avatar(person,true)}<div class="rating-person-name"><strong>${displayName(person)} ${verificationBadge(person)}</strong><span>${h(person.major||'FindAUA member')}</span></div><div class="inline-rating"><span class="rate-label">${person.yourScore?'Your rating: '+person.yourScore+'/10':'Rate anonymously'}</span><div class="ten-scale">${Array.from({length:10},(_,i)=>i+1).map(n=>`<button type="button" title="Rate ${n} out of 10" class="score-pill ${Number(person.yourScore)===n?'selected':''}" data-action="quick-rate" data-id="${h(group.id)}" data-target="${h(person.id)}" data-score="${n}">${n}</button>`).join('')}</div></div></div>`).join('')}</div>`).join(''):`<div class="rating-empty">${icon('calendar')}  No one is currently eligible for a rating.</div>`}</section>`;}
function profile(){const u=state.user;return `<div class="page-wrap"><div class="subheading"><div><h1 class="page-title">My Profile</h1></div>${state.moderator?'<button class="btn primary" data-nav="moderation">Admin Center</button>':''}<button class="btn outline" data-action="signout">${icon('logout')} Sign out</button></div><div class="profile-layout"><div class="panel profile-aside">${avatar(u)}<form id="avatarForm" class="avatar-upload-form"><label for="avatarUpload" class="btn outline tiny">${icon('camera')} ${u.avatarUrl?'Change photo':'Add photo'}</label><input id="avatarUpload" class="avatar-file-input" name="photo" type="file" accept="image/*" aria-label="Select profile picture" required/>${u.avatarUrl?`<button class="btn text tiny avatar-remove" type="button" data-action="remove-avatar" title="Remove profile photo" aria-label="Remove profile photo">${icon('trash')}</button>`:''}</form><h2>${displayName(u)} ${verificationBadge(u)}</h2>${adminAccount(u)?'<p class="staff-profile-subtitle">FindAUA administrator</p>':`<p>${h(u.email)}</p>`}<div class="profile-verification optional-verify"><h3>Email verification</h3><p class="hint">Confirm ownership of your AUA email. Your verification status will appear on your public profile.</p>${u.emailVerified?`<span class="email-confirmed">Email confirmed</span>`:`<button type="button" class="btn outline tiny" data-action="request-email-verification">Send email code</button>`}</div>${u.adminInvitePending?'<div class="admin-invite"><h3>Administrator invitation</h3><p class="hint">You have been invited to manage FindAUA. Set up your authenticator to activate access.</p><button type="button" class="btn primary tiny" data-action="setup-admin-2fa">Activate admin access</button></div>':''}${adminAccount(u)?'':`<div class="trust trust-score">${trust(u.rating)}</div><p class="trust-copy">This is your rating based on anonymous feedback from people you had a study session with.</p>`}</div><div class="panel profile-main"><h3>Edit your profile</h3><form id="profileForm" class="form-grid"><div class="form-field wide"><label>Display name</label><input class="field" name="name" value="${h(u.name)}" minlength="2" maxlength="70" required/></div><div class="form-field"><label>Major / program</label><select class="field select-elevated pretty-select-input" name="major" aria-label="AUA degree program">${programOptions(u.major||'')}</select></div><div class="form-field"><label>Year</label><select class="field select-elevated pretty-select-input" name="year">${['','Freshman','Sophomore','Junior','Senior','Graduate'].map(v=>`<option value="${v}" ${u.year===v?'selected':''}>${v||'Select your year'}</option>`).join('')}</select></div><div class="form-field wide"><label>Short bio</label><textarea class="field" name="bio" maxlength="350" placeholder="Tell others what you enjoy studying or doing">${h(u.bio||'')}</textarea></div><div class="form-field wide" style="align-items:flex-end"><button type="submit" class="btn primary">${icon('check')} Save profile</button></div></form><div class="separator"></div><h3>Blocked members</h3><p class="hint">Blocked members cannot contact you or join your hosted events. Their hosted events will not appear in Discover.</p>${state.blocks.length?state.blocks.map(v=>`<div class="member-row">${h(v.name)}<button class="btn outline tiny" data-action="unblock" data-id="${h(v.id)}">Unblock</button></div>`).join(''):'<p class="hint">No blocked members.</p>'}</div></div>${state.moderator?'':`<div class="rating-area">${ratingCenter()}</div>`}</div>`;}
function adminMemberRow(m){const admin=Boolean(m.moderator);return `<div class="admin-item"><div class="admin-item-heading"><strong><button type="button" class="admin-student-link" data-action="admin-student-profile" data-id="${h(m.id)}">${displayName(m)}</button> <span class="admin-verified ${m.emailVerified?'yes':'no'}">${m.emailVerified?'Verified':'Not verified'}</span></strong><small>${h(m.email)} ${verificationBadge(m)}</small><small>${admin?'Administrator account':m.adminPending?'Admin invitation awaiting activation':m.ratingCount+' ratings'+(m.ratingCount?' · '+h(m.ratingAvg)+'/10':'')}${m.eventBlocked?' · Event posting restricted':''}${m.contentBlocked?' · Content posting restricted':''}</small></div>${state.user?.adminOwner&&!m.adminOwner?`<button class="btn outline tiny" data-action="admin-manage" data-id="${h(m.id)}" data-name="${h(m.name)}" data-scopes="${h(m.adminPending?m.pendingAdminScopes:m.adminScopes||'[]')}">Manage admin access</button>`:''}${admin?'':`<div class="admin-controls">${hasAdminScope('ratings')?`<button class="btn outline tiny" data-action="admin-ratings" data-id="${h(m.id)}">Ratings</button>`:''}${hasAdminScope('users')?`<button class="btn outline tiny" data-action="admin-warn" data-id="${h(m.id)}">Send warning</button><button class="btn outline tiny" data-action="admin-restrict" data-id="${h(m.id)}" data-blocked="${m.eventBlocked?'0':'1'}">${m.eventBlocked?'Restore events':'Restrict events'}</button><button class="btn outline tiny" data-action="admin-restrict-content" data-id="${h(m.id)}" data-blocked="${m.contentBlocked?'0':'1'}">${m.contentBlocked?'Restore content':'Restrict content'}</button>${hasAdminScope('ratings')?`<button class="btn outline tiny" data-action="admin-reset" data-id="${h(m.id)}">Reset ratings</button>`:''}<button class="btn danger tiny" data-action="admin-delete-user" data-id="${h(m.id)}" title="Deletes this account immediately">Delete account</button>`:''}</div>`}</div>`;}
function adminSection(key,title,content,{initialOpen=false}={}){
 const expanded=adminFoldState.has(key)?adminFoldState.get(key):initialOpen;
 return `<details class="panel admin-section admin-fold" data-admin-fold="${key}" ${expanded?'open':''}><summary class="admin-fold-summary"><span class="admin-fold-title">${title}</span><span class="admin-fold-chevron" aria-hidden="true">⌄</span></summary><div class="admin-fold-content">${content}</div></details>`;
}
function moderation(){
 if(!state.moderator)return empty('Access denied','Administrator account required.');
 const sections=[];
 // The most frequently checked numbers belong at the very top of the page.
 if(state.user?.adminOwner)sections.push(adminSection('overview','Launch overview',`<button type="button" class="btn outline tiny" data-action="admin-refresh-overview">Refresh counts</button><div id="admin-overview">Loading...</div>`,{initialOpen:true}));
 if(hasAdminScope('reports'))sections.push(adminSection('reports','Reports needing review','<div id="moderation-list">Loading reports...</div>',{initialOpen:!state.user?.adminOwner}));
 if(hasAdminScope('events'))sections.push(adminSection('events','All events',`<form id="adminEventSearchForm" class="admin-search"><input class="field" type="search" name="query" placeholder="Search event title or host" aria-label="Find event"/><button class="btn primary" type="submit">Search</button></form><div id="admin-events">Loading events...</div>`));
 if(hasAdminScope('photos'))sections.push(adminSection('photos','All Campus Moments photos',`<button type="button" class="btn outline tiny" data-action="admin-refresh-photos">Refresh photos</button><form id="adminPhotoSearchForm" class="admin-search"><input class="field" name="query" type="search" placeholder="Search caption, student or event"/><button class="btn primary" type="submit">Search</button></form><div id="admin-photos">Loading photos...</div>`));
 if(hasAdminScope('messages'))sections.push(adminSection('messages','Event discussion messages',`<form id="adminMessageSearchForm" class="admin-search"><input class="field" name="query" type="search" placeholder="Find group discussion messages"/><button class="btn primary" type="submit">Search</button></form><div id="admin-messages">Loading messages...</div>`));
 if(hasAdminScope('users')||hasAdminScope('ratings'))sections.push(adminSection('students','Students',`<form id="adminSearchForm" class="admin-search"><input class="field" type="search" name="query" placeholder="Search by name, email or major" aria-label="Find member"/><button class="btn primary" type="submit">Search</button></form><div id="admin-users">Loading students...</div>`));
 if(hasAdminScope('audit'))sections.push(adminSection('audit','Recent administrator actions <small class="admin-retention-note">Last 7 days</small>','<div id="admin-audit">Loading history...</div>'));
 if(state.user?.adminOwner){
  sections.push(adminSection('bans','Deleted / banned emails',`<p class="hint">Only the primary administrator can see and unlock email bans. Unlocking allows a fresh registration; it does not recover a deleted account. Older bans may have no recoverable email text.</p><form id="adminBanSearchForm" class="admin-search"><input name="query" class="field" type="search" placeholder="Search banned email"><button class="btn primary" type="submit">Search</button></form><form id="adminBanUnblockForm" class="admin-search"><input name="email" class="field" type="email" required placeholder="Email to unlock"><button class="btn outline" type="submit">Unlock email</button></form><div id="admin-bans">Loading bans...</div>`));
  sections.push(adminSection('team','Administrator access','<div id="admin-team">Loading delegated administrators...</div>'));
 }
 return `<div class="page-wrap admin-center"><div class="subheading"><div><h1 class="page-title">Admin Center</h1><p class="hint">Review reports, restrict access, and keep FindAUA safe.</p></div></div>${sections.join('')}</div>`;
}
async function loadAdminTeam(append=false){
 if(!state.user?.adminOwner)return;
 const target=document.getElementById('admin-team');if(!target)return;
 const offset=append?state.adminTeamNext:null;if(append&&offset===null)return;
 const {team,nextOffset}=await api('/admin/team'+(append?'?offset='+offset:''));
 state.adminTeamNext=nextOffset??null;
 const rows=team.map(m=>`<div class="admin-item"><div class="admin-item-heading"><strong>${h(m.name)} ${verificationBadge({moderator:true})}</strong><small>${h(m.email)} · ${m.emailVerified?'Verified':'Not verified'}</small><small>Privileges: ${(m.adminScopes||[]).map(h).join(', ')}</small><small>${m.hasAdmin2fa?'Authenticator enabled':'No authenticator configured'}</small></div><button type="button" class="btn outline tiny" data-action="admin-manage" data-id="${h(m.id)}" data-name="${h(m.name)}" data-scopes="${h(JSON.stringify(m.adminScopes||[]))}">Edit privileges</button></div>`).join('');
 if(!append)target.innerHTML=rows||'<p class="hint">No delegated administrators.</p>';
 else{target.querySelector('.load-more')?.remove();target.insertAdjacentHTML('beforeend',rows);}
 if(state.adminTeamNext!==null)target.insertAdjacentHTML('beforeend','<button class="btn outline load-more" data-action="admin-more-team">Load more admins</button>');
}
async function loadAdminBans(query='',append=false){
 if(!state.user?.adminOwner)return;
 const target=document.getElementById('admin-bans');if(!target)return;
 if(!append)state.adminBanQuery=query;
 const offset=append?state.adminBanNext:null;if(append&&offset===null)return;
 const q=new URLSearchParams({q:state.adminBanQuery||''});if(append)q.set('offset',String(offset));
 const {bans,nextOffset}=await api('/admin/bans?'+q);
 state.adminBanNext=nextOffset??null;
 const rows=bans.map(b=>`<div class="admin-item"><div class="admin-item-heading"><strong>${b.email?h(b.email):'Legacy ban ('+h((b.emailHash||'').slice(0,10))+'…; email unavailable)'}</strong><small>${h(dt(b.bannedAt))}</small>${b.email?'':'<small>To unlock an old ban, enter its exact email above.</small>'}</div>${b.email?`<button class="btn outline tiny" data-action="admin-unban" data-email="${h(b.email)}">Unlock</button>`:''}</div>`).join('');
 if(!append)target.innerHTML=rows||'<p class="hint">No matching banned emails.</p>';
 else{target.querySelector('.load-more')?.remove();target.insertAdjacentHTML('beforeend',rows);}
 if(state.adminBanNext!==null)target.insertAdjacentHTML('beforeend','<button class="btn outline load-more" data-action="admin-more-bans">Load more bans</button>');
}
async function loadAdminOverview(){
 if(!state.user?.adminOwner)return;
 const target=document.getElementById('admin-overview');if(!target)return;
 const {stats}=await api('/admin/overview');
 target.innerHTML=`<div class="admin-stat-grid">${[['Students',stats.students],['Verified',stats.verified],['Live events',stats.events],['Open reports',stats.reports],['Photos',stats.photos],['Giveaway entries',stats.giveawayEntries]].map(([label,value])=>`<div class="admin-stat"><strong>${h(value)}</strong><small>${h(label)}</small></div>`).join('')}</div><small>Snapshot from the live database. Refresh Admin Center for updated counts.</small>`;
}
async function showAdminStudentProfile(id){
 if(!hasAdminScope('users'))throw new Error('Student profile permission required.');
 const {member:m,activity:a}=await api('/admin/users/'+encodeURIComponent(id));
 const data=[['Hosted events','hosted',x=>`${x.title} · ${x.category} · ${x.status} · ${dt(x.startAt)}`],
 ['Joined events','joined',x=>`${x.title} · ${x.state} · ${dt(x.joinedAt)}`],
 ['Campus Moments','photos',x=>`${x.caption||'Photo'}${x.eventTitle?` · ${x.eventTitle}`:''} · ${dt(x.createdAt)}`],
 ['Discussion messages','messages',x=>`${x.body} · ${x.eventTitle} · ${dt(x.createdAt)}`],
 ['Ratings received','ratings',x=>`${x.score}/10 · ${x.eventTitle} · ${dt(x.createdAt)}`],
 ['Ratings given','ratingsGiven',x=>`${x.score}/10 to ${x.recipient} · ${x.eventTitle} · ${dt(x.createdAt)}`],
 ['Liked photos','likes',x=>`${x.caption||'Photo'} by ${x.photoAuthor} · ${dt(x.createdAt)}`],
 ['Saved events','saved',x=>`${x.title} · ${x.status} · ${dt(x.startAt)}`],
 ['Reports submitted','reports',x=>`${x.targetType} · ${x.reason} · ${dt(x.createdAt)}`]];
 state.adminStudentHistory={id,formatters:Object.fromEntries(data.map(([,key,fmt])=>[key,fmt]))};
 const section=data.map(([title,key,fmtRow])=>`<section class="admin-history-section"><h3>${title} (${a.counts[key]})</h3><div id="admin-history-${key}" class="admin-history-list">${a[key].length?a[key].map(item=>`<div>${h(fmtRow(item))}</div>`).join(''):'<p class="hint">No activity.</p>'}${a.counts[key]>a[key].length?`<button class="btn outline tiny load-more" data-action="admin-history-more" data-id="${h(id)}" data-section="${key}" data-offset="${a[key].length}">Load more ${h(title.toLowerCase())}</button>`:''}</div></section>`).join('');
 const status=m.emailVerified?'Verified AUA email':'AUA email not verified';
 modal('Student profile',status,`<div class="admin-student-profile"><div class="admin-student-identity">${avatar(m)}<div><h3>${h(m.name)} ${verificationBadge(m)}</h3><p>${h(m.email)}</p><p>${h([m.major,m.year].filter(Boolean).join(' · '))}</p><p>${h(m.bio||'No bio provided.')}</p><small>Joined FindAUA: ${h(dt(m.createdAt))}</small><p>${m.eventBlocked?'Event posting restricted · ':''}${m.contentBlocked?'Content posting restricted':''}</p></div></div>${section}</div>`,true);
}
async function loadAdminEvents(q='',append=false){
 const offset=append?state.adminEventNext:null;if(append&&offset===null)return;
 if(!append)state.adminEventQuery=q;
 const params=new URLSearchParams();if(state.adminEventQuery)params.set('q',state.adminEventQuery);if(append)params.set('offset',String(offset));
 const result=await api('/admin/events'+(params.size?'?'+params.toString():''));
 state.adminEventNext=result.nextOffset??null;const target=document.getElementById('admin-events');if(!target)return;
 const rows=result.events.map(e=>`<div class="admin-item"><div class="admin-item-heading"><strong>${h(e.title)}</strong><small>${h(e.hostName)} · ${h(e.category)} · ${h(e.status)} · ${h(dt(e.startAt))}</small></div>${e.status==='active'?`<button class="btn danger tiny" data-action="admin-remove-event" data-id="${h(e.id)}" title="Deletes this event immediately">Remove event</button>`:'<span class="hint">Removed or cancelled</span>'}</div>`).join('');
 if(!append)target.innerHTML=rows||'<p class="hint">No matching events.</p>';
 else{target.querySelector('.load-more')?.remove();target.insertAdjacentHTML('beforeend',rows);}
 if(state.adminEventNext!==null)target.insertAdjacentHTML('beforeend','<button class="btn outline load-more" data-action="admin-more-events">Load more events</button>');
}
async function loadAdminUsers(q='',append=false){
 const offset=append?state.adminUserNext:null;if(append&&offset===null)return;
 if(!append)state.adminUserQuery=q;
 const params=new URLSearchParams();if(state.adminUserQuery)params.set('q',state.adminUserQuery);if(append)params.set('offset',String(offset));
 const result=await api('/admin/users'+(params.size?'?'+params.toString():''));
 state.adminUserNext=result.nextOffset??null;const target=document.getElementById('admin-users');if(!target)return;
 const rows=result.users.map(adminMemberRow).join('');
 if(!append)target.innerHTML=rows||'<p class="hint">No matching students.</p>';
 else{target.querySelector('.load-more')?.remove();target.insertAdjacentHTML('beforeend',rows);}
 if(state.adminUserNext!==null)target.insertAdjacentHTML('beforeend','<button class="btn outline load-more" data-action="admin-more-users">Load more students</button>');
}
async function loadAdminContent(type,query='',append=false){
 const container=document.getElementById(type==='moments'?'admin-photos':'admin-'+type);if(!container)return;
 const key='admin'+type[0].toUpperCase()+type.slice(1)+'Offset';
 const offset=append?state[key]:0;if(append&&offset===null)return;
 const qs=new URLSearchParams({q:query});if(append)qs.set('offset',String(offset));
 const out=await api('/admin/'+type+'?'+qs.toString());state[key]=out.nextOffset??null;
 const rows=(out[type]||[]).map(item=>{
 const photo=type==='moments';const action=photo?'admin-remove-photo':type==='messages'?'admin-remove-message':'admin-remove-comment';
 const title=photo?item.caption:item.body;
 return `<div class="admin-item admin-content-row">${photo?`<img loading="lazy" src="${item.image}" alt="Moderation photo"/>`:''}<div class="admin-item-heading"><strong>${h(title)}</strong><small>${h(item.author)} · ${h(item.authorEmail)} · ${h(item.eventTitle||item.photoCaption||'')}</small><small>${h(dt(item.createdAt))}${item.hidden?' · Hidden':''}</small></div><button class="btn danger tiny" data-action="${action}" data-id="${h(item.id)}">Remove ${photo?'photo':'content'}</button></div>`;
 }).join('');
 if(!append)container.innerHTML=rows||'<p class="hint">No matching content.</p>';
 else{container.querySelector('.load-more')?.remove();container.insertAdjacentHTML('beforeend',rows);}
 if(state[key]!==null)container.insertAdjacentHTML('beforeend',`<button class="btn outline load-more" data-action="admin-more-content" data-type="${type}" data-query="${h(query)}">Load more</button>`);
}
async function loadAdminAudit(append=false){
 const target=document.getElementById('admin-audit');if(!target)return;
 const offset=append?state.adminAuditNext:null;if(append&&offset===null)return;
 const {actions,nextOffset}=await api('/admin/audit'+(append?'?offset='+offset:''));state.adminAuditNext=nextOffset??null;
 const rows=actions.map(a=>`<div class="admin-audit-row"><strong>${h(a.action)}</strong> · ${h(a.targetType)}<small>${h(dt(a.createdAt))} · ${h(a.adminEmail)}</small></div>`).join('');
 if(!append)target.innerHTML=rows||'<p class="hint">No admin actions in the past 7 days.</p>';
 else{target.querySelector('.load-more')?.remove();target.insertAdjacentHTML('beforeend',rows);}
 if(state.adminAuditNext!==null)target.insertAdjacentHTML('beforeend','<button class="btn outline load-more" data-action="admin-more-audit">Load more actions</button>');
}
async function showAdminRatings(userId,append=false){
 const offset=append?state.adminRatingsNext:null;if(append&&offset===null)return;
 const query=new URLSearchParams({userId});if(append)query.set('offset',String(offset));
 const {ratings,nextOffset}=await api('/admin/ratings?'+query);state.adminRatingsNext=nextOffset??null;
 const rows=ratings.map(r=>`<div class="admin-item"><div class="admin-item-heading"><strong>${h(r.score)}/10 · ${h(r.eventTitle)}</strong><small>From ${h(r.fromName)} · ${h(dt(r.createdAt))}</small></div><button class="btn danger tiny" data-action="admin-delete-rating" data-id="${r.id}" data-target="${h(userId)}">Delete rating</button></div>`).join('');
 if(!append){modal('Review ratings','Only administrators can inspect individual ratings.',`<div class="admin-rating-list" id="admin-rating-list">${rows||'<p class="hint">No ratings to review.</p>'}</div>`,true);}
 else{const list=document.getElementById('admin-rating-list');list?.querySelector('.load-more')?.remove();list?.insertAdjacentHTML('beforeend',rows);}
 const list=document.getElementById('admin-rating-list');if(nextOffset!==null&&list)list.insertAdjacentHTML('beforeend',`<button class="btn outline load-more" data-action="admin-more-ratings" data-id="${h(userId)}">Load more ratings</button>`);
}
// Lock the entire page while any dialog is open. The dialog itself remains scrollable.
// Fixed positioning prevents iOS Safari from scrolling the underlying page.
let lockedPageScroll=null;
function syncDialogPageLock(){
 if(typeof window==='undefined'||typeof document==='undefined'||!document.body)return;
 if(state.modal&&lockedPageScroll===null){
  lockedPageScroll=window.scrollY||window.pageYOffset||0;
  document.body.style.position='fixed';
  document.body.style.top=`-${lockedPageScroll}px`;
  document.body.style.left='0';
  document.body.style.right='0';
  document.body.style.width='100%';
  document.body.classList.add('dialog-open');
 }else if(!state.modal&&lockedPageScroll!==null){
  const old=lockedPageScroll;lockedPageScroll=null;
  document.body.style.position='';document.body.style.top='';
  document.body.style.left='';document.body.style.right='';document.body.style.width='';
  document.body.classList.remove('dialog-open');
  window.scrollTo(0,old);
 }
}
function render(){if(!state.user&&state.guestView==='auth'){app.innerHTML=auth();syncDialogPageLock();return;}const content=state.view==='discover'?discover():state.view==='moments'?moments():state.view==='activities'?activities():state.view==='profile'?profile():moderation();app.innerHTML=`${state.user?header():guestHeader()}<main class="shell">${content}</main><footer class="footer"><span>Respect everyone you meet. All rights reserved.</span><span class="footer-feedback">Contact <a href="mailto:findauahelp@gmail.com">findauahelp@gmail.com</a> for suggestions or feedback</span></footer>${state.modal||''}`;enhanceSelects(app);syncDialogPageLock();if(state.view==='moderation'&&state.user)loadModeration({force:false});}
let modalRevision=0;
function modal(title,sub,body,wide=false,titleSuffix='',extraClass=''){modalRevision++;state.modal=`<div class="overlay" id="overlay"><section class="modal ${wide?'wide':''} ${extraClass}" role="dialog" aria-modal="true" aria-label="${h(typeof title==='object'?title.name:title)}"><div class="modal-head"><div><h2>${typeof title==='object'?displayName(title):h(title)}${titleSuffix}</h2><p>${sub&&typeof sub==='object'?sub.html:h(sub||'')}</p></div><button class="icon-btn" data-action="close-modal" aria-label="Close">${icon('close')}</button></div><div class="modal-content">${body}</div></section></div>`;render();}
function closeModal(){detailSequence++;modalRevision++;state.modal=null;try{sessionStorage.removeItem('findaua-form');}catch{}render();saveUiLocation();}
function scheduleFields(e){
 const start=auaLocalInput(e?.startAt||Date.now()+86400000);
 const end=auaLocalInput(e?.endAt||Date.now()+86400000+90*60000);
 const minimum=auaToday(),maximum=auaYearEnd();
 const chosen=e?.scheduleDates?.length?e.scheduleDates:(e?.dailyRepeat&&e?.dailyUntil?rangeDays(start.slice(0,10),e.dailyUntil):[start.slice(0,10)]);
 const repeating=chosen.length>1;
 const clockField=(label,name,value)=>`<div class="form-field"><label id="${name}Label">${label}</label><input id="${name}" name="${name}" type="hidden" value="${h(value)}"/><button type="button" class="picker-field time-picker-trigger" data-action="open-time-picker" data-field="${name}" aria-labelledby="${name}Label ${name}Display"><span id="${name}Display">${h(value)}</span>${icon('clock')}</button></div>`;
 return `<div class="form-field wide schedule-panel"><div class="schedule-head"><strong>${icon('calendar')} Date & time</strong></div><div class="schedule-unified"><div class="form-field"><label id="startDateLabel">${repeating?'First selected day':'Day'}</label><input id="startDate" name="startDate" type="hidden" value="${start.slice(0,10)}"/><button type="button" class="picker-field date-picker-trigger" data-action="open-start-day-picker" aria-labelledby="startDateLabel startDateDisplay"><span id="startDateDisplay">${h(displayPickerDay(start.slice(0,10)))}</span>${icon('calendar')}</button></div><div class="schedule-time-pair">${clockField('From','startTime',start.slice(11,16))}${clockField('To','endTime',end.slice(11,16))}</div></div><label class="schedule-repeat-toggle"><input id="dailyRepeat" name="dailyRepeat" type="checkbox" ${repeating?'checked':''}/> <span>Repeat on multiple days</span></label><input type="hidden" id="scheduleDates" name="scheduleDates" value="${h(JSON.stringify(chosen))}"/><div class="schedule-multi-summary" id="multiSummary" ${repeating?'':'hidden'}><span id="selectedDaysSummary">${h(formatSelectedDates(chosen))}</span><button type="button" class="btn outline tiny" data-action="open-day-picker">Choose dates</button></div>${multiDatePicker(start.slice(0,10))}${timePicker()}</div>`;
}
function displayPickerDay(day){return fmt(auaTimestamp(day,'12:00'),{weekday:'short',month:'short',day:'numeric',year:'numeric'});}
function timePicker(){return `<div class="day-picker time-picker" id="timePicker" hidden role="dialog" aria-modal="true" aria-label="Select event time"><div class="day-picker-card time-picker-card"><div class="day-picker-top"><strong id="timePickerTitle">Choose time</strong><button type="button" class="day-picker-close" data-action="close-time-picker" aria-label="Close time picker">${icon('close')}</button></div><div class="quick-picker-days" id="quickPickerDays" hidden></div><div class="time-picker-selected" id="timePickerSelected">15:00</div><div class="time-picker-columns"><div class="time-picker-column"><strong>Hour</strong><div class="time-picker-scroll" id="timeHourList" role="group" aria-label="Hour"></div></div><div class="time-picker-column"><strong>Minute</strong><div class="time-picker-scroll" id="timeMinuteList" role="group" aria-label="Minute"></div></div></div><div class="day-picker-bottom"><span>24-hour time</span><button type="button" class="btn primary" data-action="confirm-time">Okay</button></div></div></div>`;}
function quickStartLabel(timestamp){const parts=auaParts(Number(timestamp));return `${quickDayLabel(`${parts.year}-${parts.month}-${parts.day}`)} · ${parts.hour}:${parts.minute}`;}
function quickDayLabel(day){return day===auaToday()?'Today':'Tomorrow';}
function timePreview(picker){
 const selected=document.getElementById('timePickerSelected');if(!selected)return;
 selected.textContent=(picker.dataset.field==='quickStart'?`${quickDayLabel(picker.dataset.day)} · `:'')+picker.dataset.hour+':'+picker.dataset.minute;
}
function quickAllowedSlots(){
 // Re-evaluate the exact 12-hour window whenever the picker opens/commits.
 const earliest=Date.now()+60000,latest=Date.now()+24*3600000;
 return quickStartOptions().map(x=>Number(x.value)).filter(slot=>slot>=earliest&&slot<=latest);
}
function quickSlotParts(slot){const p=auaParts(slot);return {day:`${p.year}-${p.month}-${p.day}`,hour:p.hour,minute:p.minute};}
function updateQuickTimePicker(picker){
 const slots=quickAllowedSlots(),allowed=slots.map(slot=>({...quickSlotParts(slot),slot}));
 if(!allowed.length){toast('No quick meetup start times are available right now.');closeTimePicker();return;}
 const days=[...new Set(allowed.map(x=>x.day))];
 if(!days.includes(picker.dataset.day))picker.dataset.day=days[0];
 const daySlots=allowed.filter(x=>x.day===picker.dataset.day);
 if(!daySlots.some(x=>x.hour===picker.dataset.hour&&x.minute===picker.dataset.minute)){
  const match=daySlots.find(x=>x.hour===picker.dataset.hour)||daySlots[0];picker.dataset.hour=match.hour;picker.dataset.minute=match.minute;
 }
 const tabs=document.getElementById('quickPickerDays');tabs.hidden=days.length<2;
 tabs.innerHTML=days.map(day=>`<button type="button" data-action="choose-quick-day" data-day="${day}" class="quick-day-tab ${picker.dataset.day===day?'selected':''}" aria-pressed="${picker.dataset.day===day}">${quickDayLabel(day)}</button>`).join('');
 const minuteOptions=daySlots.filter(x=>x.hour===picker.dataset.hour).map(x=>x.minute);
 for(const kind of ['hour','minute']){
  const list=document.getElementById(kind==='hour'?'timeHourList':'timeMinuteList');
  list.querySelectorAll('.time-picker-choice').forEach(button=>{
   const value=button.dataset.value;
   button.disabled=kind==='hour'?!daySlots.some(x=>x.hour===value):!minuteOptions.includes(value);
   const on=picker.dataset[kind]===value;button.classList.toggle('selected',on);button.setAttribute('aria-pressed',String(on));
  });
 }
 timePreview(picker);
}
function openTimePicker(field){
 if(!['startTime','endTime','quickStart'].includes(field))return;
 const picker=document.getElementById('timePicker'),input=document.getElementById(field);if(!picker||!input)return;
 const quick=field==='quickStart';let hour,minute;
 if(quick){
  const slots=quickAllowedSlots();if(!slots.length){toast('No quick meetup start times are available right now.');return;}
  const stored=Number(input.value),selected=slots.includes(stored)?stored:slots[0],parts=quickSlotParts(selected);
  picker.dataset.day=parts.day;hour=parts.hour;minute=parts.minute;
 }else{
  const valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(input.value)?input.value:'12:00';[hour,minute]=valid.split(':');
 }
 picker.dataset.field=field;picker.dataset.hour=hour;picker.dataset.minute=minute;
 document.getElementById('timePickerTitle').textContent=field==='endTime'?'End time':'Start time';
 // Build the exact same 24-hour/60-minute columns for both Event and Quick Meetup.
 // The element structure is stable: no rerender during kinetic scrolling.
 const buttons=(kind,length)=>Array.from({length},(_,i)=>{const val=String(i).padStart(2,'0');return `<button type="button" class="time-picker-choice" data-action="choose-time-${kind}" data-value="${val}" aria-pressed="false">${val}</button>`;}).join('');
 for(const [kind,length] of [['hour',24],['minute',60]]){
  const list=document.getElementById(kind==='hour'?'timeHourList':'timeMinuteList');
  if(!list.children.length)list.innerHTML=buttons(kind,length);
  list.querySelectorAll('.time-picker-choice').forEach(b=>{b.disabled=false;const on=b.dataset.value===picker.dataset[kind];b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});
 }
 const tabs=document.getElementById('quickPickerDays');tabs.hidden=!quick;if(!quick)tabs.innerHTML='';
 if(quick)updateQuickTimePicker(picker);else timePreview(picker);
 picker.hidden=false;
 // Position immediately, no smooth scrolling or repainting long scrolling trees.
 for(const list of picker.querySelectorAll('.time-picker-scroll')){
  const selected=list.querySelector('.selected');if(selected)list.scrollTop=Math.max(0,selected.offsetTop-list.offsetTop-list.clientHeight/2+selected.clientHeight/2);
 }
}
function closeTimePicker(){const picker=document.getElementById('timePicker');if(picker)picker.hidden=true;}
function chooseQuickTimeValue(picker,kind,value){
 if(kind==='day')picker.dataset.day=value;
 else picker.dataset[kind]=value;
 updateQuickTimePicker(picker);
 if(kind==='day'||kind==='hour'){
  for(const list of picker.querySelectorAll('.time-picker-scroll')){
   const selected=list.querySelector('.selected');if(selected)list.scrollTop=Math.max(0,selected.offsetTop-list.offsetTop-list.clientHeight/2+selected.clientHeight/2);
  }
 }
}
function confirmTime(){
 const picker=document.getElementById('timePicker');if(!picker)return;const field=picker.dataset.field;
 if(!['startTime','endTime','quickStart'].includes(field))return;
 if(field==='quickStart'){
  const desired=auaTimestamp(picker.dataset.day,picker.dataset.hour+':'+picker.dataset.minute);
  if(!quickAllowedSlots().includes(desired)){toast('That quick meetup time is no longer available. Choose another.');updateQuickTimePicker(picker);return;}
  document.getElementById('quickStart').value=String(desired);
  document.getElementById('quickStartDisplay').textContent=quickStartLabel(desired);
 }else{
  const value=picker.dataset.hour+':'+picker.dataset.minute;
  document.getElementById(field).value=value;document.getElementById(field+'Display').textContent=value;
 }
 closeTimePicker();saveFormDraft();
}
function rangeDays(first,last){const dates=[];let d=first;while(d<=last&&dates.length<366){dates.push(d);d=auaLocalInput(Date.parse(d+'T12:00:00+04:00')+86400000).slice(0,10);}return dates;}
function formatSelectedDates(days){const sorted=[...days].sort();if(sorted.length<1)return 'Choose dates';return sorted.length<=5?sorted.map(d=>fmt(auaTimestamp(d,'12:00'),{month:'short',day:'numeric'})).join(', '):`${sorted.length} days selected · ${sorted[0]} to ${sorted.at(-1)}`;}
function multiDatePicker(start){return `<div class="day-picker" id="dayPicker" data-month="${start.slice(0,7)}" hidden role="dialog" aria-label="Choose event dates"><div class="day-picker-card"><div class="day-picker-top"><strong id="dayPickerTitle">Select event days</strong><button type="button" class="day-picker-close" data-action="close-day-picker" aria-label="Close calendar">${icon('close')}</button></div><div class="day-picker-month"><button type="button" data-action="day-previous" aria-label="Previous month">${icon('back')}</button><strong id="dayPickerMonth"></strong><button type="button" data-action="day-next" aria-label="Next month">${icon('arrow')}</button></div><div class="day-picker-grid" id="dayPickerGrid"></div><div class="day-picker-bottom"><span id="dayPickerCount">0 days selected</span><button type="button" class="btn primary" data-action="confirm-days">Okay</button></div></div></div>`;}
function chosenDays(){try{const a=JSON.parse(document.getElementById('scheduleDates')?.value||'[]');return Array.isArray(a)?a:[];}catch{return [];}}
function renderDayPicker(){const picker=document.getElementById('dayPicker'),grid=document.getElementById('dayPickerGrid');if(!picker||!grid)return;const month=picker.dataset.month,year=Number(month.slice(0,4)),m=Number(month.slice(5,7)),first=new Date(Date.UTC(year,m-1,1)),length=new Date(Date.UTC(year,m,0)).getUTCDate(),offset=(first.getUTCDay()+6)%7;let selected=[];try{selected=JSON.parse(picker.dataset.draft||'[]');}catch{}
 document.getElementById('dayPickerMonth').textContent=fmt(auaTimestamp(month+'-01','12:00'),{month:'long',year:'numeric'});
 const week=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];grid.innerHTML=week.map(d=>`<span class="day-picker-week">${d}</span>`).join('')+Array.from({length:offset},()=>'<span></span>').join('')+Array.from({length},(_,i)=>{const d=`${month}-${String(i+1).padStart(2,'0')}`,disabled=d<auaToday()||d>auaYearEnd();return `<button type="button" data-action="toggle-day" data-day="${d}" ${disabled?'disabled':''} class="day-picker-day ${selected.includes(d)?'selected':''}" aria-pressed="${selected.includes(d)}">${i+1}</button>`;}).join('');
 document.getElementById('dayPickerCount').textContent=picker.dataset.mode==='single'?(selected.length?'1 day selected':'Choose a day'):`${selected.length} ${selected.length===1?'day':'days'} selected`;
 picker.querySelector('[data-action="day-previous"]').disabled=month<=auaToday().slice(0,7);
 picker.querySelector('[data-action="day-next"]').disabled=month>=auaYearEnd().slice(0,7);
}
function openDayPicker(mode='multiple'){const picker=document.getElementById('dayPicker');if(!picker)return;const selected=mode==='single'?[document.getElementById('startDate').value]:chosenDays();picker.dataset.mode=mode;picker.dataset.draft=JSON.stringify(selected.length?selected:[document.getElementById('startDate').value]);picker.dataset.month=(selected[0]||document.getElementById('startDate').value).slice(0,7);document.getElementById('dayPickerTitle').textContent=mode==='single'?'Choose event day':'Select event days';picker.hidden=false;renderDayPicker();}
function closeDayPicker(){const picker=document.getElementById('dayPicker');if(!picker)return;picker.hidden=true;const cb=document.getElementById('dailyRepeat');if(picker.dataset.mode!=='single'&&cb?.checked&&chosenDays().length<2){cb.checked=false;updateDayRepeat();}}
function updateDayRepeat(){const box=document.getElementById('dailyRepeat'),summary=document.getElementById('multiSummary'),start=document.getElementById('startDate');if(!box||!summary||!start)return;const label=document.getElementById('startDateLabel');if(label)label.textContent=box.checked?'First selected day':'Day';summary.hidden=!box.checked;if(!box.checked){closeDayPicker();document.getElementById('scheduleDates').value=JSON.stringify([start.value]);}else if(chosenDays().length<2){openDayPicker();}document.getElementById('selectedDaysSummary').textContent=formatSelectedDates(chosenDays());}
function confirmDays(){const picker=document.getElementById('dayPicker');if(!picker)return;const a=JSON.parse(picker.dataset.draft||'[]'),days=[...new Set(a)].sort();if(picker.dataset.mode==='single'){if(days.length!==1){toast('Choose one day.');return;}document.getElementById('startDate').value=days[0];document.getElementById('startDateDisplay').textContent=displayPickerDay(days[0]);document.getElementById('scheduleDates').value=JSON.stringify(days);picker.hidden=true;saveFormDraft();return;}if(days.length<2){toast('Select at least two dates.');return;}document.getElementById('scheduleDates').value=JSON.stringify(days);document.getElementById('startDate').value=days[0];document.getElementById('startDateDisplay').textContent=displayPickerDay(days[0]);document.getElementById('selectedDaysSummary').textContent=formatSelectedDates(days);document.getElementById('multiSummary').hidden=false;document.getElementById('dailyRepeat').checked=true;const label=document.getElementById('startDateLabel');if(label)label.textContent='First selected day';closeDayPicker();saveFormDraft();}
function quickScheduleFields(e){
 const currentStart=Number(e?.startAt||0),slots=quickStartOptions(currentStart);
 const startChoice=slots.some(o=>Number(o.value)===currentStart)?String(currentStart):slots.find(o=>Number(o.value)>Date.now()+20*60000)?.value||slots[0]?.value||'';
 return `<div class="form-field wide quick-schedule"><div class="schedule-head"><strong>${icon('clock')} When?</strong><small>Choose a start within the next 24 hours</small></div><div class="schedule-grid quick-schedule-grid"><div class="form-field"><label for="quickStart">Start time</label><select class="field pretty-select-input" id="quickStart" name="quickStart" required>${slots.map(o=>`<option value="${o.value}" ${o.value===startChoice?'selected':''}>${h(o.label)}</option>`).join('')}</select></div></div></div>`;
}
function accessAndCapacity(e){const policy=e?.joinPolicy||'open',limited=!!(e?.capacity>0);return `<div class="form-field wide"><label>Who can join?</label><div class="choice-grid"><label class="choice-tile"><input type="radio" name="joinPolicy" value="open" ${policy==='open'?'checked':''}/><span class="tile-icon">${icon('users')}</span><span class="tile-content"><strong>Open session</strong><small>Anyone can join and leave directly.</small></span><span class="tile-check">${icon('check')}</span></label><label class="choice-tile"><input type="radio" name="joinPolicy" value="closed" ${policy==='closed'?'checked':''}/><span class="tile-icon">${icon('lock')}</span><span class="tile-content"><strong>Approval required</strong><small>Approve each request before they join.</small></span><span class="tile-check">${icon('check')}</span></label></div></div><div class="form-field wide"><label>Number of participants</label><div class="choice-grid"><label class="choice-tile"><input type="radio" name="sizeType" value="unlimited" ${!limited?'checked':''}/><span class="tile-icon">${icon('users')}</span><span class="tile-content"><strong>Unlimited</strong><small>No participant limit.</small></span><span class="tile-check">${icon('check')}</span></label><label class="choice-tile"><input type="radio" name="sizeType" value="limited" ${limited?'checked':''}/><span class="tile-icon">${icon('shield')}</span><span class="tile-content"><strong>Limited</strong><small>Up to 100 students.</small></span><span class="tile-check">${icon('check')}</span></label></div><div class="capacity-input" id="capacityInput" ${limited?'':'hidden'}><label for="capacityNumber">Maximum participants (2–100, including host)</label><input class="field" id="capacityNumber" type="number" name="capacityNumber" min="2" max="100" value="${limited?e.capacity:10}"/></div></div>`;}
function quickMeetupForm(e=null){return `<form id="eventForm" class="form-grid quick-meetup-form"><input name="eventId" type="hidden" value="${h(e?.id||'')}"/><input name="quick" type="hidden" value="true"/><div class="quick-intro"><strong>⚡ Make a quick plan</strong></div><div class="form-field wide"><label>What are you planning?</label><input class="field" name="title" maxlength="110" minlength="4" placeholder="Coffee break, anyone?" value="${h(e?.title||'')}" required/></div>${locationFields(e)}${quickScheduleFields(e)}${accessAndCapacity(e)}<div class="form-field wide"><button class="btn primary block" type="submit">${e?'Save quick meetup':'Post quick meetup'} ${icon('arrow')}</button></div></form>`;}
function eventForm(e,quick=false){const editing=!!e,cat=e?.category||'Study';
 if(quick||e?.quick)return quickMeetupForm(e);
 const categoryOptions=[['Study','book','Study','Homework, exams & projects'],['Social','coffee','Social','Meetups, games & hangouts']].map(([v,ic,title,subtitle])=>`<label class="choice-tile category-tile"><input type="radio" name="category" value="${v}" ${cat===v?'checked':''} required/><span class="tile-icon">${icon(ic)}</span><span class="tile-content"><strong>${title}</strong><small>${subtitle}</small></span><span class="tile-check">${icon('check')}</span></label>`).join('');
 return `<form id="eventForm" class="form-grid"><input type="hidden" name="eventId" value="${h(e?.id||'')}"/><div class="form-field wide"><label>What are you planning?</label><div class="choice-grid">${categoryOptions}</div></div><div class="form-field wide"><label>Event title</label><input class="field" name="title" maxlength="110" minlength="4" id="eventTitle" placeholder="${cat==='Social'?'Example: Let’s walk in Triangle Park':'Example: Calculus I midterm preparation'}" value="${h(e?.title||'')}" required/></div><div class="form-field wide"><label>Description</label><textarea class="field" id="eventDescription" name="description" maxlength="1500" placeholder="What will you do? What should participants bring?">${h(e?.description||'')}</textarea></div>${locationFields(e)}${scheduleFields(e)}${accessAndCapacity(e)}<div class="form-field wide"><button class="btn primary block" type="submit">${editing?'Save changes':'Create event'} ${icon('arrow')}</button></div></form>`;
}
function showEventForm(e,quick=false){try{sessionStorage.setItem('findaua-form',JSON.stringify({quick:!!(quick||e?.quick),draft:null}));}catch{}modal(e?.quick?'Edit quick meetup':e?'Edit event':quick?'Quick Meetup':'Create an event',quick||e?.quick?'':'Bring students together in a few clicks.',eventForm(e,quick));saveUiLocation();}
let detailSequence=0;
async function eventDetails(id){
 const sequence=++detailSequence;
 const revision=modalRevision;
 const data=await api(state.user?'/events/'+id:'/public/events/'+id);
 if(sequence!==detailSequence||revision!==modalRevision)return;
 state.selectedEvent=data.event;if(state.user)showEventDetails();else showPublicEventDetails();
}
function showPublicEventDetails(){const e=state.selectedEvent;if(!e)return;
 const rows=(e.members||[]).map(m=>`<div class="member-row">${avatar(m,true)}<div class="details"><strong>${displayName(m)} ${verificationBadge(m)}${e.hostId===m.id?' (organizer)':''}</strong><small>${h(m.major||'Student')} · ${adminAccount(m)?'Administrator':trust(m.rating)}</small></div></div>`).join('');
 modal(e.title,{html:`${e.quick?'⚡ Quick meetup':h(e.category)} · Hosted by ${hostDisplay(e)}`},`<div class="row-info">${icon('calendar')} ${h(eventScheduleText(e))}</div><div class="row-info">${icon('pin')} ${h(e.location)}</div><div class="row-info">${icon('users')} ${e.memberCount}${e.capacity?' / '+e.capacity:''} participants · ${e.joinPolicy==='closed'?'Approval required':'Open to join'}</div>${e.course?`<div class="event-tags"><span class="detail-chip">${h(e.course)}</span></div>`:''}<p>${h(e.description||'No description provided.')}</p><div class="form-actions" style="justify-content:flex-start">${e.phase==='in-progress'?'<span class="event-phase in-progress">In Progress · Joining closed</span>':`<button class="btn primary" data-action="open-auth">${icon('user')} ${e.joinPolicy==='closed'?'Sign in to request joining':'Sign in to join'}</button>`}</div>${e.members?.length?`<div class="separator"></div><h3>Participants (${e.memberCount})</h3><div class="user-list">${rows}</div>`:''}`,true,fullTag(e),'event-detail-modal');
}
function showEventDetails(){const e=state.selectedEvent;if(!e)return;const mine=e.state==='joined',inProgress=e.phase==='in-progress',ended=e.endAt<=Date.now(),canRate=!state.moderator&&ended&&mine&&e.status==='active'&&Date.now()<=e.endAt+7*86400000,hostActions=e.isHost&&!ended;const canEdit=e.isHost&&e.startAt>Date.now();
 const rows=(e.members||[]).map(m=>`<div class="member-row">${avatar(m,true)}<div class="details"><strong><button class="btn text" data-action="view-user" data-id="${m.id}">${displayName(m)} ${verificationBadge(m)} ${e.hostId===m.id?'(organizer)':''}</button></strong><small>${h(m.major||'Student')} · ${adminAccount(m)?'Administrator':trust(m.rating)}</small></div>${hostActions&&m.id!==e.hostId?`<button class="btn danger tiny" data-action="remove" data-id="${m.id}">Remove</button>`:''}${canRate&&!state.moderator&&!adminAccount(m)&&m.id!==state.user.id?`<button class="btn outline tiny" data-action="rate" data-id="${m.id}">Rate</button>`:''}</div>`).join('');
 const pending=e.isHost&&!ended&&(e.joinPolicy==='closed'||e.pendingCount>0)?`<div class="separator"></div><h3>Join requests (${e.pendingCount})</h3>${e.pending.length?e.pending.map(person=>`<div class="member-row">${avatar(person,true)}<div class="details"><strong><button class="btn text" data-action="view-user" data-id="${person.id}">${displayName(person)} ${verificationBadge(person)}</button></strong><small>${adminAccount(person)?'Administrator':trust(person.rating)}</small></div><button class="btn primary tiny" data-action="approve-request" data-id="${person.id}">Accept</button><button class="btn outline tiny" data-action="decline-request" data-id="${person.id}">Decline</button></div>`).join(''):'<p class="hint">No pending requests.</p>'}`:'';
 const controls=e.status==='cancelled'?'<span class="pill social">Cancelled</span>':e.isHost?`${canEdit?`<button class="btn outline" data-action="edit-event">${icon('edit')} Edit</button>`:''}${!ended?`<button class="btn danger" data-action="cancel-event">Cancel event</button>`:''}`:mine&&!ended?`<button class="btn outline" data-action="leave" data-id="${e.id}">Leave event</button>`:e.requested?`<button class="btn outline" data-action="leave" data-id="${e.id}">Cancel join request</button>`:e.waitlisted?`<button class="btn outline" data-action="leave" data-id="${e.id}">Leave waitlist (${e.waitPosition})</button>`:e.canJoin?`<button class="btn primary" data-action="join" data-id="${e.id}">${e.joinPolicy==='closed'?'Request to join':e.capacity>0&&e.memberCount>=e.capacity?'Join waitlist':'Join event'}</button>`:`<span class="hint">${ended?'Session completed':inProgress?'In Progress · Joining closed':e.state==='removed'?'Organizer removed you':'Not available to join'}</span>`;
 modal(e.title,{html:`${e.quick?'⚡ Quick meetup':h(e.category)} · Hosted by ${hostDisplay(e)}`},`<div class="row-info">${icon('calendar')} ${h(eventScheduleText(e))}</div><div class="row-info">${icon('pin')} ${h(e.location)}</div><div class="row-info">${icon('users')} ${e.memberCount}${e.capacity?' / '+e.capacity:''} participants · ${e.joinPolicy==='closed'?'Host approval required':'Open to join'}${!e.capacity?' · Unlimited places':''}</div>${!e.quick&&e.category==='Study'&&(e.course||e.topic||e.difficulty||e.studyFormat)?`<div class="event-tags">${[e.course,e.topic,e.difficulty,e.studyFormat].filter(Boolean).map(x=>`<span class="detail-chip">${h(x)}</span>`).join('')}</div>`:''}<p>${h(e.description||'No description provided.')}</p><div class="form-actions" style="margin:14px 0 0">${controls}${!ended?`<button class="btn outline saved-action ${e.saved?'on':''}" data-action="save-event" data-id="${h(e.id)}">${icon('bookmark')} ${e.saved?'Saved':'Save'}</button>`:''}${!e.isHost&&!e.hostModerator?`<button class="btn text" data-action="report-event" data-id="${h(e.id)}">Report event</button>`:''}</div>${e.waitCount?`<p class="hint">${e.waitCount} student(s) on the automatic waitlist.</p>`:''}${pending}<div class="separator"></div><h3>Participants (${e.memberCount})</h3><div class="user-list">${rows}</div>${mine?`<div class="separator"></div><h3>${icon('message')} Event discussion</h3><button type="button" id="olderChatButton" class="btn outline tiny chat-older-button" data-action="older-chat" hidden>Load earlier messages</button><div id="chatMessages" class="chat-box"><span class="hint">Loading discussion...</span></div>${e.status==='active'&&!ended?`<form id="chatForm" class="chat-form"><input class="field" name="body" maxlength="600" placeholder="Message other participants..." required/><button class="btn primary" type="submit">Send</button></form>`:''}${canRate?`<p class="hint">${icon('star')} This session has ended. You may anonymously rate other participants above.</p>`:''}`:`<p class="hint">${e.requested?'Waiting for the host to approve your request.':''}</p>`}`,true,fullTag(e),'event-detail-modal');
 if(mine)loadChat(e.id);
}
// Event discussions load 80 messages at a time to keep completed-event dialogs smooth.
// Older messages remain accessible to any joined participant, including late joiners.
let chatLoading=false,chatWindow=null;
const CHAT_PAGE_SIZE=80;
async function loadChat(eventId,{quiet=false,older=false}={}){
 if(chatLoading)return;
 chatLoading=true;
 try{
   const box=document.getElementById('chatMessages');
   if(!box||state.selectedEvent?.id!==eventId)return;
   if(!chatWindow||chatWindow.eventId!==eventId)chatWindow={eventId,rows:[],total:0,latestKey:''};
   const beforeScroll=box.scrollTop,beforeHeight=box.scrollHeight;
   const offset=older?chatWindow.rows.length:0;
   const out=await api('/events/'+eventId+'/messages?limit='+CHAT_PAGE_SIZE+(older?'&offset='+offset:''));
   if(!box.isConnected||state.selectedEvent?.id!==eventId)return;
   const newLatest=out.messages.map(m=>m.id).join('|')+'|'+String(out.total??'');
   if(quiet&&!older&&chatWindow.latestKey===newLatest)return;
   if(older){
     const known=new Set(chatWindow.rows.map(m=>m.id));
     for(const m of out.messages)if(!known.has(m.id)){chatWindow.rows.push(m);known.add(m.id);}
   }else{
     // Refresh the recent page while keeping older messages already loaded.
     // When new messages arrive, the last item from the old first page shifts
     // to the next page and must not silently disappear from the conversation.
     const newIds=new Set(out.messages.map(m=>m.id));
     const olderThanRecent=out.messages.at(-1)?.createdAt??Number.POSITIVE_INFINITY;
     const cachedOlder=chatWindow.rows.filter((m,i)=>!newIds.has(m.id)&&(
       Number(out.total)>=chatWindow.total || i>=CHAT_PAGE_SIZE || m.createdAt<olderThanRecent));
     chatWindow.rows=[...out.messages,...cachedOlder];
     chatWindow.latestKey=newLatest;
   }
   chatWindow.total=Number(out.total)||0;
   const more=document.getElementById('olderChatButton');
   if(more)more.hidden=chatWindow.rows.length>=chatWindow.total;
   const all=[...chatWindow.rows].reverse();
   const signature=all.map(m=>m.id).join('|');
   if(box.dataset.chatSignature!==signature){
     const atBottom=box.scrollTop+box.clientHeight>=box.scrollHeight-44;
     box.innerHTML=all.length?all.map(m=>`<div class="chat-msg"><strong>${displayName(m)} ${verificationBadge(m)}</strong> <span>${h(dt(m.createdAt))}</span><div>${h(m.body)}</div>${m.userId!==state.user?.id&&!adminAccount(m)?`<button class="btn text tiny" data-action="report-message" data-id="${h(m.id)}">Report</button>`:''}</div>`).join(''):'<span class="hint">No messages yet. Say hello!</span>';
     box.dataset.chatSignature=signature;
     if(older)box.scrollTop=beforeScroll+(box.scrollHeight-beforeHeight);
     else if(atBottom||!quiet)box.scrollTop=box.scrollHeight;
   }
   if(!older){
     await api('/events/'+eventId+'/messages/read',{method:'POST',body:{}});
     const notices=state.notifications.filter(n=>n.eventId===eventId&&n.kind==='message'&&!n.readAt);
     if(notices.length){const updated=Date.now();for(const n of notices)n.readAt=updated;state.unread=Math.max(0,state.unread-notices.length);}refreshBellCount();
   }
 }catch(e){if(!quiet)toast(e.message,true);}finally{chatLoading=false;}
}
function rateModal(userId){const target=state.selectedEvent?.members.find(m=>m.id===userId);if(!target||adminAccount(target))return;modal('Rate '+target.name,'Anonymous · Within 7 days after the session',`<p>How trustworthy and respectful was this participant during the session? Rate from 1 (poor) to 10 (excellent).</p><form id="rateForm"><input type="hidden" name="target" value="${h(userId)}"/><div class="rating-choice">${Array.from({length:10},(_,i)=>i+1).map(n=>`<label><input required type="radio" name="score" value="${n}" style="position:absolute;opacity:0;pointer-events:none"/><span class="rate-btn" data-score="${n}">${n}</span></label>`).join('')}</div><p class="rating-hint">The rated student and other members won't see who submitted a rating. Profile averages are shown from the first rating. You can update your rating.</p><button class="btn primary block" type="submit">Submit anonymous rating</button></form>`);}
function photoForm(){
 const eligible=state.myEvents.filter(e=>e.status==='active'&&e.endAt<=Date.now()&&e.state==='joined'&&(!e.photoPosted||state.moderator));
 modal('Share a campus moment','',`<form id="photoForm" class="form-grid"><div class="form-field wide"><label>Activity (optional)</label><select class="field pretty-select-input" name="eventId"><option value="">No event</option>${eligible.map(e=>`<option value="${h(e.id)}">${h(e.title)} · ${h(dt(e.startAt))}</option>`).join('')}</select></div><div class="form-field wide"><label>Photo (JPEG, PNG or WebP)</label><div class="moment-file-picker"><label for="momentPhotoInput" class="moment-file-button">${icon('image')} Choose a photo</label><span id="momentSelectedFile" class="moment-file-name" role="status" aria-live="polite">No file selected</span><input id="momentPhotoInput" class="moment-photo-input" name="photo" type="file" accept="image/*" required aria-label="Choose a Campus Moment photo"/></div>${state.moderator?'':`<small class="form-help">Maximum 3 photos per day per student (Armenia time). Deleting a photo does not reset today's limit.</small>`}</div><div class="form-field wide"><label>Caption (optional)</label><textarea class="field" name="caption" maxlength="250" placeholder="A little moment from campus..."></textarea></div><div class="form-field wide"><p class="upload-retry-status" id="photoUploadStatus" role="status" aria-live="polite" hidden></p><button class="btn primary block" type="submit">${icon('camera')} Share moment</button></div></form>`);
}
// Asynchronous JPEG encoding reduces main-thread pauses when a user shares a large image.
function jpegCanvasDataUrl(canvas,quality){return new Promise((resolve,reject)=>{
 if(typeof canvas.toBlob!=='function'){try{resolve(canvas.toDataURL('image/jpeg',quality));}catch(error){reject(error);}return;}
 canvas.toBlob(blob=>{
   if(!blob){reject(new Error('Image compression failed.'));return;}
   const reader=new FileReader();reader.onload=()=>resolve(reader.result);
   reader.onerror=()=>reject(new Error('Image compression failed.'));
   reader.readAsDataURL(blob);
 },'image/jpeg',quality);
});}
function avatarToJpeg(file){return new Promise((resolve,reject)=>{if(!file||file.size>25*1024*1024)return reject(new Error('Choose an image under 25 MB.'));const url=URL.createObjectURL(file),img=new Image();img.onload=async()=>{try{if(img.width<64||img.height<64||img.width*img.height>100000000)throw new Error('Picture dimensions are unsupported.');const canvas=document.createElement('canvas');canvas.width=384;canvas.height=384;const side=Math.min(img.width,img.height);canvas.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,384,384);const data=await jpegCanvasDataUrl(canvas,.77);if(data.length>550000)throw new Error('Choose a smaller profile image.');resolve(data);}catch(error){reject(error);}finally{URL.revokeObjectURL(url);}};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Image could not be opened.'));};img.src=url;});}
function imgToJpeg(file){return new Promise((resolve,reject)=>{if(!file||file.size>25*1024*1024)return reject(new Error('Please choose an image under 25 MB.'));const url=URL.createObjectURL(file),image=new Image();image.onload=async()=>{try{if(image.width<200||image.height<150||image.width*image.height>100000000)throw new Error('Photo dimensions are unsupported.');const size=Math.min(1,1600/Math.max(image.width,image.height));const canvas=document.createElement('canvas');canvas.width=Math.round(image.width*size);canvas.height=Math.round(image.height*size);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);const data=await jpegCanvasDataUrl(canvas,.79);if(data.length>5500000)throw new Error('Photo too large after compression.');resolve(data);}catch(e){reject(e);}finally{URL.revokeObjectURL(url);}};image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Unsupported image.'));};image.src=url;});}
function showNotifications(){modal('Notifications','Event changes, waitlists, messages, and reminders.',`<div class="notice-list">${state.notifications.length?state.notifications.map(n=>`<button class="notice-row ${n.readAt?'':'unread'}" data-action="notification-open" data-id="${h(n.id)}"><span>${h(n.message)}</span><small>${h(dt(n.createdAt))}</small></button>`).join(''):'<p class="hint">No notifications yet.</p>'}</div><div class="form-actions notice-actions"><button class="btn outline" data-action="read-notifications" ${state.unread?'':'disabled'}>Mark all as read</button><button class="btn outline notice-clear" data-action="clear-notifications" ${state.notifications.length?'':'disabled'}>${icon('trash')} Clear all</button></div>`,false,'','notification-modal');}
function safetyModal(type,id){modal('Report '+type,'Describe your concern. Moderators will review it.',`<form id="safetyForm"><input name="type" type="hidden" value="${h(type)}"/><input name="targetId" type="hidden" value="${h(id)}"/><div class="form-field"><label>Reason for report</label><textarea class="field" name="reason" minlength="5" maxlength="350" required placeholder="Harassment, misinformation, spam, inappropriate behavior..."></textarea></div><button class="btn danger" type="submit">Submit report</button></form>`);}
function reportModal(id){modal('Report a photo','Reports temporarily hide a photo until moderator review.',`<form id="reportForm"><input type="hidden" name="id" value="${h(id)}"/><div class="form-field"><label>What is the issue?</label><textarea class="field" name="reason" minlength="5" maxlength="350" required placeholder="Missing consent, harassment, inappropriate content..."></textarea></div><div class="form-actions"><button type="submit" class="btn danger">Submit report</button></div></form>`);}
async function viewUser(id){const {user:u}=await api('/users/'+id);state.profileTarget=u;modal(u,'Member profile',`<div style="text-align:center">${avatar(u)}<h3>${displayName(u)} ${verificationBadge(u)}</h3><p class="member-email-state ${u.emailVerified?'verified':'unverified'}">${u.emailVerified?'✓ Verified AUA email':'AUA email not verified'}</p><p>${h([u.major,u.year].filter(Boolean).join(' · ')||'FindAUA member')}</p><p>${h(u.bio||'No bio yet.')}</p>${adminAccount(u)?'':`<div class="trust" style="justify-content:center">${icon('star')} ${trust(u.rating)}</div>`}${u.id!==state.user.id&&!adminAccount(u)?`<div class="form-actions" style="justify-content:center"><button class="btn outline" data-action="block-user" data-id="${h(u.id)}">Block</button><button class="btn danger" data-action="report-user" data-id="${h(u.id)}">Report</button></div>`:''}</div>`);}
async function loadAdminReports(append=false){
 if(!hasAdminScope('reports'))return;
 const target=document.getElementById('moderation-list');if(!target)return;
 const offset=append?state.adminReportNext:null;if(append&&offset===null)return;
 const {reports,nextOffset}=await api('/mod/reports'+(append?'?offset='+offset:''));state.adminReportNext=nextOffset??null;
 const rows=reports.map(r=>`<div class="admin-item"><div class="admin-item-heading"><strong>Reported ${h(r.target_type)}: ${h(r.caption||r.reportedMessage||r.reportedComment||r.reportedName||r.reportedEvent||'content')}</strong><small>${h(r.reason)}</small><small>${h(dt(r.created_at))}</small></div><div class="admin-controls">${r.target_type==='moment'?`<button class="btn outline tiny" data-action="approve-moment" data-id="${h(r.target_id)}">Restore photo</button><button class="btn danger tiny" data-action="admin-remove-photo" data-id="${h(r.target_id)}">Remove photo</button>`:''}${r.target_type==='message'?`<button class="btn danger tiny" data-action="${r.target_type==='message'?'admin-remove-message':'admin-remove-comment'}" data-id="${h(r.target_id)}">Remove ${h(r.target_type)}</button>`:''}${r.target_type==='event'?`<button class="btn danger tiny" data-action="admin-remove-event" data-id="${h(r.target_id)}" title="Deletes this event immediately">Remove event</button>`:''}${r.target_type==='user'?`<button class="btn outline tiny" data-action="admin-restrict" data-id="${h(r.target_id)}" data-blocked="1">Restrict posting</button>`:''}<button class="btn outline tiny" data-action="resolve-report" data-id="${h(r.id)}">Mark reviewed</button></div></div>`).join('');
 if(!append)target.innerHTML=rows||empty('Nothing to review','No pending reports.');
 else{target.querySelector('.load-more')?.remove();target.insertAdjacentHTML('beforeend',rows);}
 if(state.adminReportNext!==null)target.insertAdjacentHTML('beforeend','<button class="btn outline load-more" data-action="admin-more-reports">Load more reports</button>');
}
// Load only the visible admin accordion panels. The previous allSettled() call
// hid loader errors, leaving "Loading..." on-screen forever. Each panel now
// reports its own error and offers a retry without exposing private data.
const adminPanelTargets={overview:'admin-overview',reports:'moderation-list',events:'admin-events',photos:'admin-photos',messages:'admin-messages',students:'admin-users',audit:'admin-audit',bans:'admin-bans',team:'admin-team'};
async function loadAdminSection(key,{force=false}={}){
 const fold=document.querySelector(`.admin-fold[data-admin-fold="${key}"]`);
 if(!fold||!fold.open||!state.moderator)return;
 if(fold.dataset.loading==='1'||(!force&&fold.dataset.loaded==='1'))return;
 const target=document.getElementById(adminPanelTargets[key]||'');
 if(!target)return;
 const loaders={overview:loadAdminOverview,reports:loadAdminReports,events:()=>loadAdminEvents(state.adminEventQuery||''),photos:()=>loadAdminContent('moments'),messages:()=>loadAdminContent('messages'),students:()=>loadAdminUsers(state.adminUserQuery||''),audit:loadAdminAudit,bans:()=>loadAdminBans(state.adminBanQuery||''),team:loadAdminTeam};
 const loader=loaders[key];if(!loader)return;
 fold.dataset.loading='1';
 try{
  await loader();
  if(fold.isConnected)fold.dataset.loaded='1';
 }catch(err){
  // Never leave sections stuck on Loading after an API, permission or rendering error.
  if(fold.isConnected){
   fold.dataset.loaded='0';
   target.innerHTML=`<div class="admin-load-error" role="alert"><span>Could not load this section: ${h(err.message||'Request failed.')}</span><button type="button" class="btn outline tiny" data-action="admin-retry-section" data-id="${h(key)}">Retry</button></div>`;
  }
  console.error('FindAUA Admin Center section error:',key,err);
 }finally{if(fold.isConnected)fold.dataset.loading='0';}
}
async function loadModeration({force=true}={}){
 if(!state.moderator)return;
 await Promise.all([...document.querySelectorAll('.admin-fold[open]')].map(fold=>loadAdminSection(fold.dataset.adminFold,{force})));
}
async function submitForm(form){const fd=new FormData(form);switch(form.getAttribute('id')){
 case 'authForm':{
  const mode=state.authMode,input={email:String(fd.get('email')||'').trim().toLowerCase()};state.authEmail=input.email;
  if(['register','login','reset'].includes(mode))input.password=String(fd.get('password')||'');
  if(mode==='otp'){input.email=state.otpPending?.email||'';input.password=state.otpPending?.password||'';input.otp=String(fd.get('otp')||'');}
  if(mode==='register'){input.name=String(fd.get('name')||'');}
  if(mode==='reset')input.code=String(fd.get('code')||'');
  const endpoint=({register:'register',login:'login',recover:'request-reset',reset:'reset',otp:'login'})[mode];
  let result;try{result=await api('/auth/'+endpoint,{method:'POST',body:input});}catch(err){if(mode==='login'&&err.code==='SECOND_FACTOR_REQUIRED'){state.otpPending={email:input.email,password:input.password};state.authMode='otp';render();return;}throw err;}
  if(mode==='recover'){state.authMode='reset';render();toast(result.message||'Check your inbox.');break;}
  if(mode==='reset'){state.authMode='login';render();toast('Password reset. Sign in with your new password.');break;}
  state.otpPending=null;
  const session=await api('/session');state.user=session.user;state.moderator=!!session.user?.moderator;state.view='discover';await refresh();render();restartLiveUpdates();toast('Welcome to FindAUA!');break;
 }
 case 'adminPhotoSearchForm':{await loadAdminContent('moments',String(fd.get('query')||''));break;}
 case 'adminMessageSearchForm':{await loadAdminContent('messages',String(fd.get('query')||''));break;}
 case 'adminBanSearchForm':{await loadAdminBans(String(fd.get('query')||''));break;}
 case 'adminBanUnblockForm':{const email=String(fd.get('email')||'').trim();await api('/admin/bans/unban',{method:'POST',body:{email}});await loadAdminBans();await loadAdminAudit();toast('Email unlocked for new registration.');break;}
 case 'adminSearchForm':{await loadAdminUsers(String(fd.get('query')||''));break;}
 case 'adminEventSearchForm':{await loadAdminEvents(String(fd.get('query')||''));break;}
 case 'manageAdminForm':{const scopes=fd.getAll('scope');const result=await api('/admin/team/'+encodeURIComponent(String(fd.get('id'))),{method:'POST',body:{scopes}});state.modal=null;render();toast(scopes.length?'Administrator permissions saved. The student must sign in again.':'Administrator access revoked.');break;}
 case 'emailVerifyForm':{await api('/profile/email-verification/confirm',{method:'POST',body:{code:String(fd.get('code')||'')}});state.user=(await api('/session')).user;state.modal=null;render();toast('AUA email verified.');break;}
 case 'confirmAdmin2faForm':{const result=await api('/profile/admin-2fa/confirm',{method:'POST',body:{code:String(fd.get('code')||'')}});state.modal=null;if(result.promoted){state.user=null;state.moderator=false;state.view='discover';state.guestView='auth';state.authMode='login';state.authEmail='';render();toast('Admin access activated. Sign in again with your password and authenticator code.');}else{state.user=(await api('/session')).user;render();toast('Authenticator enabled.');}break;}
 case 'avatarForm':{const input=form.querySelector('input[type=file]');if(input)input.disabled=true;try{const image=await avatarToJpeg(fd.get('photo'));await api('/profile/avatar',{method:'PATCH',body:{image}});state.user=(await api('/session')).user;render();toast('Profile picture updated.');}finally{if(input?.isConnected)input.disabled=false;}break;}
 case 'profileForm':{await api('/profile',{method:'PATCH',body:{name:fd.get('name'),major:fd.get('major'),year:fd.get('year'),bio:fd.get('bio')}});state.user=(await api('/session')).user;render();toast('Profile saved.');break;}
 case 'eventForm':{
  const quick=fd.get('quick')==='true';
   let startDate,endDate;
  let scheduleDates=[];
  if(quick){
    const slot=Number(fd.get('quickStart'));
    if(!Number.isSafeInteger(slot)||slot%900000!==0)throw new Error('Choose a valid quick meetup time.');
    startDate=new Date(slot);endDate=new Date(slot+3600000);
    if(slot<Date.now()+60000||slot>Date.now()+24*3600000)throw new Error('Quick meetups must begin within the next 24 hours.');
  }else{
    const day=String(fd.get('startDate')),startTime=String(fd.get('startTime')),endTime=String(fd.get('endTime'));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime))throw new Error('Choose a valid day and 24-hour times.');
    if(day<auaToday()||day>auaYearEnd()||endTime<=startTime)throw new Error('Choose a future date and an end time after start time.');
    scheduleDates=fd.get('dailyRepeat')==='on'?chosenDays().sort():[day];
    if(fd.get('dailyRepeat')==='on'&&(scheduleDates.length<2||scheduleDates[0]!==day))throw new Error('Choose at least two dates using the calendar.');
    if(scheduleDates.some(d=>d<auaToday()||d>auaYearEnd()))throw new Error('All chosen days must be within this year.');
    startDate=new Date(auaTimestamp(day,startTime));endDate=new Date(auaTimestamp(scheduleDates.at(-1),endTime));
  }
  if(!Number.isFinite(startDate.getTime())||!Number.isFinite(endDate.getTime())||endDate<=startDate)throw new Error('End time must be after start time.');
  if(fd.get('locationPreset')==='custom'&&!String(fd.get('customLocation')||'').trim())throw new Error('Enter your location.');
  const b={title:fd.get('title'),category:quick?'Social':fd.get('category'),description:quick?'':fd.get('description'),location:fd.get('locationPreset')==='custom'?String(fd.get('customLocation')||'').trim():fd.get('locationPreset'),capacity:fd.get('sizeType')==='unlimited'?0:Number(fd.get('capacityNumber')),joinPolicy:fd.get('joinPolicy'),startAt:startDate.toISOString(),endAt:endDate.toISOString(),quick,scheduleDates,course:'',topic:'',difficulty:'',studyFormat:'',socialActivity:''};
  const id=fd.get('eventId');const r=await api(id?'/events/'+id:'/events',{method:id?'PATCH':'POST',body:b});state.modal=null;toast(id?'Event updated.':'Event created!');await refreshEventState();render();try{sessionStorage.removeItem('findaua-form');}catch{}saveUiLocation();if(r.event)try{await eventDetails(r.event.id);}catch(err){console.warn('Event created; details can be opened from Discover:',err);}break;
 }
 case 'chatForm':{const e=state.selectedEvent;await api('/events/'+e.id+'/messages',{method:'POST',body:{body:fd.get('body')}});form.reset();await loadChat(e.id);break;}
 case 'rateForm':{const score=Number(fd.get('score'));if(!score)throw new Error('Choose a star rating first.');await api('/events/'+state.selectedEvent.id+'/rate',{method:'POST',body:{userId:fd.get('target'),score}});state.modal=null;await refresh();state.user=(await api('/session')).user;render();toast('Anonymous rating saved.');break;}
 case 'photoForm':{
   // A full server queue is a temporary condition, not a lost photo. Keep the
   // file input and all form values intact so students can retry manually.
   const status=document.getElementById('photoUploadStatus');
   const button=form.querySelector('[type="submit"]');
   if(status){status.hidden=false;status.textContent='Preparing photo...';}
   const file=fd.get('photo');await new Promise(resolve=>requestAnimationFrame(resolve));const image=await imgToJpeg(file);
   if(status)status.textContent='Uploading photo...';
   const payload={eventId:fd.get('eventId')||null,caption:fd.get('caption')||'',publicConsent:true,image};
   try{
     for(let attempt=0;;attempt++){
       try{await api('/moments',{method:'POST',body:payload});break;}
       catch(err){
         const transient=!err.status||err.status===502||err.status===504;
         const busy=err.status===503&&err.code==='UPLOAD_BUSY';
         if((!busy&&!transient)||attempt>=2)throw err;
         const delay=Math.min(3000,Math.max(500,(err.retryAfter||1)*1000))*(attempt===0?1:1.5);
         if(status)status.textContent=busy?`Photo queue is busy. Retrying (${attempt+1}/2)...`:`Connection hiccup. Retrying upload (${attempt+1}/2)...`;
         await new Promise(ok=>setTimeout(ok,delay));
       }
     }
   }catch(err){
     if(status){status.hidden=false;status.textContent=err.code==='UPLOAD_BUSY'?'Upload queue is still busy. Your photo is safe here; tap Retry upload.':'Upload failed. Your selected photo is still here.';}
     if(button&&button.isConnected)button.innerHTML=`${icon('camera')} Retry upload`;
     throw err;
   }
   state.modal=null;toast('Moment shared!');await refreshMomentsFast();state.view='moments';render();saveUiLocation();break;
 }
 case 'safetyForm':{await api('/reports',{method:'POST',body:{type:fd.get('type'),targetId:fd.get('targetId'),reason:fd.get('reason')}});state.modal=null;render();toast('Report submitted to moderators.');break;}
 case 'reportForm':{await api('/moments/'+fd.get('id')+'/report',{method:'POST',body:{reason:fd.get('reason')}});state.modal=null;await refresh();render();toast('Report received. The photo is hidden pending review.');break;}
 }}
async function handleClick(el){const event=el.closest('[data-action], [data-nav], [data-category]');if(!event)return;
 if(event.dataset.action==='open-day-picker'){openDayPicker('multiple');return;}
 if(event.dataset.action==='open-start-day-picker'){openDayPicker(document.getElementById('dailyRepeat')?.checked?'multiple':'single');return;}
 if(event.dataset.action==='open-time-picker'){openTimePicker(event.dataset.field);return;}
 if(event.dataset.action==='close-time-picker'){closeTimePicker();return;}
 if(event.dataset.action==='choose-quick-day'){const picker=document.getElementById('timePicker');if(picker?.dataset.field==='quickStart')chooseQuickTimeValue(picker,'day',event.dataset.day);return;}
 if(event.dataset.action==='confirm-time'){confirmTime();return;}
 if(event.dataset.action==='choose-time-hour'||event.dataset.action==='choose-time-minute'){const picker=document.getElementById('timePicker');if(!picker||event.disabled)return;const kind=event.dataset.action==='choose-time-hour'?'hour':'minute';if(picker.dataset.field==='quickStart'){chooseQuickTimeValue(picker,kind,event.dataset.value);return;}picker.dataset[kind]=event.dataset.value;const list=document.getElementById(kind==='hour'?'timeHourList':'timeMinuteList');list.querySelectorAll('.time-picker-choice').forEach(b=>{const on=b.dataset.value===picker.dataset[kind];b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));});timePreview(picker);return;}
 if(event.dataset.action==='close-day-picker'){closeDayPicker();return;}
 if(event.dataset.action==='confirm-days'){confirmDays();return;}
 if(event.dataset.action==='day-previous'||event.dataset.action==='day-next'){
  const picker=document.getElementById('dayPicker'),month=picker?.dataset.month;if(!month)return;
  const d=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1+(event.dataset.action==='day-next'?1:-1),1));
  const next=d.toISOString().slice(0,7);if(next>=auaToday().slice(0,7)&&next<=auaYearEnd().slice(0,7)){picker.dataset.month=next;renderDayPicker();}return;
 }
 if(event.dataset.action==='toggle-day'){
  const picker=document.getElementById('dayPicker'),day=event.dataset.day;if(!picker||!day||day<auaToday()||day>auaYearEnd())return;
  const dates=picker.dataset.mode==='single'?new Set():new Set(JSON.parse(picker.dataset.draft||'[]'));if(dates.has(day))dates.delete(day);else dates.add(day);
  picker.dataset.draft=JSON.stringify([...dates].sort());renderDayPicker();return;
 }
 const link=event.dataset;
 if(link.nav){nav(link.nav);return;}
 if(link.category){state.category=link.category;await reloadEventFeed();render();return;}
 const id=link.id;
 if(!state.user&&['join','save-event','create','quick-create','notifications','post-photo','like','report-moment','report-event','view-user','report-user','read-notifications','clear-notifications'].includes(link.action)){openSignIn();return;}
 switch(link.action){
 case 'reload':location.reload();break;
 case 'giveaway':await refreshGiveaway();showGiveaway();break;
 case 'giveaway-join':{await api('/giveaway/join',{method:'POST',body:{}});await refreshGiveaway();showGiveaway();toast('You joined the giveaway!');break;}
 case 'view-streak':modal('Your photo streak','Post on weekdays to keep your streak going.',`<div class="streak-explainer"><span class="streak-hero-flame">${state.streakFrozen?'<img src="/assets/weekend-freeze-streak.png" alt="" loading="lazy" decoding="async"/>':'🔥'}</span><strong>${state.streak} ${state.streak===1?'day':'days'}</strong><p>Best streak: ${state.user?.bestStreak||0} days. The streak freezes on weekends, but you can still upload moments. Badges stay unlocked.</p></div><h3 class="milestone-title">Achievements</h3>${streakAwards(state.user?.bestStreak||0)}`);break;
 case 'request-email-verification':{const sent=await api('/profile/email-verification/request',{method:'POST',body:{}});modal('Verify your AUA email','Enter the eight-digit code sent to your registered AUA email. It expires in 10 minutes.',`<form id="emailVerifyForm"><div class="form-field"><label>Verification code</label><input class="field" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" minlength="8" maxlength="8" placeholder="8-digit code" required/></div><button type="submit" class="btn primary">Verify email</button></form><button type="button" class="btn text tiny" data-action="request-email-verification">Resend code</button>`);if(!sent.sent)toast(sent.message||'Wait before requesting another code.');else toast('Check your AUA inbox.');break;}

 case 'remove-avatar':{if(!confirm('Remove your profile picture?'))return;await api('/profile/avatar',{method:'DELETE'});state.user=(await api('/session')).user;render();toast('Profile picture removed.');break;}
 case 'admin-student-profile':await showAdminStudentProfile(id);break;
 case 'admin-manage':{if(!state.user?.adminOwner)throw new Error('Owner access required.');const scopes=JSON.parse(link.scopes||'[]');const body=`<form id="manageAdminForm"><input type="hidden" name="id" value="${h(id)}"/><div class="form-field wide">${['reports','events','photos','messages','users','ratings','audit'].map(x=>`<label class="admin-scope-option"><input type="checkbox" name="scope" value="${x}" ${scopes.includes(x)?'checked':''}/> ${x[0].toUpperCase()+x.slice(1)}</label>`).join('')}</div><button type="submit" class="btn primary">Save privileges</button></form>`;modal('Admin privileges',`Assign permissions to ${link.name||'student'}. No permissions revokes access.`,body);break;}
 case 'setup-admin-2fa':{const {secret}=await api('/profile/admin-2fa/start',{method:'POST',body:{}});modal('Activate administrator access','Add this key to your authenticator app, then enter its six-digit code.',`<div class="panel"><strong>Authenticator setup key</strong><p class="admin-secret">${h(secret)}</p><small>Keep this key private. Do not share screenshots.</small></div><form id="confirmAdmin2faForm"><label class="form-field">Six-digit code<input class="field" name="code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6"/></label><button class="btn primary" type="submit">Confirm authenticator</button></form>`);break;}
 case 'more-events':await moreEvents();break;
 case 'more-moments':await moreMoments();break;
 case 'admin-unban':{await api('/admin/bans/unban',{method:'POST',body:{email:link.email}});await loadAdminBans();await loadAdminAudit();toast('Email unlocked for new registration.');break;}
 case 'admin-more-bans':await loadAdminBans(state.adminBanQuery||'',true);break;
 case 'admin-retry-section':await loadAdminSection(id,{force:true});break;
 case 'admin-refresh-overview':await loadAdminOverview();toast('Launch overview refreshed.');break;
 case 'admin-more-team':await loadAdminTeam(true);break;
 case 'admin-more-audit':await loadAdminAudit(true);break;
 case 'admin-more-reports':await loadAdminReports(true);break;
 case 'admin-more-ratings':await showAdminRatings(id,true);break;
 case 'admin-history-more':{
   const section=String(link.section||''),offset=Number(link.offset||0);
   if(state.adminStudentHistory?.id!==id||!state.adminStudentHistory.formatters[section])throw new Error('Open the student profile again.');
   const result=await api('/admin/users/'+encodeURIComponent(id)+'/activity?section='+encodeURIComponent(section)+'&offset='+offset);
   const target=document.getElementById('admin-history-'+section);if(!target)return;
   target.querySelector('.load-more')?.remove();
   const fmt=state.adminStudentHistory.formatters[section];
   target.insertAdjacentHTML('beforeend',result.items.map(item=>`<div>${h(fmt(item))}</div>`).join(''));
   if(result.nextOffset!==null)target.insertAdjacentHTML('beforeend',`<button class="btn outline tiny load-more" data-action="admin-history-more" data-id="${h(id)}" data-section="${h(section)}" data-offset="${result.nextOffset}">Load more</button>`);
   break;
 }
 case 'admin-more-events':await loadAdminEvents(state.adminEventQuery,true);break;
 case 'admin-refresh-photos':await loadAdminContent('moments');break;
 case 'admin-more-content':await loadAdminContent(link.type,String(link.query||''),true);break;
 case 'admin-more-users':await loadAdminUsers(state.adminUserQuery,true);break;
 case 'open-auth':openSignIn('login');break;
 case 'open-register':openSignIn('register');break;
 case 'back-home':state.guestView='feed';state.view='discover';render();window.scrollTo(0,0);break;
 case 'toggle-auth':state.authMode=state.authMode==='register'?'login':'register';render();break;
 case 'forgot-password':state.authMode='recover';render();break;
 case 'return-signin':state.otpPending=null;state.authMode='login';render();break;
 case 'signout':await api('/auth/logout',{method:'POST',body:{}});state.user=null;state.modal=null;state.view='discover';state.guestView='feed';state.authMode='login';await refreshPublic();render();restartLiveUpdates();bye();break;
 case 'create':showEventForm();break;
 case 'quick-create':showEventForm(null,true);break;
 case 'notifications':showNotifications();break;
 case 'older-chat':await loadChat(state.selectedEvent?.id,{older:true});break;
 case 'close-modal':closeModal();break;
 case 'details':await eventDetails(id);break;
 case 'join':{
 const result=await api('/events/'+id+'/join',{method:'POST',body:{}});
 toast(result.requested?'Join request sent to the host.':result.waitlisted?'Event is full. Added to the automatic waitlist.':'You joined the event.');
 await refreshEventState();render();
 try{await eventDetails(id);}catch(err){console.warn('Event details will refresh later:',err);}
 break;
 }
 case 'leave':{if(!confirm('Leave this activity, request or waitlist?'))return;await api('/events/'+id+'/leave',{method:'POST',body:{}});toast('Your place or request has been cancelled.');state.modal=null;await refreshEventState();render();break;}
 case 'remove':{const reason=prompt('Reason for removing this participant (shared with them):');if(reason===null)return;if(reason.trim().length<5)throw new Error('Please provide a reason of at least 5 characters.');await api('/events/'+state.selectedEvent.id+'/remove/'+id,{method:'POST',body:{reason}});state.selectedEvent=(await api('/events/'+state.selectedEvent.id)).event;await refresh();showEventDetails();toast('Participant removed.');break;}
 case 'approve-request':{await api('/events/'+state.selectedEvent.id+'/request/'+id+'/approve',{method:'POST',body:{}});state.selectedEvent=(await api('/events/'+state.selectedEvent.id)).event;await refresh();showEventDetails();toast('Request accepted. Participant notified.');break;}
 case 'decline-request':{await api('/events/'+state.selectedEvent.id+'/request/'+id+'/decline',{method:'POST',body:{}});state.selectedEvent=(await api('/events/'+state.selectedEvent.id)).event;await refresh();showEventDetails();toast('Request declined. No notification sent.');break;}
 case 'save-event':{
 const current=state.selectedEvent?.id===id?state.selectedEvent:([ ...state.events,...state.savedEvents,...state.waitlistedEvents,...state.myEvents].find(x=>x.id===id));
 const r=await api('/events/'+id+'/save',{method:'POST',body:current?{saved:!current.saved}:{}});
 toast(r.saved?'Saved in My Activities.':'Removed from saved events.');
 const cached=[...state.events,...state.myEvents,...state.savedEvents,...state.waitlistedEvents].filter(x=>x.id===id);
 cached.forEach(x=>{x.saved=r.saved;});
 await refreshEventState();
 if(state.selectedEvent?.id===id){
  try{state.selectedEvent=(await api('/events/'+id)).event;}catch(err){console.warn('Saved event details refresh deferred:',err);state.selectedEvent.saved=r.saved;}
  if(state.modal)showEventDetails();else render();
 }else render();
 break;
 }
 case 'block-user':{if(!confirm('Block this member? You will not see their hosted events.'))return;await api('/users/'+id+'/block',{method:'POST',body:{}});state.modal=null;await refresh();render();toast('Member blocked.');break;}
 case 'unblock':{await api('/users/'+id+'/block',{method:'DELETE'});await refresh();render();toast('Member unblocked.');break;}
 case 'report-event':safetyModal('event',id);break;
 case 'report-user':safetyModal('user',id);break;
 case 'read-notifications':{await api('/notifications/read',{method:'POST',body:{all:true}});const at=Date.now();for(const n of state.notifications)n.readAt=n.readAt||at;state.unread=0;showNotifications();toast('All notifications marked as read.');break;}
 case 'clear-notifications':{if(!state.notifications.length)return;if(!confirm('Permanently clear all your notifications?'))return;await api('/notifications/clear',{method:'POST',body:{}});state.notifications=[];state.unread=0;showNotifications();toast('Notifications cleared.');break;}
 case 'notification-open':{const n=state.notifications.find(n=>n.id===id);if(!n)return;await api('/notifications/read',{method:'POST',body:{id}});await refresh();state.modal=null;render();if(n.eventId)await eventDetails(n.eventId);break;}
 case 'edit-event':showEventForm(state.selectedEvent);break;
 case 'cancel-event':{if(!confirm('Cancel this event for everyone?'))return;await api('/events/'+state.selectedEvent.id+'/cancel',{method:'POST',body:{}});state.modal=null;await refresh();render();toast('Event cancelled.');break;}
 case 'quick-rate':{
 const score=Number(link.score),target=link.target;
 await api('/events/'+id+'/rate',{method:'POST',body:{userId:target,score}});
 toast('Anonymous '+score+'/10 rating saved.');
 const results=await Promise.allSettled([api('/rateable'),api('/session')]);
 if(results[0].status==='fulfilled')state.rateable=results[0].value.sessions;
 if(results[1].status==='fulfilled')state.user=results[1].value.user;
 render();break;
 }
 case 'rate':rateModal(id);break;
 case 'view-user':await viewUser(id);break;
 case 'post-photo':photoForm();break;
 case 'like':{const previousMoments=state.moments,previousDay=state.currentDay,previousStreak=state.streak;const photo=state.moments.find(x=>x.id===id)||(state.winner?.id===id?state.winner:null);const result=await api('/moments/'+id+'/like',{method:'POST',body:photo?{liked:!photo.liked}:{}});if(photo)photo.liked=!!result.liked;await refreshMomentsFast();if(state.view==='moments'&&!patchMomentLikes(previousMoments,state.moments,previousDay,previousStreak))render();break;}
 case 'report-moment':reportModal(id);break;
 case 'report-message':safetyModal('message',id);break;
 case 'delete-moment':{if(!confirm('Permanently delete this photo?'))return;await api('/moments/'+id,{method:'DELETE'});state.modal=null;await refresh();render();toast('Photo deleted.');break;}
 case 'admin-remove-photo':{const reason=prompt('Optional reason for removing this photo (leave blank for FindAUA policy violation):');if(reason===null)return;await api('/admin/moments/'+id,{method:'DELETE',body:{reason}});state.modal=null;await loadModeration();toast('Photo removed.');break;}
 case 'admin-remove-message':
 case 'admin-remove-comment':{const reason=prompt('Optional reason for removing this content (leave blank for FindAUA policy violation):');if(reason===null)return;const type=link.action==='admin-remove-message'?'messages':'comments';await api('/admin/'+type+'/'+id,{method:'DELETE',body:{reason}});await loadModeration();toast('Content removed.');break;}
 case 'admin-ratings':await showAdminRatings(id);break;
 case 'admin-delete-rating':{const target=link.target;await api('/admin/ratings/'+id,{method:'DELETE'});await showAdminRatings(target);toast('Rating removed.');break;}
 case 'admin-reset':{await api('/admin/users/'+id+'/reset-ratings',{method:'POST',body:{}});await loadModeration();toast('Student ratings reset.');break;}
 case 'admin-warn':{const message=prompt('Write a private warning to this student:');if(message===null)return;if(message.trim().length<5)throw new Error('Write at least five characters.');await api('/admin/users/'+id+'/warn',{method:'POST',body:{message}});await loadAdminAudit();toast('Warning delivered.');break;}
 case 'admin-restrict':{const blocked=link.blocked==='1';await api('/admin/users/'+id+'/restrict',{method:'POST',body:{blocked}});await loadModeration();toast(blocked?'Event posting restricted.':'Student posting restored.');break;}
 case 'admin-restrict-content':{const blocked=link.blocked==='1';await api('/admin/users/'+id+'/restrict-content',{method:'POST',body:{blocked}});await loadModeration();toast(blocked?'Content posting restricted.':'Content posting restored.');break;}
 case 'admin-remove-event':{const reason=prompt('Optional reason for removing this event (leave blank for FindAUA policy violation):');if(reason===null)return;await api('/admin/events/'+id+'/remove',{method:'POST',body:{reason}});await loadModeration();toast('Event removed.');break;}
 case 'admin-delete-user':{await api('/admin/users/'+id,{method:'DELETE'});await loadModeration();toast('Student account deleted.');break;}
 case 'resolve-report':await api('/mod/reports/'+id+'/resolve',{method:'POST',body:{}});await loadModeration();toast('Report marked reviewed.');break;
 case 'approve-moment':await api('/mod/moments/'+id+'/approve',{method:'POST',body:{}});await loadModeration();toast('Photo restored.');break;
 }
}

function closePrettySelects(except){document.querySelectorAll('.pretty-select.open').forEach(node=>{if(node!==except)node.classList.remove('open');});}
function syncPrettySelect(wrapper,select){const trigger=wrapper.querySelector('.pretty-select-trigger');const value=select.options[select.selectedIndex]?.textContent||select.options[0]?.textContent||'Select';trigger.querySelector('.pretty-select-value').textContent=value;trigger.classList.toggle('placeholder',!select.value);wrapper.querySelectorAll('.pretty-option').forEach(opt=>opt.classList.toggle('selected',opt.dataset.value===select.value));}
function makePrettySelect(select){if(select.dataset.prettyReady||select.multiple)return;select.dataset.prettyReady='1';const wrapper=document.createElement('div');wrapper.className='pretty-select';select.parentNode.insertBefore(wrapper,select);wrapper.appendChild(select);select.classList.add('native-select');const trigger=document.createElement('button');trigger.type='button';trigger.className='pretty-select-trigger';trigger.innerHTML='<span class="pretty-select-value"></span><span class="pretty-chevron">'+icon('arrow')+'</span>';const menu=document.createElement('div');menu.className='pretty-select-menu';Array.from(select.children).forEach(node=>{if(node.tagName==='OPTGROUP'){const label=document.createElement('div');label.className='pretty-optgroup';label.textContent=node.label;menu.appendChild(label);Array.from(node.children).forEach(option=>{const btn=document.createElement('button');btn.type='button';btn.className='pretty-option';btn.dataset.value=option.value;btn.textContent=option.textContent;menu.appendChild(btn);});}else if(node.tagName==='OPTION'){const btn=document.createElement('button');btn.type='button';btn.className='pretty-option';btn.dataset.value=node.value;btn.textContent=node.textContent;menu.appendChild(btn);}});wrapper.append(trigger,menu);syncPrettySelect(wrapper,select);trigger.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const isOpen=wrapper.classList.contains('open');closePrettySelects(wrapper);wrapper.classList.toggle('open',!isOpen);});menu.addEventListener('click',e=>{const option=e.target.closest('.pretty-option');if(!option)return;e.preventDefault();select.value=option.dataset.value;select.dispatchEvent(new Event('change',{bubbles:true}));syncPrettySelect(wrapper,select);wrapper.classList.remove('open');});select.addEventListener('change',()=>syncPrettySelect(wrapper,select));}
function enhanceSelects(root=document){if(!root||typeof root.querySelectorAll!=='function')return;root.querySelectorAll('select.pretty-select-input, select.field, select.filter-select').forEach(select=>makePrettySelect(select));}
document.addEventListener('toggle',e=>{
 const fold=e.target;
 if(fold instanceof HTMLDetailsElement&&fold.classList.contains('admin-fold')){adminFoldState.set(fold.dataset.adminFold,fold.open);if(fold.open)loadAdminSection(fold.dataset.adminFold);}
},true);
document.addEventListener('click',e=>{if(!e.target.closest('.pretty-select'))closePrettySelects();});
const pendingClicks=new Set(),completedClicks=new Map();
const writingActions=new Set(['join','leave','save-event','approve-request','decline-request','remove','quick-rate','like','giveaway-join','block-user','unblock','delete-moment','admin-remove-photo','admin-remove-message','admin-remove-comment','admin-remove-event','admin-delete-user','admin-delete-rating','admin-reset','admin-restrict','admin-restrict-content','admin-unban','rate']);
document.addEventListener('click',e=>{
 const control=e.target.closest('[data-action]');
 if(!control||!writingActions.has(control.dataset.action)){action(()=>handleClick(e.target));return;}
 const key=[control.dataset.action,control.dataset.id||'',control.dataset.target||'',control.dataset.email||''].join(':');
 if(pendingClicks.has(key))return;
 // Prevent accidental double-toggling saved events or photo likes after a fast response.
 if(control.dataset.action==='save-event'&&Date.now()-(completedClicks.get(key)||0)<700)return;
 pendingClicks.add(key);
 if('disabled' in control)control.disabled=true;
 control.classList.add('action-working');control.setAttribute('aria-busy','true');
 action(()=>handleClick(control)).finally(()=>{
  pendingClicks.delete(key);completedClicks.set(key,Date.now());
  if(control.isConnected){if('disabled' in control)control.disabled=false;control.classList.remove('action-working');control.removeAttribute('aria-busy');}
 });
});
const pendingForms=new WeakSet();
document.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target,btn=form.querySelector('[type="submit"]');
 if(pendingForms.has(form)||btn?.disabled)return;
 pendingForms.add(form);
 if(btn){btn.disabled=true;btn.classList.add('action-working');btn.setAttribute('aria-busy','true');}
 action(()=>submitForm(form)).finally(()=>{
  pendingForms.delete(form);
  if(btn?.isConnected){btn.disabled=false;btn.classList.remove('action-working');btn.removeAttribute('aria-busy');}
 });
});
document.addEventListener('change',e=>{try{if(e.target.closest('#eventForm')){const form=document.getElementById('eventForm');const data={};for(const el of form.elements)if(el.name&&el.type!=='file')data[el.name]=el.type==='checkbox'?(el.checked?'on':'off'):el.value;sessionStorage.setItem('findaua-form',JSON.stringify({quick:form.elements.namedItem('quick')?.value==='true',draft:data}));}}catch{}
 if(e.target.id==='momentPhotoInput'){const label=document.getElementById('momentSelectedFile');if(label){const f=e.target.files?.[0];label.textContent=f?f.name:'No file selected';label.title=f?.name||'';}}
 if(e.target.id==='avatarUpload'&&e.target.files?.length){const form=e.target.closest('form');if(form)form.requestSubmit();}
 if(e.target.name==='locationPreset')updateLocationCustom();
 if(e.target.name==='dailyRepeat')updateDayRepeat();
 if(e.target.name==='startDate'){
  const date=e.target.value,box=document.getElementById('dailyRepeat');const label=document.getElementById('startDateDisplay');if(label)label.textContent=displayPickerDay(date);
  if(box?.checked){const old=chosenDays(),days=[...new Set([date,...old.slice(1)])].sort();document.getElementById('scheduleDates').value=JSON.stringify(days);document.getElementById('selectedDaysSummary').textContent=formatSelectedDates(days);}
  else{const hidden=document.getElementById('scheduleDates');if(hidden)hidden.value=JSON.stringify([date]);}
 }
 if(e.target.name==='sizeType'){const input=document.getElementById('capacityInput');if(input)input.hidden=e.target.value==='unlimited';}
 if(e.target.name==='category'&&e.target.closest('#eventForm')){
  const title=document.querySelector('#eventTitle');if(title)title.placeholder=e.target.value==='Social'?'Example: Let’s walk in Triangle Park':'Example: Calculus I midterm preparation';
 }

 if(e.target.id==='dateFilter'){state.dateFilter=e.target.value;action(async()=>{await reloadEventFeed();updateEventResults();});}
 if(e.target.id==='placeFilter'){state.placeFilter=e.target.value;action(async()=>{await reloadEventFeed();updateEventResults();});}
 if(e.target.id==='additionalFilter'){state.availableOnly=e.target.value==='available';state.joinFilter=['open','closed'].includes(e.target.value)?e.target.value:'any';action(async()=>{await reloadEventFeed();updateEventResults();});}
});
// Modal closes via its visible X button. Outside clicks and Escape preserve unfinished forms.
let findauaSearchTimer=null,searchSequence=0;
document.addEventListener('input',e=>{try{if(e.target.closest('#eventForm')){const form=document.getElementById('eventForm'),data={};for(const el of form.elements)if(el.name&&el.type!=='file')data[el.name]=el.type==='checkbox'?(el.checked?'on':'off'):el.value;sessionStorage.setItem('findaua-form',JSON.stringify({quick:form.elements.namedItem('quick')?.value==='true',draft:data}));}}catch{}if(e.target.id==='eventSearch'){state.search=e.target.value;updateEventResults();const sequence=++searchSequence;clearTimeout(findauaSearchTimer);findauaSearchTimer=setTimeout(()=>{action(async()=>{const endpoint=state.user?'/events':'/public/events';const data=await api(endpoint+eventFeedQuery());if(sequence!==searchSequence||state.view!=='discover')return;state.events=data.events;state.eventNextOffset=data.nextOffset??null;updateEventResults();});},220);} if(e.target.type==='radio'&&e.target.name==='score'){document.querySelectorAll('.rate-btn').forEach((node)=>{node.classList.toggle('selected',Number(node.dataset.score)<=Number(e.target.value));});}});
start();
setInterval(tickGiveaway,1000);
// If streaming is unavailable or a proxy buffers it, continue updating without a manual reload.
setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastLiveSignal>60000)scheduleLiveRefresh(['events','moments','notifications','giveaway']);},20000);

setInterval(()=>{if(state.user)api('/notifications').then(r=>{const changed=state.unread!==r.unread;state.notifications=r.items;state.unread=r.unread;if(changed&&!state.modal)render();}).catch(()=>{});},45000);
// Poll only the active event chat while its dialog is open and the tab is visible.
setInterval(()=>{if(state.user && document.visibilityState==='visible' && state.modal && document.getElementById('chatMessages') && state.selectedEvent?.id){loadChat(state.selectedEvent.id,{quiet:true});}},10000);

// Keep capacity badges and waitlist status current across other students' actions.
// Refresh Discover for guests and members; My Activities is available to signed-in members.
let lastCapacitySync=0;
async function syncVisibleEventCapacity(){
 if(document.visibilityState!=='visible'||state.modal||(!state.user&&state.guestView==='auth')||!['discover','activities'].includes(state.view)||(state.view==='activities'&&!state.user))return;
 const when=Date.now();if(when-lastCapacitySync<30000)return;lastCapacitySync=when;
 try{
  if(state.view==='activities'){await refreshEventState();if(state.view==='activities'&&!state.modal)render();}
  else{await reloadEventFeed();if(state.view==='discover'&&!state.modal)updateEventResults();}
 }catch(e){console.warn('Event capacity refresh deferred:',e);}
}
setInterval(syncVisibleEventCapacity,60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){scheduleLiveRefresh(['events','moments','notifications','giveaway']);syncVisibleEventCapacity();}});
