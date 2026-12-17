"""Isolated browser presentation smoke test for owner role, guest feed, member profile.
Does not substitute for browser against a live server.
"""
from pathlib import Path
import json,os,re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+href="/styles.css"[^>]*>','',html)
html=re.sub(r'<script src="/app.js" defer></script>','',html)
mock='''window.fetch=async(raw,opts)=>{const url=new URL(raw,'https://example.test');let r={};
if(url.pathname==='/api/session')r={user:null};
else if(url.pathname==='/api/public/events')r={events:[{id:'e1',title:'Physics Study Group',category:'Study',startAt:Date.now()+172800000,endAt:Date.now()+176400000,hostName:'Owner Person',hostModerator:true,hostVerified:false,memberCount:1,capacity:5,canJoin:true,state:null,location:'AUA Library',quick:false}],nextOffset:null};
else if(url.pathname==='/api/public/moments')r={moments:[],currentDay:'2026-10-26',winner:null,nextOffset:null};
else if(url.pathname==='/api/users/admin')r={user:{id:'admin',name:'Owner Person',major:'Engineering',year:'Senior',bio:'Platform moderator',moderator:true,emailVerified:false,rating:null}};
return new Response(JSON.stringify(r),{status:200,headers:{'Content-Type':'application/json'}});
};'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (320,390,768,1024,1440):
  page=browser.new_page(viewport={'width':width,'height':850})
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(html);page.add_style_tag(content=(root/'styles.css').read_text());page.add_script_tag(content=mock);page.add_script_tag(content=(root/'app.js').read_text())
  page.wait_for_selector('.event-card')
  assert page.locator('.event-card .staff-name').count()==1
  assert page.locator('.event-card .staff-badge').count()==1
  assert page.locator('.event-card .verification-badge').count()==0
  page.evaluate('''() => {state.user={id:'admin',name:'Owner Person',email:'owner@edu.aua.am',emailVerified:0,moderator:true,major:'Engineering',year:'Senior',bio:'Platform moderator',rating:null};state.moderator=true;state.view='profile';render();}''')
  assert page.locator('.profile-aside .staff-name').count()==1
  assert page.locator('.profile-aside .staff-badge').count()==1
  assert page.locator('.profile-aside .verification-badge').count()==0
  assert page.locator('[data-action="send-email-code"]').count()==0
  assert page.locator('.profile-aside .trust-score').count()==0
  assert page.locator('.rating-area').count()==0
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v7_5_admin_profile_preview.png',full_page=True)
  page.evaluate('''() => {state.view='discover';render();}''')
  page.evaluate('''() => viewUser('admin')''')
  page.wait_for_selector('.modal')
  assert page.locator('.modal .modal-head .staff-name').count()==1
  assert page.locator('.modal .modal-content .staff-badge').count()==1
  assert page.locator('.modal .trust').count()==0
  assert not errors,(width,errors)
  assert page.evaluate('document.documentElement.scrollWidth')<=width+1,width
  print(json.dumps({'width':width,'adminNameRed':True,'adminBadge':True,'noAdminRatings':True,'noOverflow':True,'errors':0}))
  page.close()
 browser.close()
