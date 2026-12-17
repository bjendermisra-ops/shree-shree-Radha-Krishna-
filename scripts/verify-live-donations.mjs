import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {liveSettings,liveConfiguration,purposes,reserve,liveStatus,liveWebhook} from '../server/live-donations.js';
const config={VERCEL_ENV:'production',DONATION_MODE:'live',DONATION_LIVE_ENABLED:'true',RAZORPAY_LIVE_KEY_ID:'rzp_live_fixture',RAZORPAY_LIVE_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'w'.repeat(40),DONATION_REDIS_URL:'https://example.test',DONATION_REDIS_TOKEN:'fixture',DONATION_LIVE_DOMESTIC_CONFIRMED:'true'};
assert(liveSettings(config));
assert.equal(liveConfiguration({...config,DONATION_LIVE_ENABLED:'false'}).enabled,false);
assert.equal(liveConfiguration({...config,RAZORPAY_WEBHOOK_SECRET:'short'}).webhookStrong,false);
assert.equal(liveConfiguration({...config,DONATION_LIVE_DOMESTIC_CONFIRMED:undefined}).domesticConfirmed,false);
assert(liveSettings({...config,DONATION_REDIS_URL:undefined,DONATION_REDIS_TOKEN:undefined,DONATION_MONGODB_URI:'mongodb+srv://fixture.invalid/temple_donations'}));
assert.equal(liveSettings({...config,DONATION_REDIS_URL:undefined,DONATION_REDIS_TOKEN:undefined,DONATION_MONGODB_URI:'http://fixture.invalid'}),null);
assert(liveSettings({...config,DONATION_REDIS_URL:undefined,DONATION_REDIS_TOKEN:undefined,UPSTASH_REDIS_REST_URL:'https://example.test',UPSTASH_REDIS_REST_TOKEN:'fixture'}));for(const k of Object.keys(config)){assert.equal(liveSettings({...config,[k]:undefined}),null);}
let count=0,order,paid;const db=new Map();
const s={command:async(op,k,v,...rest)=>{if(op==='GET')return db.get(k)??null;if(op==='SET'){if(rest.includes('NX')&&db.has(k))return null;db.set(k,v);return 'OK';}if(op==='ZADD')return 1;if(op==='EVAL'){const [receipt,index,outbox,entry]=rest;const old=db.get(receipt);if(old)return old;db.set(receipt,entry);return entry;}throw Error(op);},gateway:{orders:{create:async r=>{count++;order={...r,id:'order_fixture'+count,status:'created'};return order;},fetch:async()=>order,all:async()=>({items:order?[order]:[]}),fetchPayments:async()=>({items:paid?[paid]:[]})},payments:{fetch:async()=>paid}}};
const input={token:'ae'.repeat(32),amount:10000,currency:'INR',purpose:'General Seva',domestic:true,consent:true};
await assert.rejects(()=>reserve(s,{...input,amount:1}));
await assert.rejects(()=>reserve(s,{...input,purpose:'Unapproved'}));
const [a,b]=await Promise.all([reserve(s,input),reserve(s,input)]);assert.equal(count,1);
const record=a.orderId?a:b;
assert.equal((await liveStatus(s,record)).canRetry,true);
paid={id:'pay_fixture',order_id:order.id,amount:input.amount,currency:'INR',status:'authorized',created_at:1};
assert.equal((await liveStatus(s,record)).canRetry,false);
await assert.rejects(()=>liveStatus(s,record,{action:'verify',orderId:order.id,paymentId:paid.id,signature:'bad',secret:'fixture'}));
paid.status='captured';
const sig=createHmac('sha256','fixture').update(order.id+'|'+paid.id).digest('hex');
const verified=await liveStatus(s,record,{action:'verify',orderId:order.id,paymentId:paid.id,signature:sig,secret:'fixture'});
assert.equal(verified.state,'confirmed');
const raw=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:paid}}}));
const ws=createHmac('sha256',config.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
await assert.rejects(()=>liveWebhook(raw,'bad','evt',config,s));
await liveWebhook(raw,ws,'evt',config,s);await liveWebhook(raw,ws,'evt',config,s);
paid.amount_refunded=500;assert.equal((await liveStatus(s,record)).state,'partially refunded');
paid.status='refunded';assert.equal((await liveStatus(s,record)).state,'refunded');
console.log('PASS live-mode gate, concurrent reservation, captured verification, webhook replay, refunds');

assert.deepEqual(purposes,['General Seva','Granth Daan','Gau Seva','Mandir Seva','Temple Development']);
for(const [i,purpose] of purposes.entries()){paid=undefined;const item=await reserve(s,{...input,token:(i+1).toString(16).padStart(2,'0').repeat(32),purpose});assert.equal(item.purpose,purpose);assert.equal(order.notes.purpose,purpose);assert.equal((await liveStatus(s,item)).purpose,purpose);}
console.log('PASS all five donation preference categories');


import {checkLiveProvider} from '../server/razorpay-readiness.js';
const probeEnv={RAZORPAY_LIVE_KEY_ID:'rzp_live_fixture',RAZORPAY_LIVE_KEY_SECRET:'fixture'};
const probeResponse=(status,description)=>new Response(JSON.stringify({error:{description}}),{status,headers:{'content-type':'application/json'}});
for(const [status,description,expected] of [[200,'','connected'],[401,'','authentication_failed'],[400,'Authentication failed','authentication_failed'],[400,'Wrong parameter','request_rejected'],[403,'','forbidden'],[429,'','rate_limited'],[503,'','upstream_unavailable']]){
 const result=await checkLiveProvider(probeEnv,async(url,options)=>{assert(url.startsWith('https://api.razorpay.com/v1/'));assert.equal(options.method,'GET');return probeResponse(status,description);});
 assert.equal(result.providerReason,expected);assert.equal(result.provider,status===200?'connected':'unavailable');
}
assert.equal((await checkLiveProvider(probeEnv,async url=>probeResponse(url.includes('payment_links')?403:200,''))).providerReason,'forbidden');
assert.equal((await checkLiveProvider(probeEnv,async()=>{throw new DOMException('mock timeout','TimeoutError')})).providerReason,'timeout');
assert.equal((await checkLiveProvider({},async()=>{throw Error('unexpected call')})).provider,'not_configured');
