"""Isolated v8.0.13 responsive uniform-photo and like/unlike browser QA."""
import os,re,json,base64,io
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent/'public'
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+href="/styles.css[^\"]*"[^>]*>','',html)
html=re.sub(r'<script src="/app.js[^\"]*" defer></script>','',html)
def jpg(w,h,col,text):
 im=Image.new('RGB',(w,h),col);d=ImageDraw.Draw(im)
 d.rectangle((int(w*.06),int(h*.06),int(w*.94),int(h*.94)),outline='white',width=8)
 d.text((int(w*.1),int(h*.1)),text,fill='white')
 b=io.BytesIO();im.save(b,format='JPEG',quality=85)
 return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
photos=[
 dict(id='portrait',image=jpg(360,900,(43,104,155),'PORTRAIT'),caption='Tall photo',name='AUA student',userId='u2',createdAt=1783450000000,day='2026-11-06',likes=4,liked=False),
 dict(id='landscape',image=jpg(900,350,(142,72,85),'LANDSCAPE'),caption='Wide photo',name='AUA student',userId='u3',createdAt=1783450000000,day='2026-11-06',likes=2,liked=False),
 dict(id='square',image=jpg(600,600,(77,126,70),'SQUARE'),caption='Square photo',name='AUA student',userId='u4',createdAt=1783450000000,day='2026-11-06',likes=5,liked=False)]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 checks=[]
 for width in (320,360,390,430,768,1024,1440):
  page=browser.new_page(viewport={'width':width,'height':900})
  errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
  page.set_content(html,wait_until='domcontentloaded')
  page.add_style_tag(content=(root/'styles.css').read_text())
  page.add_script_tag(content='window.fetch=async()=>new Response(JSON.stringify({user:null,moments:[],events:[],winner:null,currentDay:"2026-11-07",nextOffset:null}),{status:200,headers:{"Content-Type":"application/json"}});')
  page.add_script_tag(content=(root/'app.js').read_text())
  page.evaluate("""(items)=>{state.user={id:'u1',name:'QA Student',email:'qa@edu.aua.am'};state.view='moments';state.moments=items;state.currentDay='2026-11-07';state.streak=1;render();}""",photos)
  page.wait_for_selector('.photo-card .photo-media img')
  page.locator('.photo-media img').first.wait_for(state='visible')
  page.wait_for_timeout(70)
  result=page.evaluate("""()=>{const cards=[...document.querySelectorAll('.photo-card')],pics=[...document.querySelectorAll('.photo-media img')],stages=[...document.querySelectorAll('.photo-media')];return {overflow:document.documentElement.scrollWidth-innerWidth,stageHeights:stages.map(x=>Math.round(x.getBoundingClientRect().height)),imageFit:pics.map(x=>getComputedStyle(x).objectFit),cardBottoms:cards.map(x=>Math.round(x.getBoundingClientRect().bottom)),likedButtons:[...document.querySelectorAll('.liker')].every(b=>!b.disabled),gridColumns:getComputedStyle(document.querySelector('.moments-grid')).gridTemplateColumns.split(' ').length};}""")
  assert result['overflow']<=1,(width,result)
  assert len(set(result['stageHeights']))==1,(width,result)
  assert all(f=='contain' for f in result['imageFit']),(width,result)
  assert result['likedButtons'],(width,result)
  if width>=791:assert len(set(result['cardBottoms']))==1,(width,result)
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v8_0_13_Mobile_Preview.png',full_page=True)
  if width==1440:page.screenshot(path='/mnt/data/FindAUA_v8_0_13_Desktop_Preview.png',full_page=True)
  if width in (390,1440):
   page.evaluate("""()=>{window.__writes=[];window.__firstCard=document.querySelector('.photo-card');api=async(route,opts={})=>{if(route.endsWith('/like')){await new Promise(r=>setTimeout(r,160));const moment=state.moments.find(x=>route.includes(x.id));window.__writes.push(opts.body.liked);return {liked:opts.body.liked};}if(route==='/moments')return {moments:state.moments.map(m=>({...m,likes:m.likes+(m.liked?1:0)})),winner:null,streak:1,streakFrozen:false};return {ok:true};};}""")
   page.locator('.liker').first.click(no_wait_after=True)
   page.wait_for_timeout(35)
   busy=page.evaluate("""()=>{const b=document.querySelector('.liker');return {disabled:b.disabled,cursor:getComputedStyle(b).cursor,opacity:getComputedStyle(b).opacity};}""")
   assert busy['disabled'] and busy['cursor']!='not-allowed',(width,'blocked cursor',busy)
   page.wait_for_timeout(215)
   after=page.evaluate("""()=>({sameCard:document.querySelector('.photo-card')===window.__firstCard,liked:document.querySelector('.liker').classList.contains('liked')})""")
   assert after['sameCard'] and after['liked'],(width,'smooth update',after)
   page.locator('.liker').first.click()
   page.wait_for_timeout(230)
   after=page.evaluate("""()=>({sameCard:document.querySelector('.photo-card')===window.__firstCard,liked:document.querySelector('.liker').classList.contains('liked'),writes:window.__writes})""")
   assert after['sameCard'] and not after['liked'] and after['writes']==[True,False],(width,'unlike',after)
  assert not errors,(width,errors)
  checks.append({'width':width, 'imageStageHeightPx':result['stageHeights'][0], 'gridColumns':result['gridColumns'], 'horizontalOverflow':result['overflow']})
  page.close()
 browser.close()
 print(json.dumps(checks,indent=2))
