import os,re,json,base64,io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+href="/styles.css[^\"]*"[^>]*>','',html)
html=re.sub(r'<script src="/app.js[^\"]*" defer></script>','',html)
def jpg(w,h):
 im=Image.new('RGB',(w,h),(87,144,190));b=io.BytesIO();im.save(b,format='JPEG');return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
photos=[dict(id='m1',image=jpg(360,960),caption='Portrait image remains complete',name='Portrait Student',userId='u2',createdAt=1783450000000,day='2026-11-06',likes=4,liked=False),dict(id='m2',image=jpg(960,340),caption='Landscape image remains complete',name='Landscape Student',userId='u3',createdAt=1783450000000,day='2026-11-06',likes=2,liked=False)]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 checks=[]
 for width in (320,360,390,430,768,1440):
  page=browser.new_page(viewport={'width':width,'height':900})
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(html,wait_until='domcontentloaded')
  page.add_style_tag(content=(root/'styles.css').read_text())
  page.add_script_tag(content='window.fetch=async()=>new Response(JSON.stringify({user:null,moments:[],events:[],winner:null,currentDay:"2026-11-06",nextOffset:null}),{status:200,headers:{"Content-Type":"application/json"}});')
  page.add_script_tag(content=(root/'app.js').read_text())
  page.evaluate('''(items)=>{state.user={id:'u1',name:'QA Student',email:'qa@edu.aua.am'};state.view='moments';state.moments=items;state.currentDay='2026-11-07';state.streak=1;render();}''',photos)
  page.wait_for_selector('.photo-card .photo-media img')
  page.wait_for_timeout(90)
  result=page.evaluate('''()=>{const s=document.querySelector('.subheading'),b=document.querySelector('[data-action="post-photo"]'),h=document.querySelector('.moments-title-row'),pics=[...document.querySelectorAll('.photo-media img')],btn=[...document.querySelectorAll('.liker')];return {overflow:document.documentElement.scrollWidth-innerWidth,buttonBelowHeading:b.getBoundingClientRect().top>=h.getBoundingClientRect().bottom,buttonWidth:b.getBoundingClientRect().width,images:pics.map(x=>({fit:getComputedStyle(x).objectFit,aspect:x.getBoundingClientRect().width/x.getBoundingClientRect().height})),allLikeable:btn.every(x=>!x.disabled),headerWidth:s.getBoundingClientRect().width}}''')
  assert result['overflow']<=1,(width,result)
  assert result['allLikeable'],(width,result)
  assert all(x['fit']=='contain' for x in result['images']),(width,result)
  if width<=550: assert result['buttonBelowHeading'] and result['buttonWidth']>width*.75,(width,result)
  assert not errors,(width,errors)
  page.evaluate('''()=>{window.__likeWrites=[];api=async(route,opts={})=>{if(route.endsWith('/like')){window.__likeWrites.push({route,desired:opts.body.liked});return {liked:opts.body.liked};}if(route==='/moments')return {moments:state.moments,winner:null,streak:1,streakFrozen:false};return {ok:true};};}''')
  for idx in (0,1):
   page.locator('.liker').nth(idx).click()
   page.wait_for_timeout(25)
   assert page.locator('.liker').nth(idx).evaluate('(x)=>x.classList.contains("liked")'),(width,idx,'like')
  page.locator('.liker').nth(0).click()
  page.wait_for_timeout(25)
  assert not page.locator('.liker').nth(0).evaluate('(x)=>x.classList.contains("liked")'),(width,'unlike')
  assert page.evaluate('window.__likeWrites.map(x=>x.desired)')==[True,True,False],(width,'writes')
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v8_0_12_Mobile_Preview.png',full_page=False)
  checks.append({'width':width,'overflow':result['overflow'],'allMonthLikesEnabled':result['allLikeable'],'uncroppedPhotos':True,'mobileButtonStacked':result['buttonBelowHeading'] if width<=550 else None})
  page.close()
 browser.close()
 print(json.dumps(checks,indent=2))
