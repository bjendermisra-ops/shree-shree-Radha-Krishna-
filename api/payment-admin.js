import crypto from 'node:crypto';
import {MongoClient} from 'mongodb';
import {mongoStorage} from '../server/mongo-donation-storage.js';
import {liveSettings,liveServices,limit,liveStatus,liveConfiguration} from '../server/live-donations.js';
import {status as hostedStatus} from './donation-links.js';
import {status as demoStatus} from './demo-donation-links.js';
const origin='https://www.srisriradhakrishnachandra.online',cookie='temple_admin_v22';
const namespaces={live:'temple:links:v21:',test:'temple:demo-links:v1:',legacy:'temple:live:v1:'};
const hash=v=>crypto.createHash('sha256').update(String(v)).digest();
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&crypto.timingSafeEqual(hash(a),hash(b));
const sign=(v,key)=>crypto.createHmac('sha256',key).update('payment-admin:'+v).digest('hex');
function auth(req,key){const c=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)||'';const m=/^(\d{10}\.[a-f0-9]{32})\.([a-f0-9]{64})$/.exec(c);return !!m&&Number(m[1].split('.')[0])>Date.now()/1000&&eq(m[2],sign(m[1],key));}
function session(res,key){const v=Math.floor(Date.now()/1000+1800)+'.'+crypto.randomBytes(16).toString('hex');res.setHeader('Set-Cookie',cookie+'='+v+'.'+sign(v,key)+'; Secure; HttpOnly; SameSite=Strict; Max-Age=1800; Path=/api/payment-admin');}
let pool;
function db(uri){if(!pool||pool.uri!==uri){const c=new MongoClient(uri,{maxPoolSize:3,minPoolSize:0,serverSelectionTimeoutMS:5000,connectTimeoutMS:5000,socketTimeoutMS:10000,tls:true,retryWrites:true});const ready=c.connect().then(()=>c.db('temple_donations')).catch(async e=>{if(pool?.client===c)pool=undefined;await c.close().catch(()=>{});throw e;});pool={uri,client:c,ready};}return pool.ready;}
const parse=x=>{try{return JSON.parse(x);}catch{return null;}};
function range(p){return {$gte:p,$lt:p+'\uffff'};}
function safeRecord(row,mode){const r=parse(row.value);if(!r)return null;const id=String(row._id).slice((namespaces[mode]+'attempt:').length);if(!/^(?:rkl_|rkd_|rkc_)[a-f0-9]{36}$/.test(id))return null;return {id,amount:r.amount,purpose:r.purpose,createdAt:r.createdAt,providerId:r.id||r.orderId||null,method:r.method||'order'};}
async function provider(e,mode,path){const test=mode==='test',key=test?e.TEMPLE_DEMO_KEY_ID:e.RAZORPAY_LIVE_KEY_ID,secret=test?e.TEMPLE_DEMO_KEY_SECRET:e.RAZORPAY_LIVE_KEY_SECRET;if(!key?.startsWith(test?'rzp_test_':'rzp_live_')||!secret)throw Error('Provider not configured');const r=await fetch('https://api.razorpay.com/v1/'+path,{headers:{Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64')},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Provider unavailable');return r.json();}
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');const e=process.env,key=e.TEMPLE_PAYMENT_ADMIN_ACCESS;
if(e.VERCEL_ENV!=='production'||!e.DONATION_MONGODB_URI?.startsWith('mongodb+srv://')||!key||key.length<24)return res.status(503).json({error:'unavailable'});
if(req.method!=='POST')return res.status(405).end();if(req.headers.origin!==origin||!/^application\/json\b/.test(req.headers['content-type']||''))return res.status(403).end();
try{const body=req.body||{},s={command:mongoStorage(e.DONATION_MONGODB_URI)};
if(body.action==='login'){await limit(s,'admin-login-global',20);await limit(s,'admin-login-ip:'+hash(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'').toString('hex').slice(0,20),5);if(!eq(body.access,key))return res.status(401).json({error:'unauthorized'});session(res,key);return res.json({authenticated:true});}
if(!auth(req,key))return res.status(401).json({error:'unauthorized'});if(body.action==='logout'){res.setHeader('Set-Cookie',cookie+'=; Max-Age=0; Secure; HttpOnly; SameSite=Strict; Path=/api/payment-admin');return res.json({authenticated:false});}
await limit(s,'admin-requests',60);const mode=body.mode;if(!Object.hasOwn(namespaces,mode))return res.status(400).json({error:'invalid_mode'});const prefix=namespaces[mode];
if(body.action==='list'){const d=await db(e.DONATION_MONGODB_URI),records=d.collection('ledger_records');const filter={_id:range(prefix+'attempt:')};if(body.cursor){if(typeof body.cursor!=='string'||!body.cursor.startsWith(prefix+'attempt:')||body.cursor.length>120)return res.status(400).json({error:'invalid_cursor'});filter._id.$gt=body.cursor;delete filter._id.$gte;}
const rows=await records.find(filter,{projection:{value:1}}).sort({_id:1}).limit(51).toArray();const attempts=rows.slice(0,50).map(x=>safeRecord(x,mode)).filter(Boolean);const [attemptCount,capturedCount]=await Promise.all([records.countDocuments({_id:range(prefix+'attempt:')}),records.countDocuments({_id:range(prefix+'payment:')})]);
const entries=await Promise.all(attempts.map(async r=>{if(!r.providerId)return {...r,state:'unresolved'};const p=parse(await s.command('GET',prefix+'payment:'+r.providerId)||'null');return {...r,state:p?'captured_record':'not_confirmed',reference:p?.reference||null};}));return res.json({mode,attemptCount,capturedCount,entries,next:rows.length>50?rows[49]._id:null,liveConfigured:liveConfiguration(e).credentials});}
if(body.action==='reconcile'){const rid=body.id;if(typeof rid!=='string'||!new RegExp('^'+({live:'rkl_',test:'rkd_',legacy:'rkc_'}[mode])+'[a-f0-9]{36}$').test(rid))return res.status(400).json({error:'invalid_attempt'});const r=parse(await s.command('GET',prefix+'attempt:'+rid)||'null');if(!r)return res.status(404).json({error:'not_found'});
let result;if(mode==='legacy'){const env=liveSettings(e);if(!env)throw Error('Live unavailable');result=await liveStatus(liveServices(env),r);}else{const call=p=>provider(e,mode,p);let l;if(r.id)l=await call('payment_links/'+r.id);else {const a=await call('payment_links?reference_id='+encodeURIComponent(r.reference));const matches=(a.payment_links||a.items||[]).filter(x=>x.reference_id===r.reference);if(matches.length!==1)return res.json({state:'verifying'});l=matches[0];}result=await (mode==='test'?demoStatus:hostedStatus)(s,r,l,call);}
return res.json({mode,state:result.state,amount:result.amount,reference:result.reference||null});}
return res.status(400).json({error:'invalid_action'});
}catch(err){console.warn('payment_admin_request_failed',err?.status===429?'rate_limited':'unavailable');return res.status(err?.status===429?429:503).json({error:'unavailable'});}}
