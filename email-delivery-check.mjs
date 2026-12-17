// Manual, opt-in email delivery check. Sends ONE test message to an AUA inbox.
// Run only after configuring a real provider on staging or VPS.
import crypto from 'node:crypto';
import {sendAccountCode} from './security.mjs';
const email=String(process.argv[2]||'').trim().toLowerCase();
if(!/^[a-z][a-z0-9]*_[a-z][a-z0-9]*@edu\.aua\.am$/.test(email)){
 console.error('Usage: node email-delivery-check.mjs firstname_lastname@edu.aua.am');process.exit(2);
}
if(!process.env.FINDAUA_EMAIL_API_KEY||!process.env.FINDAUA_EMAIL_FROM){
 console.error('Missing FINDAUA_EMAIL_API_KEY or FINDAUA_EMAIL_FROM. Set up and verify your sender first.');process.exit(2);
}
const code=crypto.randomInt(0,100000000).toString().padStart(8,'0');
try{
 await sendAccountCode(email,code,'delivery-test');
 console.log('Provider accepted one delivery test to '+email+'. Check the real inbox, including spam. API acceptance does NOT prove inbox delivery. No test code was stored in the website.');
}catch(error){console.error('Email provider rejected delivery test:',error.message);process.exitCode=1;}
