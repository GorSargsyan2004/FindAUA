"""Isolated responsive QA for v7.4 account verification and member profiles.
Not a real-server integration test.
"""
from pathlib import Path
import json, os, re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+href="/styles.css"[^>]*>','',html)
html=re.sub(r'<script src="/app.js" defer></script>','',html)
mock='''window.fetch=async (raw)=>{
 let p=new URL(raw,'https://app.findaua.example').pathname;let r={};
 if(p==='/api/session')r={user:null,verification:'optional-email-code'};
 else if(p==='/api/public/events')r={events:[],nextOffset:null};
 else if(p==='/api/public/moments')r={moments:[],winner:null,nextOffset:null,currentDay:'2026-10-25'};
 else if(p==='/api/users/other')r={user:{id:'other',emailVerified:0,name:'Other Student',major:'BS in Computer Science',year:'Sophomore',bio:'Enjoys physics and board games',rating:{count:1,average:8}}};
 return new Response(JSON.stringify(r),{status:200,headers:{'Content-Type':'application/json'}});
}'''
results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (320,390,768,1024,1440):
  page=browser.new_page(viewport={'width':width,'height':900})
  errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html)
  page.add_style_tag(content=(root/'styles.css').read_text())
  page.add_script_tag(content=mock)
  page.add_script_tag(content=(root/'app.js').read_text())
  page.evaluate('''() => { state.user={id:'me',email:'asd@edu.aua.am',name:'asd@edu.aua.am',major:'',bio:'',year:'',emailVerified:0,moderator:false,rating:{average:null,count:0}};state.moderator=false;state.view='profile';render();}''')
  assert page.locator('.profile-verification .verification-badge').inner_text()=='Unverified'
  assert page.locator('.profile-verification .verification-actions button').inner_text()=='Verify email'
  assert page.locator('.profile-verification .verification-note').count()==1
  assert page.locator('text=Your email address has not been confirmed').count()==0
  assert page.locator('a:has-text("Privacy policy")').count()==0
  badge=page.locator('.profile-verification .verification-badge').bounding_box()
  button=page.locator('.profile-verification .verification-actions button').bounding_box()
  assert abs((badge['y']+badge['height']/2)-(button['y']+button['height']/2))<=12,(width,badge,button)
  if width in (320,390):page.screenshot(path=f'/mnt/data/findaua_v74_profile_{width}.png',full_page=True)
  page.evaluate('''() => {state.user.emailVerified=1;render();}''')
  assert page.locator('.verification-confirmed').inner_text()=='✓ Verified email'
  assert page.locator('[data-action="send-email-code"]').count()==0
  page.evaluate('''() => {state.user.emailVerified=0;render();}''')
  page.evaluate("viewUser('other')")
  page.wait_for_selector('.modal')
  assert page.locator('.modal').count()==1
  assert page.locator('.modal').inner_text().find('Ratings appear immediately')<0
  assert page.locator('.modal').inner_text().find('Unverified')>=0
  scroll=page.evaluate('document.documentElement.scrollWidth')
  assert scroll<=width+1,(width,scroll)
  assert not errors,(width,errors)
  results.append(dict(width=width,noOverflow=True,privacyLinkRemoved=True,compactVerification=True,publicProfileSimplified=True,uncaughtErrors=len(errors)))
  page.close()
 browser.close()
print(json.dumps(results,indent=2))
