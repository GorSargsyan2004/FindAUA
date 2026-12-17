"""Standalone Chromium QA: v8.0.15 full-bleed photos + centered mobile CTA. No real user data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
import io,base64,json,re,os
r=Path(__file__).resolve().parent.parent
public=r/'public'
html=(public/'index.html').read_text()
html=re.sub(r'<link[^>]*href="/styles.css[^"]*"[^>]*>','',html)
html=re.sub(r'<script src="/app.js[^"]*" defer></script>','',html)
def sample(w,h,c,label):
 im=Image.new('RGB',(w,h),c);d=ImageDraw.Draw(im)
 d.rectangle((10,10,w-10,h-10),outline='white',width=8)
 d.text((w//7,h//4),label,fill='white')
 b=io.BytesIO();im.save(b,format='JPEG')
 return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
photos=[dict(id='tall',image=sample(280,900,(44,112,170),'PORTRAIT'),name='Student 1',caption='Portrait sample',createdAt=1783450000000,day='2026-11-06',likes=4,liked=False,userId='u2'),
        dict(id='wide',image=sample(900,280,(171,100,73),'LANDSCAPE'),name='Student 2',caption='Landscape sample',createdAt=1783450000000,day='2026-11-06',likes=6,liked=False,userId='u3'),
        dict(id='square',image=sample(650,650,(53,136,111),'SQUARE'),name='Student 3',caption='Square sample',createdAt=1783450000000,day='2026-11-06',likes=2,liked=False,userId='u4')]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 results=[]
 for width in [320,360,390,430,550,768,1024,1440]:
  page=browser.new_page(viewport={'width':width,'height':900},device_scale_factor=1)
  errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  page.set_content(html,wait_until='domcontentloaded')
  page.add_style_tag(content=(public/'styles.css').read_text())
  page.add_script_tag(content='window.fetch=async()=>new Response(JSON.stringify({user:null,moments:[],events:[],winner:null,currentDay:"2026-11-07",nextOffset:null}),{status:200,headers:{"Content-Type":"application/json"}});')
  page.add_script_tag(content=(public/'app.js').read_text())
  page.evaluate('''(photos)=>{state.user={id:'u1',name:'Test User',email:'test@edu.aua.am'};state.view='moments';state.moments=photos;state.currentDay='2026-11-07';state.streak=1;render();}''',photos)
  page.wait_for_selector('.photo-card .photo-media img')
  page.locator('.photo-media img').first.wait_for(state='visible')
  d=page.evaluate('''()=>{const imgs=[...document.querySelectorAll('.photo-card .photo-media img')],stages=[...document.querySelectorAll('.photo-card .photo-media')],button=document.querySelector('.subheading [data-action="post-photo"]'),head=document.querySelector('.subheading');const b=button.getBoundingClientRect(),h=head.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth-innerWidth,fit:imgs.map(x=>getComputedStyle(x).objectFit),stageHeight:stages.map(x=>Math.round(x.getBoundingClientRect().height)),imageBounds:imgs.map(x=>{let b=x.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)]}),stageBounds:stages.map(x=>{let b=x.getBoundingClientRect();return [Math.round(b.width),Math.round(b.height)]}),buttonCenter:b.left+b.width/2,headCenter:h.left+h.width/2,buttonWidth:b.width,buttonTop:b.top};}''')
  assert d['overflow']<=1,(width,d)
  assert set(d['fit'])=={'cover'},(width,d)
  assert len(set(d['stageHeight']))==1,(width,d)
  assert d['stageBounds']==d['imageBounds'],(width,d)
  if width<=550:
   assert abs(d['buttonCenter']-d['headCenter'])<=2,(width,d)
   assert d['buttonWidth']<200,(width,d)
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v8_0_15_Mobile_Preview.png',full_page=True)
  if width==1440:page.screenshot(path='/mnt/data/FindAUA_v8_0_15_Desktop_Preview.png',full_page=True)
  assert not errs,(width,errs)
  results.append({'width':width,'stageHeight':d['stageHeight'][0],'buttonCentered':width<=550,'overflow':d['overflow']})
  page.close()
 browser.close()
 print(json.dumps(results,indent=2))
