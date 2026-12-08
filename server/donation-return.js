import crypto from 'node:crypto';
export function callbackIdentity(input,test,secret){
 const {razorpay_payment_id:payment,razorpay_payment_link_id:link,razorpay_payment_link_reference_id:reference,razorpay_payment_link_status:state,razorpay_signature:signature}=input||{};
 if(typeof secret!=='string'||!secret||typeof payment!=='string'||!/^pay_[A-Za-z0-9]{1,64}$/.test(payment)||typeof link!=='string'||!/^plink_[A-Za-z0-9]{1,64}$/.test(link)||typeof reference!=='string'||!(test?/^rkd_[a-f0-9]{36}$/:/^rkl_[a-f0-9]{36}$/).test(reference)||!['paid','partially_paid'].includes(state)||typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature))return null;
 const expected=crypto.createHmac('sha256',secret).update([link,reference,state,payment].join('|')).digest();
 if(!crypto.timingSafeEqual(expected,Buffer.from(signature,'hex')))return null;
 return {payment,link,reference};
}
export async function callbackResult(input,{test,secret,s,call,limit,status,prefix}){
 const identity=callbackIdentity(input,test,secret);if(!identity)return {state:'unverified',mode:test?'test':'live'};
 await limit(s,(test?'demo':'links')+'-return-global',120);await limit(s,'return:'+identity.reference,6);
 const record=JSON.parse(await s.command('GET',prefix+'attempt:'+identity.reference)||'null');
 if(!record||record.reference!==identity.reference||record.id&&record.id!==identity.link)return {state:'unverified',mode:test?'test':'live'};
 const link=await call('payment_links/'+identity.link);
 if(link.id!==identity.link||link.reference_id!==identity.reference)return {state:'unverified',mode:test?'test':'live'};
 const r=await status(s,record,link,call);
 const state=['confirmed','refunded','partially refunded'].includes(r.state)&&r.reference!==identity.payment?'unverified':r.state;
 return {state:['confirmed','refunded','partially refunded','failed','cancelled','expired','pending','verifying'].includes(state)?state:'unverified',mode:test?'test':'live'};
}
