"""Non-production Chromium QA for compact AUA Hub partner and collapsed Admin Center."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,re,json
root=Path(__file__).resolve().parent.parent
p=root/'public'
html=(p/'index.html').read_text()
html=re.sub(r'<link[^>]*href="/styles.css[^"\n]*"[^>]*>','',html)
html=re.sub(r'<script[^>]*src="/app.js[^"\n]*"[^>]*></script>','',html)
mock=r'''window.EventSource=undefined;
window.fetch=async raw=>{
 const u=new URL(raw,'https://findaua.invalid');const key=u.pathname;let data={};
 if(key==='/api/session')data={user:null};
 else if(key==='/api/public/events'||key==='/api/events'||key==='/api/admin/events')data={events:[],nextOffset:null};
 else if(key==='/api/public/moments')data={moments:[],winner:null,currentDay:'2026-11-14',nextOffset:null};
 else if(key==='/api/admin/overview')data={stats:{students:102,verified:64,events:3,reports:0,photos:32,giveawayEntries:33}};
 else if(key==='/api/admin/users')data={users:[],nextOffset:null};
 else if(key==='/api/admin/moments')data={moments:[],nextOffset:null};
 else if(key==='/api/admin/messages')data={messages:[],nextOffset:null};
 else if(key==='/api/admin/audit')data={actions:[],nextOffset:null};
 else if(key==='/api/mod/reports')data={reports:[],nextOffset:null};
 else if(key==='/api/admin/team')data={team:[],nextOffset:null};
 else if(key==='/api/admin/bans')data={bans:[],nextOffset:null};
 else if(key==='/api/notifications')data={notifications:[],unread:0};
 else data={};
 return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
};'''
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in (320,360,390,550,768,1024,1440):
  page=browser.new_page(viewport={'width':width,'height':900})
  errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html)
  page.add_style_tag(content=(p/'styles.css').read_text())
  page.add_script_tag(content=mock)
  page.add_script_tag(content=(p/'app.js').read_text())
  page.wait_for_timeout(90)
  # Public Discover partner card
  page.evaluate('''()=>{state.user=null;state.guestView='feed';state.view='discover';state.events=[];state.moments=[];render();}''')
  card=page.locator('a.aua-hub-partner');assert card.count()==1,(width,'partner missing')
  assert card.get_attribute('href')=='https://auahub.am/'
  assert card.get_attribute('rel')=='noopener noreferrer'
  assert card.locator('text=Everything for AUA in one place.').count()==1
  b=card.bounding_box();assert b and b['width']<620,(width,'partner too large',b)
  assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'Discover overflow')
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v8_0_16_Partner_Mobile_Preview.png',full_page=True)
  if width==1440:page.screenshot(path='/mnt/data/FindAUA_v8_0_16_Partner_Desktop_Preview.png',full_page=True)
  # Authorized primary administrator (synthetic only)
  page.evaluate('''()=>{state.user={id:'admin',name:'Test Admin',email:'admin@edu.aua.am',moderator:true,adminOwner:true,adminScopes:[],emailVerified:1};state.moderator=true;state.view='moderation';render();}''')
  page.locator('#admin-overview .admin-stat').first.wait_for(state='attached',timeout=6000)
  fold=page.locator('details.admin-fold')
  assert fold.count()==9,(width,'admin panels',fold.count())
  assert fold.first.get_attribute('data-admin-fold')=='overview'
  assert fold.first.evaluate('(x)=>x.open') is True
  for id in ('reports','events','photos','messages','students','audit','bans','team'):
   assert page.locator(f'[data-admin-fold="{id}"]').evaluate('(x)=>x.open') is False,(width,id)
  assert page.locator('#admin-overview').inner_text().count('102')==1
  assert page.locator('#admin-overview').inner_text().count('64')==1
  photo=page.locator('[data-admin-fold="photos"]')
  photo.locator('summary').click()
  assert photo.evaluate('(x)=>x.open') is True
  assert photo.locator('#adminPhotoSearchForm').is_visible()
  page.wait_for_timeout(100)
  page.evaluate('render()')
  assert page.locator('[data-admin-fold="photos"]').evaluate('(x)=>x.open') is True,(width,'fold not preserved')
  page.locator('[data-admin-fold="photos"] summary').click()
  page.wait_for_timeout(70)
  assert page.locator('[data-admin-fold="photos"]').evaluate('(x)=>x.open') is False
  assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,(width,'Admin overflow')
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v8_0_16_Admin_Mobile_Preview.png',full_page=True)
  if width==1440:page.screenshot(path='/mnt/data/FindAUA_v8_0_16_Admin_Desktop_Preview.png',full_page=True)
  assert not errors,(width,errors)
  results.append({'viewport':width,'partner_card_width':round(b['width']),'admin_sections':fold.count(),'overview_first_and_open':True,'fold_state_retained':True,'errors':len(errors)})
  page.close()
 browser.close()
 print(json.dumps(results,indent=2))
