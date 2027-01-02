import {MongoClient} from 'mongodb';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
const ROOT='https://www.srisriradhakrishnachandra.online', APP='com.iskcon.hadapsar.santosh.in';
const DEFAULT={schema:1,revision:0,mode:'house',analytics:false,delivery:{main_banner:'house',promo_popup:'off',empty_slot:false},campaigns:[
{id:'temple-home',title:'Discover our temple',cta:'Explore',url:ROOT+'/',enabled:true,priority:0,start:0,end:4102444800000,apps:[APP],placements:['main_banner']},
{id:'temple-courses',title:'Explore spiritual learning',cta:'Learn more',url:ROOT+'/learning',enabled:true,priority:0,start:0,end:4102444800000,apps:[APP],placements:['main_banner']},
{id:'temple-seva',title:'Support temple seva',cta:'Explore',url:ROOT+'/donate',enabled:true,priority:0,start:0,end:4102444800000,apps:[APP],placements:['main_banner']}]};
const ID=/^[a-z0-9_-]{1,64}$/, APPID=/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/, UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const int=(v,l,h)=>Number.isSafeInteger(v)&&v>=l&&v<=h;
const sha=b=>createHash('sha256').update(b).digest('hex');
function safeURL(value, image=false){if(!str(value,2048))return false;try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)return false;if(image)return u.origin===ROOT&&u.pathname==='/api/devads'&&/^[a-f0-9]{64}$/.test(u.searchParams.get('image')||'')&&[...u.searchParams.keys()].length===1;
return ['www.srisriradhakrishnachandra.online','www.toolgi.online','www.iskconhadapsar.online'].includes(u.hostname)||(u.hostname==='play.google.com'&&u.pathname==='/store/apps/details'&&APPID.test(u.searchParams.get('id')||''));}catch{return false}}
function delivery(v){const d=v===undefined?{}:v;if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Invalid delivery settings');const banner=d.main_banner??'house',popup=d.promo_popup??'off',empty=d.empty_slot??false;if(!['house','admob','auto','off'].includes(banner)||!['house','off'].includes(popup)||typeof empty!=='boolean')throw Error('Invalid delivery settings');return {main_banner:banner,promo_popup:popup,empty_slot:empty};}
function translations(v){if(v===undefined)return {};if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid translations');const out={};for(const [k,t] of Object.entries(v)){if(!['en','hi','mr','te','ne','bn'].includes(k)||!t||!str(t.title,70)||!str(t.cta,20))throw Error('Invalid translations');out[k]={title:t.title.trim(),cta:t.cta.trim()};}return out;}
function normalize(v){if(!v||v.schema!==1||!['house','off','hybrid'].includes(v.mode)||typeof v.analytics!=='boolean'||!Array.isArray(v.campaigns)||v.campaigns.length>100)throw Error('Invalid configuration');const seen=new Set();const campaigns=v.campaigns.map(c=>{if(!c||!ID.test(c.id||'')||seen.has(c.id)||!str(c.title,70)||!str(c.cta,20)||!safeURL(c.url)||typeof c.enabled!=='boolean'||!int(c.priority,0,100)||!int(c.start,0,4102444800000)||!int(c.end,c.start+1,4102444800000)||!Array.isArray(c.apps)||c.apps.length>30||c.apps.some(a=>!APPID.test(a))||!Array.isArray(c.placements)||c.placements.length>20||c.placements.some(p=>!ID.test(p)))throw Error('Invalid campaign: '+String(c?.id||'').slice(0,64));seen.add(c.id);for(const k of ['image','imageDark'])if(c[k]&&!safeURL(c[k],true))throw Error('Invalid creative URL');return {id:c.id,title:c.title.trim(),cta:c.cta.trim(),url:c.url,enabled:c.enabled,priority:c.priority,start:c.start,end:c.end,apps:[...new Set(c.apps)],placements:[...new Set(c.placements)],image:c.image||'',imageDark:c.imageDark||'',translations:translations(c.translations)};});return {schema:1,mode:v.mode,analytics:v.analytics,delivery:delivery(v.delivery),campaigns}}
let pool;
async function db(){const uri=process.env.DEVADS_MONGODB_URI;if(!uri)return null;if(!pool){const client=new MongoClient(uri,{maxPoolSize:4,minPoolSize:0,serverSelectionTimeoutMS:4000,connectTimeoutMS:4000,socketTimeoutMS:8000});pool=client.connect().then(async()=>{const d=client.db('devads');await Promise.all([d.collection('events').createIndex({expiresAt:1},{expireAfterSeconds:0}),d.collection('events').createIndex({time:1,campaign:1,app:1}),d.collection('limits').createIndex({expiresAt:1},{expireAfterSeconds:0})]);return d}).catch(async e=>{pool=null;await client.close().catch(()=>{});throw e})}return pool}
async function config(d){if(!d)return DEFAULT;const c=await d.collection('settings').findOne({_id:'catalog'});return c?{...normalize(c),revision:c.revision}:DEFAULT}
function auth(req){const secret=process.env.DEVADS_ADMIN_TOKEN||'';const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(secret.length<32||token.length>512)return false;return timingSafeEqual(Buffer.from(sha(secret),'hex'),Buffer.from(sha(token),'hex'))}
function body(req,limit){const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body??{});if(Buffer.byteLength(raw)>limit)throw Error('Body too large');return JSON.parse(raw)}
function mime(buf){if(buf.length>=8&&buf.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return 'image/png';if(buf.length>=3&&buf[0]===255&&buf[1]===216&&buf[2]===255)return 'image/jpeg';if(buf.length>=12&&buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP')return 'image/webp';return null}
function settingReady(){return !!process.env.DEVADS_MONGODB_URI&&(process.env.DEVADS_ADMIN_TOKEN||'').length>=32}
async function acceptEvents(req,res,d){if(!d||!(await config(d)).analytics)return res.status(200).json({accepted:0,disabled:true});const salt=process.env.DEVADS_ADMIN_TOKEN;if(!salt||salt.length<32)return res.status(503).json({error:'analytics_not_configured'});const input=body(req,131072);if(!Array.isArray(input.events)||input.events.length>200)return res.status(400).json({error:'invalid_events'});const now=Date.now(),hour=Math.floor(now/3600000);const rawIP=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();const bucket=createHmac('sha256',salt).update(hour+'|'+rawIP).digest('hex');const quota=await d.collection('limits').findOneAndUpdate({_id:bucket},{$inc:{n:Math.max(1,input.events.length)},$setOnInsert:{expiresAt:new Date(now+7200000)}},{upsert:true,returnDocument:'after'});if(quota.n>1500)return res.status(429).json({error:'rate_limited'});const c=await config(d),byId=new Map(c.campaigns.map(x=>[x.id,x]));const valid=new Map();for(const e of input.events){const cam=byId.get(e?.campaign);if(!cam||!UUID.test(e.eventId||'')||!APPID.test(e.app||'')||!ID.test(e.placement||'')||!['impression','click'].includes(e.type)||!int(e.time,now-7*86400000,now+300000)||e.time<cam.start||e.time>=cam.end||(cam.apps.length&&!cam.apps.includes(e.app))||(cam.placements.length&&!cam.placements.includes(e.placement)))continue;valid.set(e.eventId,{_id:e.eventId,campaign:e.campaign,app:e.app,placement:e.placement,type:e.type,time:new Date(e.time),expiresAt:new Date(e.time+30*86400000)})}
if(valid.size)await d.collection('events').bulkWrite([...valid.values()].map(e=>({updateOne:{filter:{_id:e._id},update:{$setOnInsert:e},upsert:true}})),{ordered:false});return res.status(200).json({accepted:valid.size})}
// Isolated AdMob routing for Android builds that opt into schema 1.
const initialAds = {schema:1,revision:0,enabled:true,open:true,banner:true,home:true,
  ringtone:'interstitial',wallpaper:'interstitial',news:true,stickers:true,media:true,gap:10,every:3};
const timing24={every24:1,gap24:0.5};
function validateTiming(x){
  return [1,2,3,4,5,6].includes(x.every24)&&[0.5,1,2,3,5,10,15,20,30,60].includes(x.gap24);
}
function validAds(x){
  return x && Object.keys(x).length===Object.keys(initialAds).length &&
    Object.keys(initialAds).every(k=>Object.hasOwn(x,k)&&typeof x[k]===typeof initialAds[k]) &&
    x.schema===1 && Number.isSafeInteger(x.revision) && x.revision>=0 &&
    [x.ringtone,x.wallpaper].every(v=>['off','reward','interstitial'].includes(v)) &&
    [10,15,20,30,60].includes(x.gap) && [3,4,5,6].includes(x.every);
}
const iconChoices=['classic','darshan','sunrise','midnight','lotus'];
function validSlots(slots){
  if(!Array.isArray(slots)||slots.length>64)return false;
  const seen=new Set();
  return slots.every(x=>{
    if(!x||typeof x!=='object'||Object.keys(x).length!==3||typeof x.page!=='string'||typeof x.button!=='string'||
      x.page.length>120||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.html$/.test(x.page)||
      /kids|payment|donat|checkout|privacy|terms|admin|login|receipt|razorpay|granth-daan|temple-development|seva-|\/seva\/|^seva\/|(^|\/)pay[._/-]|japa|global_jap|darshan|bhakti_tube|aarti|mantras|vaishnav-geet|sadhana|return/i.test(x.page)||
      !/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(x.button)||!['reward','interstitial','off'].includes(x.format))return false;
    const key=x.page+'#'+x.button;if(seen.has(key))return false;seen.add(key);return true;
  });
}
async function mandirControl(req,res,d){
  const admin=req.query.admin==='1';
  if(admin&&!auth(req))return res.status(401).json({error:'Invalid admin token'});
  if(!d)return res.status(503).json({error:'Database unavailable'});
  const c=d.collection('mandir_ads_v1'),_id='android';
  if(req.method==='GET'){
    const record=await c.findOne({_id});const x=record?.settings??initialAds;
    if(!validAds(x))return res.status(503).json({error:'Invalid configuration'});
    if(!admin)res.setHeader('Cache-Control','public, max-age=15, s-maxage=60');
    const icons=admin||req.query.v==='28';
    const newer=icons||req.query.v==='27';
    const out=newer||['24','25'].includes(req.query.v)?{...x,...(validateTiming(record?.timing||{})?record.timing:timing24)}:x;
    if(icons)out.launcherIcon=iconChoices.includes(record?.launcherIcon)?record.launcherIcon:"classic";
    if(newer)out.slots=validSlots(record?.slots)?record.slots:[];
    return res.status(200).json(out);
  }
  if(!admin||req.method!=='PUT')return res.status(405).json({error:'Method not allowed'});
  if(!/^application\/json\b/i.test(req.headers['content-type']||''))return res.status(415).json({error:'JSON required'});
  const input=body(req,20000);
  if(!input||typeof input!=='object')return res.status(400).json({error:'Invalid settings'});
  const {gap24,every24,slots,launcherIcon,...x}=input;
  if(launcherIcon!==undefined&&!iconChoices.includes(launcherIcon))return res.status(400).json({error:'Invalid launcher icon'});
  if(slots!==undefined&&!validSlots(slots))return res.status(400).json({error:'Check page names, button IDs, protected pages and duplicate placements.'});
  const timing=gap24===undefined&&every24===undefined?null:{gap24,every24};
  if(timing&&!validateTiming(timing))return res.status(400).json({error:'Invalid timing'});
  if(!validAds(x))return res.status(400).json({error:'Invalid settings'});
  const settings={...x,revision:x.revision+1};
  const patch=timing?{settings,timing}:{settings};
  if(slots!==undefined)patch.slots=slots;
  if(launcherIcon!==undefined)patch.launcherIcon=launcherIcon;
  try{
    if(x.revision===0)await c.insertOne({_id,...patch});
    else {
      const result=await c.updateOne({_id,'settings.revision':x.revision},{$set:patch});
      if(!result.matchedCount)return res.status(409).json({error:'Settings changed. Reload before saving.'});
    }
  }catch(e){if(e.code===11000)return res.status(409).json({error:'Settings changed. Reload before saving.'});throw e}
  return res.status(200).json({...settings,...timing,...(launcherIcon===undefined?{}:{launcherIcon}),...(slots===undefined?{}:{slots})});
}

export default async function handler(req,res){res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');try{
const q=req.query||{},method=req.method,d=await db();
if(q.mandir==='1')return await mandirControl(req,res,d);
if(q.admin==='1'){
if(!settingReady())return res.status(503).json({error:'Configure DEVADS_MONGODB_URI and DEVADS_ADMIN_TOKEN in Vercel'});if(!auth(req))return res.status(401).json({error:'unauthorized'});
if(method==='GET'){const since=new Date(Date.now()-30*86400000);const stats=await d.collection('events').aggregate([{$match:{time:{$gte:since}}},{$group:{_id:{campaign:'$campaign',app:'$app',type:'$type'},count:{$sum:1}}},{$limit:3000}]).toArray();return res.status(200).json({config:await config(d),stats})}
if(method==='PUT'){const v=body(req,262144),c=normalize(v),rev=v.revision;if(!int(rev,0,Number.MAX_SAFE_INTEGER-1))return res.status(400).json({error:'invalid_revision'});const collection=d.collection('settings');if(rev===0){const old=await collection.findOne({_id:'catalog'});if(!old){try{await collection.insertOne({_id:'catalog',...c,revision:1});return res.status(200).json({...c,revision:1})}catch(e){if(e.code!==11000)throw e;return res.status(409).json({error:'revision_conflict'})}}}
const result=await collection.updateOne({_id:'catalog',revision:rev},{$set:{...c,revision:rev+1}});if(!result.matchedCount)return res.status(409).json({error:'revision_conflict'});return res.status(200).json({...c,revision:rev+1})}
if(method==='POST'&&q.upload==='1'){const v=body(req,360000);if(!str(v.data,350000)||!/^[A-Za-z0-9+/]+={0,2}$/.test(v.data))return res.status(400).json({error:'invalid_image'});const buf=Buffer.from(v.data,'base64'),type=mime(buf);if(!type||buf.length>262144)return res.status(400).json({error:'Use PNG, JPEG or WebP, maximum 256 KiB'});const id=sha(buf);await d.collection('images').updateOne({_id:id},{$setOnInsert:{type,data:v.data,createdAt:new Date()}},{upsert:true});return res.status(200).json({url:ROOT+'/api/devads?image='+id})}
return res.status(405).json({error:'method_not_allowed'})}
if(method==='GET'&&typeof q.image==='string'){if(!d||!/^[a-f0-9]{64}$/.test(q.image))return res.status(404).end();const item=await d.collection('images').findOne({_id:q.image});if(!item)return res.status(404).end();const b=Buffer.from(item.data,'base64'),type=mime(b);if(!type||sha(b)!==q.image)return res.status(500).end();res.setHeader('Content-Type',type);res.setHeader('Cache-Control','public, max-age=31536000, immutable');return res.status(200).send(b)}
if(method==='GET'||method==='HEAD'){const c=await config(d);res.setHeader('Cache-Control','public, max-age=60, s-maxage=120, stale-while-revalidate=60');if(method==='HEAD')return res.status(200).end();return res.status(200).json(c)}
if(method==='POST')return await acceptEvents(req,res,d);
return res.status(405).json({error:'method_not_allowed'})
}catch(e){if(e instanceof SyntaxError||/^Invalid|^Body too large/.test(e.message||''))return res.status(400).json({error:String(e.message).slice(0,150)});console.error('DevAds',e.name);return res.status(503).json({error:'service_unavailable'})}}



