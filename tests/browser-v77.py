"""Offline Chromium smoke: student registration form, no verification badge, hero button motion."""
import os,re,json
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+href="/styles.css"[^>]*>','',html)
html=re.sub(r'<script src="/app.js" defer></script>','',html)
mock='''window.fetch=async (raw)=>{const url=new URL(raw,'https://preview.findaua.test');let data={};
 if(url.pathname==='/api/session')data={user:null,verification:'email-format-only'};
 else if(url.pathname==='/api/public/events')data={events:[],nextOffset:null};
 else if(url.pathname==='/api/public/moments')data={moments:[],winner:null,currentDay:'2026-10-26',nextOffset:null};
 return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
};'''
results=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (320,390,768,1024,1440):
  page=browser.new_page(viewport={'width':width,'height':850});errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html)
  page.add_style_tag(content=(root/'styles.css').read_text())
  page.add_script_tag(content=mock)
  page.add_script_tag(content=(root/'app.js').read_text())
  page.wait_for_selector('.hero-create')
  prop=page.evaluate('''() => {const a=getComputedStyle(document.querySelector('.hero-create'));const b=getComputedStyle(document.querySelector('.quick-create'));return [a.transitionDuration,b.transitionDuration,a.transitionProperty,b.transitionProperty];}''')
  assert '0.22s' in prop[0] and '0.22s' in prop[1],(width,prop)
  page.locator('.guest-signin').click()
  page.locator('[data-action="toggle-auth"]').click()
  assert page.locator('#authForm').count()==1
  code=page.locator('#authEmail').get_attribute('pattern')
  assert '_[A-Za-z]' in code and 'edu\\.aua\\.am' in code,code
  page.evaluate('''() => {state.user={id:'me',name:'New Student',email:'name_surname@edu.aua.am',moderator:false,emailVerified:0,rating:{average:null,count:0}};state.moderator=false;state.view='profile';state.guestView='feed';render();}''')
  assert page.locator('[data-action="send-email-code"]').count()==0
  assert page.locator('.verification-badge').count()==0
  assert page.locator('.verification-confirmed').count()==0
  assert page.locator('.profile-aside').inner_text().find('Verify email')<0
  page.evaluate('''() => {state.view='moments';render();}''')
  assert 'gallery resets every month' in page.locator('.subheading').inner_text()
  assert page.evaluate('document.documentElement.scrollWidth')<=width+1,width
  assert not errors,errors
  results.append({'width':width,'noOverflow':True,'noJsErrors':True,'noVerificationUi':True,'smoothHover':True,'monthlyNotice':True})
  page.close()
 browser.close()
print(json.dumps(results,indent=2))
