"""Isolated browser QA for verification labels, two-step account sign-in and moderator UI.
Does not contact a live server or require third-party npm dependencies.
"""
import json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+href="/styles.css"[^>]*>','',html)
html=re.sub(r'<script src="/app.js" defer></script>','',html)
mock='''window.fetch=async (raw)=>{let p=new URL(raw,'https://app.findaua.example').pathname;let r={};
 if(p==='/api/session')r={user:null,verification:'optional-email-code'};
 if(p==='/api/public/events')r={events:[],nextOffset:null};
 if(p==='/api/public/moments')r={moments:[],winner:null,nextOffset:null,currentDay:'2026-10-25'};
 if(p==='/api/mod/reports')r={reports:[]};
 if(p==='/api/admin/users')r={users:[],nextOffset:null};
 if(p==='/api/admin/events')r={events:[],nextOffset:null};
 if(p==='/api/admin/moments')r={moments:[],nextOffset:null};
 if(p==='/api/admin/messages')r={messages:[],nextOffset:null};
 if(p==='/api/admin/comments')r={comments:[],nextOffset:null};
 if(p==='/api/admin/audit')r={actions:[]};
 return new Response(JSON.stringify(r),{status:200,headers:{'Content-Type':'application/json'}});
}'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in (320,390,768,1440):
  page=browser.new_page(viewport={'width':width,'height':900})
  errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html)
  page.add_style_tag(content=(root/'styles.css').read_text())
  page.add_script_tag(content=mock)
  page.add_script_tag(content=(root/'app.js').read_text())
  page.evaluate('''() => { state.user=null;state.guestView='auth';state.authMode='register';render(); }''')
  assert page.locator('#authForm').count()==1
  assert page.locator('text=I understand that event organizer').count()==0
  assert page.locator('input[name="publicParticipationConsent"]').count()==0
  page.evaluate('''() => {state.authMode='login';render();}''')
  assert page.locator('text=Administrator sign-in').count()==0
  page.evaluate('''() => {state.authMode='otp';state.otpPending={email:'admin@edu.aua.am',password:'not-stored-here'};render();}''')
  assert page.locator('input[name="otp"]').count()==1
  page.evaluate('''() => {state.user={id:'user-1',email:'student@edu.aua.am',name:'QA Student',major:'',bio:'',year:'',emailVerified:0,moderator:false,rating:{average:null,count:0}};state.moderator=false;state.guestView='feed';state.view='profile';render();}''')
  assert page.locator('text=Unverified').count()>=1
  assert page.locator('[data-action="send-email-code"]').count()==1
  page.evaluate('''() => {state.user={id:'admin-1',email:'admin@edu.aua.am',name:'QA Admin',emailVerified:1,moderator:true,rating:{average:null,count:0}};state.moderator=true;state.view='moderation';render();}''')
  page.wait_for_selector('#admin-photos')
  for identifier in ('#admin-photos','#admin-comments','#admin-messages','#admin-events','#admin-users'):
   assert page.locator(identifier).count()==1,(width,identifier)
  page.wait_for_timeout(180)
  assert not errors,(width,errors)
  scroll=page.evaluate('document.documentElement.scrollWidth')
  assert scroll<=width+1,(width,scroll)
  results.append({'width':width,'noVisibleAdminLogin':True,'unverifiedProfile':True,'moderatorPanels':True,'overflow':max(0,scroll-width),'errors':len(errors)})
  page.close()
 browser.close()
 print(json.dumps(results,indent=2))
