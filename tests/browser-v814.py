"""Chromium UI test for v8.0.14. Uses synthetic objects and no production data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,io,json,re,os
from PIL import Image,ImageDraw
public=Path(__file__).resolve().parent.parent/'public'
html=(public/'index.html').read_text()
html=re.sub(r'<link[^>]*href="/styles.css[^"]*"[^>]*>','',html)
html=re.sub(r'<script src="/app.js[^"]*" defer></script>','',html)
def sample_picture():
 im=Image.new('RGB',(700,900),(195,211,225));draw=ImageDraw.Draw(im);draw.rectangle((55,55,645,845),fill=(227,236,242),outline=(90,128,150),width=4);draw.text((120,200),'Campus photo (sample)',fill=(20,60,80));buffer=io.BytesIO();im.save(buffer,format='JPEG');return 'data:image/jpeg;base64,'+base64.b64encode(buffer.getvalue()).decode()
photos=[{'id':'p1','image':sample_picture(),'caption':'Sample student photo','name':'Student Photo','createdAt':1783450000000,'day':'2026-10-15','likes':3,'liked':False,'userId':'u2'}]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('FINDAUA_CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 checks=[]
 for width in [320,360,390,430,768,1024,1440]:
  page=browser.new_page(viewport={'width':width,'height':900})
  errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.set_content(html,wait_until='domcontentloaded');page.add_style_tag(content=(public/'styles.css').read_text())
  page.add_script_tag(content='window.fetch=async()=>new Response(JSON.stringify({user:null,moments:[],events:[],winner:null,currentDay:"2026-11-07",nextOffset:null}),{status:200,headers:{"Content-Type":"application/json"}});')
  page.add_script_tag(content=(public/'app.js').read_text());page.wait_for_timeout(80)
  page.evaluate('''(photos)=>{state.user={id:'u1',name:'Sample Student',email:'s@edu.aua.am',major:'',year:''};state.view='moments';state.moments=photos;state.streak=3;state.currentDay='2026-11-07';render()}''',photos)
  page.wait_for_selector('.moments-grid .photo-card')
  result=page.evaluate('''()=>({overflow:document.documentElement.scrollWidth-innerWidth,caption:document.querySelector('.subheading .hint')?.textContent,buttonWidth:Math.round(document.querySelector('[data-action="post-photo"]').getBoundingClientRect().width),buttonMargin:Math.round(document.querySelector('[data-action="post-photo"]').getBoundingClientRect().top-document.querySelector('.subheading .hint').getBoundingClientRect().bottom),oldLikeDisabled:document.querySelector('.photo-card .liker').disabled})''')
  assert result['overflow']<=1,(width,result)
  assert result['caption']=='Same people. Different stories. Share yours.',(width,result)
  assert not result['oldLikeDisabled'],(width,result)
  assert result['buttonWidth']<200,(width,result)
  if width<=550: assert result['buttonMargin']>=10,(width,result)
  if width==390:page.screenshot(path='/mnt/data/FindAUA_v8_0_14_Moments_Mobile_Preview.png',full_page=True)
  if width==1440:page.screenshot(path='/mnt/data/FindAUA_v8_0_14_Moments_Desktop_Preview.png',full_page=True)
  page.evaluate('''()=>{state.notifications=Array.from({length:75},(_,i)=>({id:'n'+i,kind:'join',message:'A student joined your study session '+i,createdAt:Date.now()-i*60000,readAt:null,eventId:null}));state.unread=75;showNotifications()}''')
  modal=page.locator('.notification-modal');modal.wait_for()
  notice=page.evaluate('''()=>{const modal=document.querySelector('.notification-modal'),list=modal.querySelector('.notice-list');return {overflow:document.documentElement.scrollWidth-innerWidth,modalFlex:getComputedStyle(modal).display,scrollHeight:list.scrollHeight,clientHeight:list.clientHeight,blur:getComputedStyle(document.querySelector('.overlay')).backdropFilter,clearButton:!!document.querySelector('[data-action="clear-notifications"]')}}''')
  assert notice['overflow']<=1,(width,notice)
  assert notice['modalFlex']=='flex' and notice['scrollHeight']>notice['clientHeight'],(width,notice)
  assert notice['blur']=='none' and notice['clearButton'],(width,notice)
  # Confirm actual clear action: no fake notification records remain in browser state.
  page.evaluate('''()=>{window.__apiWrites=[];api=async(route,opts={})=>{window.__apiWrites.push(route);return {ok:true}}}''')
  page.on('dialog',lambda dialog:dialog.accept())
  page.locator('[data-action="clear-notifications"]').click()
  page.wait_for_function('state.notifications.length===0 && state.unread===0')
  assert '/notifications/clear' in page.evaluate('window.__apiWrites')
  # Test upload chooser without transmitting any photos.
  page.evaluate('photoForm()')
  page.wait_for_selector('.moment-file-button')
  picker=page.evaluate('''()=>({button:getComputedStyle(document.querySelector('.moment-file-button')).cursor,native:document.querySelector('#momentPhotoInput').required,visible:document.querySelector('.moment-file-button').getBoundingClientRect().width>100})''')
  assert picker['button']=='pointer' and picker['native'] and picker['visible'],(width,picker)
  page.locator('#momentPhotoInput').set_input_files({'name':'photo.jpg','mimeType':'image/jpeg','buffer':b'fake-bytes'})
  assert page.locator('#momentSelectedFile').inner_text()=='photo.jpg',(width,'filename')
  # Finished event long chat is incrementally loaded, not 500 messages inserted immediately.
  page.evaluate('''()=>{
    window.__chatRequests=[];
    state.selectedEvent={id:'e1'};
    const all=Array.from({length:300},(_,i)=>({id:'m'+i,userId:'u2',name:'Sample Student',body:'Message '+i,createdAt:Date.now()-i*10000}));
    api=async(route,opts={})=>{window.__chatRequests.push(route);if(route.includes('/messages?')){let u=new URL(route,'https://findaua.local');let offset=Number(u.searchParams.get('offset')||0);let limit=Number(u.searchParams.get('limit')||80);return {messages:all.slice(offset,offset+limit),total:all.length,nextOffset:offset+limit<all.length?offset+limit:null};}return {ok:true};};
    modal('Completed study event','',`<h3>Event discussion</h3><button id="olderChatButton" class="btn outline tiny chat-older-button" data-action="older-chat" hidden>Load earlier messages</button><div id="chatMessages" class="chat-box">Loading...</div>`,true,'','event-detail-modal');
  }''')
  page.evaluate('loadChat("e1")')
  page.wait_for_function("document.querySelectorAll('.chat-msg').length===80")
  assert page.locator('#olderChatButton').is_visible(),(width,'older absent')
  assert page.locator('.chat-msg').count()==80,(width,'too many initial messages')
  assert page.evaluate('getComputedStyle(document.querySelector(".overlay")).backdropFilter')=='none'
  page.locator('#olderChatButton').click()
  page.wait_for_function("document.querySelectorAll('.chat-msg').length===160")
  assert page.locator('.chat-msg').count()==160
  assert not errors,(width,errors)
  checks.append({'width':width,'overflow':result['overflow'],'postButtonPx':result['buttonWidth'],'notificationsScrollable':True,'chatInitiallyLoaded':80})
  page.close()
 browser.close()
 print(json.dumps(checks,indent=2))
