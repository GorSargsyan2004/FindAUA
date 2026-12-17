import crypto from 'node:crypto';
import net from 'node:net';

// No forwarded client address is trusted unless the backend is explicitly configured
// behind its private Cloudflare Tunnel or reverse proxy (FINDAUA_TRUST_PROXY=true).
export function clientAddress(req){
  const direct=req.socket.remoteAddress||'unknown';
  if(process.env.FINDAUA_TRUST_PROXY==='true'){
    const cf=req.headers['cf-connecting-ip'];
    if(typeof cf==='string' && net.isIP(cf))return cf;
    const forwarded=req.headers['x-real-ip'];
    if(typeof forwarded==='string' && net.isIP(forwarded))return forwarded;
  }
  return direct;
}

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(bytes){let bits=0,value=0,out='';for(const b of bytes){value=(value<<8)|b;bits+=8;while(bits>=5){out+=alphabet[(value>>>(bits-=5))&31];}}if(bits>0)out+=alphabet[(value<<(5-bits))&31];return out;}
function decode32(raw){let bits=0,value=0,arr=[];for(const char of String(raw).toUpperCase().replace(/=|\s/g,'')){const p=alphabet.indexOf(char);if(p<0)return null;value=(value<<5)|p;bits+=5;if(bits>=8){arr.push((value>>>(bits-=8))&255);}}return Buffer.from(arr);}
export function totp(secret,time=Date.now()){const key=decode32(secret);if(!key||key.length<10)return '';const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(time/30000)));const h=crypto.createHmac('sha1',key).update(counter).digest();const offset=h[h.length-1]&15;const n=(h.readUInt32BE(offset)&0x7fffffff)%1_000_000;return String(n).padStart(6,'0');}
export function totpValid(secret,entered,time=Date.now()){if(!/^\d{6}$/.test(String(entered||'')))return false;for(const drift of [-1,0,1]){const correct=totp(secret,time+drift*30000);if(correct&&crypto.timingSafeEqual(Buffer.from(correct),Buffer.from(entered)))return true;}return false;}

// Reject malformed, truncated, oversized or deceptive JPEG marker structures.
// Structural validation is defense-in-depth, not a replacement for a full decoder.
export function jpegDimensions(data){
 if(!Buffer.isBuffer(data)||data.length<100||data.readUInt16BE(0)!==0xffd8||data.readUInt16BE(data.length-2)!==0xffd9)throw new Error('Invalid JPEG file.');
 let offset=2,w=0,h=0,foundSOS=false;
 while(offset<data.length-2){
  if(data[offset]!==0xff)throw new Error('Invalid JPEG marker.');
  while(data[offset]===0xff)offset++;
  const marker=data[offset++];
  if(marker===0xd9)break;
  if(marker===0xda){if(!w||!h)throw new Error('Missing JPEG dimensions.');if(offset+2>data.length)throw new Error('Truncated JPEG.');const length=data.readUInt16BE(offset);if(length<2||offset+length>data.length-2)throw new Error('Invalid JPEG scan.');offset+=length;foundSOS=true;break;}
  if(marker>=0xd0&&marker<=0xd7 || marker===0x01)continue;
  if(offset+2>data.length)throw new Error('Truncated JPEG.');
  const len=data.readUInt16BE(offset);if(len<2||offset+len>data.length-2)throw new Error('Malformed JPEG segment.');
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   if(len<8)throw new Error('Invalid JPEG frame.');h=data.readUInt16BE(offset+3);w=data.readUInt16BE(offset+5);
   if(!w||!h||w>4096||h>4096||w*h>8_000_000)throw new Error('Photo dimensions are too large.');
  }
  offset+=len;
 }
 if(!foundSOS)throw new Error('JPEG has no image scan.');
 return {width:w,height:h};
}

// Dependency-free JPEG inspection and privacy-oriented metadata stripping.
// Browsers normalize uploaded PNG/WebP/JPEG into JPEG before submitting.
// This validates the JPEG segment and scan boundaries and strips EXIF/GPS,
// XMP, comments, and arbitrary APP blocks; it does not fully decode pixels.
export function sanitizeJpeg(input){
 if(!Buffer.isBuffer(input)||input.length<100||input.length>4*1024*1024||input.readUInt16BE(0)!==0xffd8)throw new Error('Invalid JPEG photo.');
 const chunks=[input.subarray(0,2)];
 let p=2,segments=0,scans=0,width=0,height=0,ended=false;
 while(p<input.length){
  if(++segments>10000||input[p]!==0xff)throw new Error('Invalid JPEG marker structure.');
  const begin=p;
  while(p<input.length&&input[p]===0xff)p++;
  if(p>=input.length)throw new Error('Truncated JPEG marker.');
  const marker=input[p++];
  if(marker===0x00||marker===0xd8)throw new Error('Unexpected JPEG marker.');
  if(marker===0xd9){
   if(p!==input.length||!scans||!width||!height)throw new Error('Incomplete JPEG photo.');
   chunks.push(input.subarray(begin,p));ended=true;break;
  }
  if(marker===0x01||marker>=0xd0&&marker<=0xd7)throw new Error('Unexpected JPEG restart marker.');
  if(p+2>input.length)throw new Error('Truncated JPEG segment.');
  const length=input.readUInt16BE(p);
  if(length<2||p+length>input.length)throw new Error('Invalid JPEG segment length.');
  const end=p+length;
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(length<8||width||height)throw new Error('Invalid JPEG frame.');
   height=input.readUInt16BE(p+3);width=input.readUInt16BE(p+5);
   if(width<1||height<1||width>4096||height>4096||width*height>8_000_000)throw new Error('JPEG dimensions exceeded.');
  }else if((marker>=0xc0&&marker<=0xcf&&marker!==0xc4)||(marker>=0xf0&&marker<=0xfd)){
   throw new Error('Unsupported JPEG encoding.');
  }
  // Keep JFIF APP0 and Adobe APP14 color hints. Remove EXIF/GPS/XMP,
  // comments and other application metadata (even if a malicious client submits it).
  const removable=(marker>=0xe1&&marker<=0xed)||marker===0xef||marker===0xfe;
  if(!removable)chunks.push(input.subarray(begin,end));
  p=end;
  if(marker===0xda){
   scans++;
   if(!width||!height||scans>100)throw new Error('Invalid JPEG scan.');
   const start=p;
   let boundary=-1;
   while(p<input.length-1){
    if(input[p]!==0xff){p++;continue;}
    const b=input[p+1];
    if(b===0x00||b===0xff||b>=0xd0&&b<=0xd7){p+=2;continue;}
    boundary=p;break;
   }
   if(boundary<0)throw new Error('Unterminated JPEG scan.');
   chunks.push(input.subarray(start,boundary));
  }
 }
 if(!ended)throw new Error('Missing JPEG end marker.');
 const safe=Buffer.concat(chunks);
 if(safe.length>4*1024*1024)throw new Error('JPEG exceeds size limit.');
 return safe;
}

export async function sendAccountCode(email,code,purpose){
 const key=process.env.FINDAUA_EMAIL_API_KEY;
 const from=process.env.FINDAUA_EMAIL_FROM;
 if(!key||!from)throw Object.assign(new Error('Email service is not configured.'),{status:503});
 const endpoint=process.env.FINDAUA_EMAIL_API_URL||'https://api.resend.com/emails';
 if(process.env.NODE_ENV==='production'&&!endpoint.startsWith('https://'))throw Object.assign(new Error('Secure mail endpoint required.'),{status:503});
 const label=purpose==='reset'?'Reset your FindAUA password':purpose==='delivery-test'?'FindAUA email delivery test':'Verify your FindAUA account';
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
 try{
  const resp=await fetch(endpoint,{method:'POST',signal:controller.signal,headers:{'Authorization':`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:label,text:purpose==='delivery-test'?`This is a FindAUA email delivery test. No action is needed. Reference: ${code}. This code cannot be used to sign in or verify an account.`:`Your FindAUA verification code is ${code}. It expires in 10 minutes. If you didn't request this, ignore this message.`})});
  if(!resp.ok)throw new Error('Email delivery service rejected the request.');
 }finally{clearTimeout(timer);}
}
