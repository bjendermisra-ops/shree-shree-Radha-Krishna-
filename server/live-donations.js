import Razorpay from 'razorpay';
import crypto from 'node:crypto';
import {mongoStorage} from './mongo-donation-storage.js';
import {RequestError,verifyHmac} from './donations.js';
const prefix='temple:live:v1:';
export const purposes=Object.freeze(['General Seva','Granth Daan','Gau Seva','Mandir Seva','Temple Development']);
const origin='https://www.srisriradhakrishnachandra.online';
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const validOrder=v=>typeof v==='string'&&/^order_[A-Za-z0-9]+$/.test(v);
const validPayment=v=>typeof v==='string'&&/^pay_[A-Za-z0-9]+$/.test(v);
export function liveSettings(e=process.env){
 // Vercel Marketplace integrations may supply these REST variables automatically.
 e={...e,DONATION_REDIS_URL:e.DONATION_REDIS_URL||e.UPSTASH_REDIS_REST_URL||e.KV_REST_API_URL,DONATION_REDIS_TOKEN:e.DONATION_REDIS_TOKEN||e.UPSTASH_REDIS_REST_TOKEN||e.KV_REST_API_TOKEN};
 return e.VERCEL_ENV==='production'&&e.DONATION_MODE==='live'&&e.DONATION_LIVE_ENABLED==='true'&&
 e.RAZORPAY_LIVE_KEY_ID?.startsWith('rzp_live_')&&e.RAZORPAY_LIVE_KEY_SECRET&&
 e.RAZORPAY_WEBHOOK_SECRET?.length>=32&&(e.DONATION_MONGODB_URI?.startsWith('mongodb+srv://')||(e.DONATION_REDIS_URL?.startsWith('https://')&&e.DONATION_REDIS_TOKEN))&&
 e.DONATION_LIVE_DOMESTIC_CONFIRMED==='true'?e:null;
}
export function liveConfiguration(e=process.env){
 const storage=Boolean(e.DONATION_MONGODB_URI?.startsWith('mongodb+srv://')||((e.DONATION_REDIS_URL||e.UPSTASH_REDIS_REST_URL||e.KV_REST_API_URL)?.startsWith('https://')&&(e.DONATION_REDIS_TOKEN||e.UPSTASH_REDIS_REST_TOKEN||e.KV_REST_API_TOKEN)));
 return {liveMode:e.DONATION_MODE==='live',enabled:e.DONATION_LIVE_ENABLED==='true',credentials:Boolean(e.RAZORPAY_LIVE_KEY_ID?.startsWith('rzp_live_')&&e.RAZORPAY_LIVE_KEY_SECRET),webhookStrong:Boolean(e.RAZORPAY_WEBHOOK_SECRET?.length>=32),storage,domesticConfirmed:e.DONATION_LIVE_DOMESTIC_CONFIRMED==='true'};
}
let readinessCache;
export async function readiness(e=process.env){
 const now=Date.now();
 if(readinessCache&&now-readinessCache.at<30000)return readinessCache.result;
 const configuration=liveConfiguration(e);
 const result=(async()=>{
  const [database,provider]=await Promise.all([
   (async()=>{if(!configuration.storage)return 'not_configured';try{const env={...e,DONATION_REDIS_URL:e.DONATION_REDIS_URL||e.UPSTASH_REDIS_REST_URL||e.KV_REST_API_URL,DONATION_REDIS_TOKEN:e.DONATION_REDIS_TOKEN||e.UPSTASH_REDIS_REST_TOKEN||e.KV_REST_API_TOKEN};const service=liveServices(env);return await service.command('PING')==='PONG'?'connected':'unavailable';}catch{return 'unavailable';}})(),
   (async()=>{if(!configuration.credentials)return 'not_configured';try{const gateway=new Razorpay({key_id:e.RAZORPAY_LIVE_KEY_ID,key_secret:e.RAZORPAY_LIVE_KEY_SECRET});await gateway.orders.all({count:1});return 'connected';}catch{return 'unavailable';}})()
  ]);
  return {...configuration,database,provider,ready:Boolean(liveSettings(e))&&database==='connected'&&provider==='connected'};
 })();readinessCache={at:now,result};return result;
}
export function liveServices(e){
 const gateway=new Razorpay({key_id:e.RAZORPAY_LIVE_KEY_ID,key_secret:e.RAZORPAY_LIVE_KEY_SECRET});
 if(e.DONATION_MONGODB_URI?.startsWith('mongodb+srv://'))return {gateway,command:mongoStorage(e.DONATION_MONGODB_URI)};
 async function command(...args){
  const r=await fetch(e.DONATION_REDIS_URL,{method:'POST',headers:{Authorization:'Bearer '+e.DONATION_REDIS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(4000)});
  if(!r.ok)throw Error('Storage unavailable');const j=await r.json();if(j.error)throw Error('Storage error');return j.result;
 }
 return {gateway,command};
}
function reference(token){
 if(typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))throw new RequestError(400,'Invalid attempt');
 return 'rkc_'+hash(token).slice(0,36);
}
const key=r=>prefix+'attempt:'+r;
const ledger=o=>prefix+'payment:'+o;
async function read(s,k){const v=await s.command('GET',k);return v?JSON.parse(v):null;}
export async function limit(s,scope,max){
 const n=await s.command('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],120) end; return n",1,prefix+'limit:'+scope+':'+Math.floor(Date.now()/60000));
 if(n>max)throw new RequestError(429,'Too many requests');
}
function checkOrder(o,r){
 if(!o||!validOrder(o.id)||o.receipt!==r.receipt||o.currency!=='INR'||Number(o.amount)!==r.amount)throw new RequestError(409,'Order mismatch');
 return o;
}
async function recover(s,r){
 if(r.orderId)return checkOrder(await s.gateway.orders.fetch(r.orderId),r);
 const result=await s.gateway.orders.all({receipt:r.receipt,count:10});
 const found=(result.items||[]).filter(o=>o.receipt===r.receipt);
 if(found.length>1)throw new RequestError(409,'Order reconciliation required');
 if(!found.length)return null;
 const order=checkOrder(found[0],r);
 await s.command('SET',key(r.receipt),JSON.stringify({...r,orderId:order.id}));
 return order;
}
export async function reserve(s,input){
 const receipt=reference(input.token),purpose=input.purpose||'General Seva';
 if(!Number.isSafeInteger(input.amount)||input.amount<100||input.amount>10000000||input.currency!=='INR'||input.domestic!==true||input.consent!==true||!purposes.includes(purpose))throw new RequestError(400,'Invalid donation');
 const record={receipt,amount:input.amount,currency:'INR',purpose,createdAt:Date.now(),orderId:null};
 // Durable reservation before calling the gateway. An ambiguous create is never blindly repeated.
 const won=await s.command('SET',key(receipt),JSON.stringify(record),'NX');
 if(!won){
  const old=await read(s,key(receipt));
  if(!old||old.amount!==record.amount||old.purpose!==purpose)throw new RequestError(409,'Existing attempt differs');
  return old;
 }
 await s.command('ZADD',prefix+'attempts',record.createdAt,receipt);
 try{
  const o=checkOrder(await s.gateway.orders.create({amount:record.amount,currency:'INR',receipt,notes:{purpose,channel:'temple_donation'}}),record);
  const ready={...record,orderId:o.id};await s.command('SET',key(receipt),JSON.stringify(ready));return ready;
 }catch{ return record; }
}
function checkPayment(p,o,r){
 if(!p||!validPayment(p.id)||p.order_id!==o.id||p.currency!=='INR'||Number(p.amount)!==r.amount)throw new RequestError(409,'Payment mismatch');
 return p;
}
export async function captured(s,r,o,p){
 checkPayment(p,o,r);if(p.status!=='captured'&&p.status!=='refunded')return null;
 const entry={state:'confirmed',orderId:o.id,reference:p.id,acknowledgement:'DON-'+o.id,amount:r.amount,currency:'INR',purpose:r.purpose,paymentMethod:p.method,paidAt:p.created_at};
 // Ledger and future notification outbox are written atomically; only one acknowledgement per order.
 const stored=await s.command('EVAL',"local old=redis.call('GET',KEYS[1]); if old then return old end; redis.call('SET',KEYS[1],ARGV[1]); redis.call('ZADD',KEYS[2],ARGV[2],ARGV[3]); redis.call('ZADD',KEYS[3],ARGV[2],ARGV[3]); return ARGV[1]",3,ledger(o.id),prefix+'captured',prefix+'receipt-outbox',JSON.stringify(entry),Date.now(),o.id);
 const saved=JSON.parse(stored);if(saved.reference!==p.id)throw new RequestError(409,'Multiple payment references require reconciliation');
 return saved;
}
export async function liveStatus(s,r,input={}){
 const o=await recover(s,r);
 if(!o)return {state:'verifying',amount:r.amount,purpose:r.purpose,canRetry:false};
 let p;
 if(input.action==='verify'){
  if(input.orderId!==o.id||!validPayment(input.paymentId)||!verifyHmac(o.id+'|'+input.paymentId,input.signature,input.secret))throw new RequestError(400,'Invalid signature');
  p=checkPayment(await s.gateway.payments.fetch(input.paymentId),o,r);
  if(p.id!==input.paymentId)throw new RequestError(409,'Payment reference mismatch');
 }
 const all=await s.gateway.orders.fetchPayments(o.id),items=all.items;
 if(!Array.isArray(items))throw Error('Payment list unavailable');
 const completed=items.filter(v=>v.status==='captured'||v.status==='refunded');
 if(p&&['captured','refunded'].includes(p.status)&&!completed.some(v=>v.id===p.id))completed.push(p);
 if(new Set(completed.map(v=>v.id)).size>1)throw new RequestError(409,'Multiple payments require reconciliation');
 const settled=completed[0];
 if(settled){
  const entry=await captured(s,r,o,settled);
  const refunded=Number(settled.amount_refunded||0);
  return {...entry,state:settled.status==='refunded'||refunded>=r.amount?'refunded':refunded>0?'partially refunded':'confirmed',refundedAmount:refunded,canRetry:false};
 }
 const existing=await read(s,ledger(o.id));
 if(existing)return {...existing,state:'verifying',canRetry:false};
 const safe=items.every(v=>v.status==='failed')&&(!p||p.status==='failed')&&o.status!=='paid';
 return {state:items.length&&safe?'failed':'pending',orderId:o.id,amount:r.amount,purpose:r.purpose,currency:'INR',canRetry:safe};
}
export async function liveHandler(req,res,e){
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET'){
  const {ready}=await readiness(e);
  return ready ? res.json({mode:'live'}) : res.status(503).json({state:'unavailable'});
 }
 if(req.method!=='POST')return res.status(405).end();
 if(req.headers.origin!==origin||!/^application\/json\b/.test(req.headers['content-type']||''))return res.status(403).end();
 try{
  const input=req.body||{},receipt=reference(input.token),s=liveServices(e);
  if(!['create','status','verify'].includes(input.action))throw new RequestError(400,'Invalid action');
  await limit(s,'global',240);await limit(s,receipt,15);
  let r=await read(s,key(receipt));
  if(input.action==='create'){
   if(!r && !(await readiness(e)).ready)
    return res.status(503).json({state:'checkout_unavailable'});
   r=await reserve(s,input);
  }
  if(!r)return res.json({state:'ready'});
  const result=await liveStatus(s,r,{...input,secret:e.RAZORPAY_LIVE_KEY_SECRET});
  return res.json({...result,...(input.action==='create'&&result.canRetry?{key:e.RAZORPAY_LIVE_KEY_ID}:{})});
 }catch(err){return res.status(err instanceof RequestError?err.status:503).json({state:'unverified'});}
}
export async function liveWebhook(bytes,signature,eventId,e,s){
 if(!verifyHmac(bytes,signature,e.RAZORPAY_WEBHOOK_SECRET))throw new RequestError(401,'Invalid signature');
 if(typeof eventId!=='string'||!eventId||eventId.length>200)throw new RequestError(400,'Invalid event ID');
 const id=prefix+'event:'+hash(eventId);
 if(await s.command('GET',id))return;
 const event=JSON.parse(bytes.toString());
 if(!['payment.captured','payment.authorized','payment.failed','order.paid','refund.processed','refund.failed','refund.created'].includes(event.event))return;
 const entity=event.payload?.payment?.entity;
 const refund=event.payload?.refund?.entity;
 let p=entity&&validPayment(entity.id)?await s.gateway.payments.fetch(entity.id):null;
 if(!p&&refund&&validPayment(refund.payment_id))p=await s.gateway.payments.fetch(refund.payment_id);
 const orderId=p?.order_id||event.payload?.order?.entity?.id;
 if(!validOrder(orderId))return;
 const o=await s.gateway.orders.fetch(orderId);
 if(typeof o.receipt!=='string'||!/^rkc_[a-f0-9]{36}$/.test(o.receipt))return;
 const r=await read(s,key(o.receipt));
 if(!r)throw new RequestError(503,'Order not registered');
 checkOrder(o,r);
 if(p)checkPayment(p,o,r);
 if(p&&['captured','refunded'].includes(p.status))await captured(s,r,o,p);
 const current=await liveStatus(s,{...r,orderId:o.id});
 if(['payment.captured','order.paid'].includes(event.event)&&!['confirmed','refunded','partially refunded'].includes(current.state))throw new RequestError(503,'Capture reconciliation pending');
 await s.command('SET',prefix+'status:'+orderId,JSON.stringify({state:current.state,refundedAmount:current.refundedAmount||0,checkedAt:Date.now()}));
 await s.command('SET',id,JSON.stringify({event:event.event,orderId,at:Date.now()}),'NX');
}
