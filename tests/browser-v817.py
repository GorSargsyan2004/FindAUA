"""Disposable browser coverage for v8.0.17 Admin Center loading and recovery."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,re,json
root=Path(__file__).resolve().parent.parent
p=root/'public'
html=(p/'index.html').read_text()
html=re.sub(r'<link[^>]*href="/styles.css[^"\n]*"[^>]*>','',html)
html=re.sub(r'<script[^>]*src="/app.js[^"\n]*"[^>]*></script>','',html)
mock=r'''window.EventSource=undefined;
window.__failStudentsOnce=false;window.__studentCalls=0;window.__calls=[];
window.fetch=async raw=>{
 const u=new URL(raw,'https://findaua.invalid'),key=u.pathname;
 window.__calls.push(key);let data={};let status=200;
 if(key==='/api/session')data={user:null};
 else if(key==='/api/public/events'||key==='/api/events'||key==='/api/admin/events')data={events:[],nextOffset:null};
 else if(key==='/api/public/moments')data={moments:[],winner:null,currentDay:'2026-11-14',nextOffset:null};
 else if(key==='/api/admin/overview')data={stats:{students:102,verified:64,events:3,reports:0,photos:32,giveawayEntries:33}};
 else if(key==='/api/admin/users'){
  window.__studentCalls++;
  if(window.__failStudentsOnce){window.__failStudentsOnce=false;status=503;data={error:'Temporary database connection problem'};}
  else data={users:[{id:'student1',name:'Student One',email:'student1@edu.aua.am',moderator:0,adminOwner:0,adminPending:0,emailVerified:1,ratingCount:2,ratingAvg:9,eventBlocked:0,contentBlocked:0,adminScopes:'[]'},{id:'student2',name:'Student Two',email:'student2@edu.aua.am',moderator:0,adminOwner:0,adminPending:0,emailVerified:0,ratingCount:0,eventBlocked:0,contentBlocked:0,adminScopes:'[]'}],nextOffset:null};
 }
 else if(key==='/api/admin/moments')data={moments:[{id:'photo1',image:'/photo1.jpg',caption:'Campus photo',author:'Student One',authorEmail:'student1@edu.aua.am',createdAt:Date.now()}],nextOffset:null};
 else if(key==='/api/admin/messages')data={messages:[{id:'message1',body:'Hello participants',author:'Student One',authorEmail:'student1@edu.aua.am',eventTitle:'Study group',createdAt:Date.now()}],nextOffset:null};
 else if(key==='/api/admin/audit')data={actions:[],nextOffset:null};
 else if(key==='/api/mod/reports')data={reports:[],nextOffset:null};
 else if(key==='/api/admin/team')data={team:[],nextOffset:null};
 else if(key==='/api/admin/bans')data={bans:[],nextOffset:null};
 else if(key==='/api/notifications')data={notifications:[],unread:0};
 return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
};'''
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in (320,390,768,1440):
  page=browser.new_page(viewport={'width':width,'height':900})
  page_errors=[];page.on('pageerror',lambda err:page_errors.append(str(err)))
  page.set_content(html)
  page.add_style_tag(content=(p/'styles.css').read_text())
  page.add_script_tag(content=mock)
  page.add_script_tag(content=(p/'app.js').read_text())
  page.evaluate('''()=>{state.user={id:'admin',name:'Admin',email:'owner@edu.aua.am',moderator:true,adminOwner:true,adminScopes:[],emailVerified:1};state.moderator=true;state.view='moderation';render();}''')
  page.locator('#admin-overview .admin-stat').first.wait_for(state='attached',timeout=6000)
  assert 'Loading students' in page.locator('#admin-users').text_content(),(width,'closed has loaded unexpectedly')
  assert page.evaluate('window.__studentCalls')==0,(width,'should not preload hidden students')
  students=page.locator('[data-admin-fold="students"]')
  students.locator('summary').click()
  students.locator('.admin-item').first.wait_for(state='attached',timeout=6000)
  assert students.locator('.admin-item').count()==2,(width,'student entries')
  assert students.get_by_text('Student One').count()==1
  assert students.locator('[data-action="admin-student-profile"]').count()==2
  assert students.locator('[data-action="admin-restrict"]').count()==2
  assert 'Loading students' not in students.inner_text()
  # Toggle two different panels and test their actual list rows.
  photos=page.locator('[data-admin-fold="photos"]');photos.locator('summary').click()
  photos.locator('[data-action="admin-remove-photo"]').wait_for(state='attached',timeout=6000)
  messages=page.locator('[data-admin-fold="messages"]');messages.locator('summary').click()
  messages.locator('[data-action="admin-remove-message"]').wait_for(state='attached',timeout=6000)
  # Every admin list should load on demand rather than stick on its initial placeholder.
  for key, target in [('reports','moderation-list'),('events','admin-events'),('audit','admin-audit'),('bans','admin-bans'),('team','admin-team')]:
   panel=page.locator(f'[data-admin-fold="{key}"]')
   panel.locator('summary').click()
   page.wait_for_function("(id)=>{const n=document.getElementById(id);return n&&!n.textContent.trim().startsWith('Loading');}",arg=target,timeout=6000)
   assert not panel.locator('.admin-load-error').count(),(width,key,'unexpected error')
  # Re-render should preserve open sections and load their data, no stuck placeholders.
  page.evaluate('render()')
  page.locator('[data-admin-fold="students"] .admin-item').first.wait_for(state='attached',timeout=6000)
  assert page.locator('[data-admin-fold="photos"]').evaluate('(x)=>x.open')
  assert page.locator('[data-admin-fold="messages"]').evaluate('(x)=>x.open')
  assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'overflow')
  # Force exactly one failed fetch for students and verify error + recovery.
  page.evaluate('window.__failStudentsOnce=true;')
  students=page.locator('[data-admin-fold="students"]')
  # New markup forces a fresh fetch for the currently expanded students section.
  page.evaluate('render()')
  students=page.locator('[data-admin-fold="students"]')
  students.get_by_text('Temporary database connection problem').wait_for(state='visible',timeout=6000)
  students.locator('[data-action="admin-retry-section"]').click()
  students.locator('.admin-item').first.wait_for(state='attached',timeout=6000)
  assert 'Could not load' not in students.inner_text()
  assert not page_errors,(width,page_errors)
  results.append({'width':width,'student_rows':students.locator('.admin-item').count(),'photos_loaded':True,'messages_loaded':True,'failed_request_recovered':True,'browser_errors':len(page_errors)})
  page.close()
 browser.close()
 print(json.dumps(results,indent=2))
