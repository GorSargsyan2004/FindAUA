# Isolated responsive/interaction QA; requires Python playwright and a local Chromium binary.
# Does not send student data anywhere and needs no running server or internet.
import os
import json,datetime,re
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
now=int(datetime.datetime.now(datetime.timezone.utc).timestamp()*1000)
events=[{'id':f'evt-{i:04d}','hostId':'qa','hostName':'QA Host','title':f'Geometry practice {i:03d}','category':'Study','course':'CAD','description':'Study together','location':'AUA Library','startAt':now+(i+1)*3600000,'endAt':now+(i+2)*3600000,'capacity':0,'memberCount':1,'members':[],'joinPolicy':'open','status':'active','quick':False,'canJoin':True,'waitlisted':False,'requested':False,'saved':False,'isHost':False} for i in range(115)]
html=(root/'index.html').read_text();html=re.sub(r'<link[^>]+href="/styles.css"[^>]*>','',html);html=re.sub(r'<script src="/app.js" defer></script>','',html)
mock_js=f'''window.fetch=async function(url){{const u=new URL(url,'https://preview.findaua.test');let value={{}};
 if(u.pathname==='/api/session')value={{user:null,verification:'email-verified'}};
 if(u.pathname==='/api/public/events'){{const off=Number(u.searchParams.get('offset')||0),all={json.dumps(events)};value={{events:all.slice(off,off+100),nextOffset:off+100<all.length?off+100:null}};}}
 if(u.pathname==='/api/public/moments')value={{moments:[],winner:null,currentDay:'2026-10-25',timezone:'Asia/Yerevan',nextOffset:null}};
 return new Response(JSON.stringify(value),{{status:200,headers:{{'Content-Type':'application/json'}}}});
}};'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in [320,390,768,1024,1440]:
  page=browser.new_page(viewport={'width':width,'height':850})
  errors=[];page.on('pageerror',lambda ex:errors.append(str(ex)))
  page.set_content(html,wait_until='domcontentloaded')
  page.add_style_tag(content=(root/'styles.css').read_text())
  page.add_script_tag(content=mock_js)
  page.add_script_tag(content=(root/'app.js').read_text())
  page.wait_for_selector('.event-card',timeout=10000)
  assert page.locator('.event-card').count()==100,(width,page.locator('.event-card').count())
  scroll=page.evaluate('document.documentElement.scrollWidth')
  assert scroll<=width+1,(width,scroll)
  page.locator('[data-action="more-events"]').click()
  page.wait_for_timeout(100)
  assert page.locator('.event-card').count()==115,(width,page.locator('.event-card').count())
  assert not errors,(width,errors)
  page.locator('.event-card [data-action="open-auth"]').first.click()
  assert page.locator('#authForm').count()==1
  results.append({'width':width,'overflow':max(0,scroll-width),'cardsInitially':100,'cardsAfterMore':115,'jsErrors':len(errors),'loginRequiredOnJoin':True})
  page.close()
 browser.close()
 print(json.dumps(results,indent=2))
