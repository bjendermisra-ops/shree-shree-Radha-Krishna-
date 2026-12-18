import crypto from 'node:crypto';
import {RequestError} from './donations.js';
import {limit} from './live-donations.js';
export function receiptContact(input){
 if(input.receiptContact===undefined||input.receiptContact===null||input.receiptContact===''){if(input.receiptConsent===true)throw new RequestError(400,'Invalid receipt contact');return null;}
 if(typeof input.receiptContact!=='string'||!/^\+91[6-9]\d{9}$/.test(input.receiptContact)||input.receiptConsent!==true||input.method!=='all')throw new RequestError(400,'Invalid receipt contact');
 return input.receiptContact;
}
export function donorName(input){
 if(input.donorName===undefined)return undefined;
 const name=typeof input.donorName==='string'?input.donorName.trim().normalize('NFC'):'';
 if(!name||name.length>60||!/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(name))throw new RequestError(400,'Invalid name');
 return name;
}
export function receiptOptions(contact,name){return contact?{customer:{contact,...(name?{name}:{})},notify:{sms:false,email:false}}:{notify:{sms:false,email:false}};}
export async function receiptLimit(s,contact,test,secret,ip){
 if(!contact)return;
 const h=v=>crypto.createHmac('sha256',secret).update(v).digest('hex').slice(0,32),scope=test?'demo':'live';
 await limit(s,scope+'-receipt-recipient:'+h(contact),4);
 await limit(s,scope+'-receipt-origin:'+h(String(ip||'unknown')),5);
 await limit(s,scope+'-receipt-global',30);
}
