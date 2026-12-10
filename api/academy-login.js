import {MongoClient} from 'mongodb';
import {createHash,createHmac} from 'node:crypto';
const ORIGIN='https://bjendermisra-ops.github.io',HEX=/^[0-9a-f]{64}$/,B64=/^[A-Za-z0-9_-]+$/,TTL=5*60*1000;
const hash=s=>createHash('sha256').update(s).digest('hex');
let pool;
async function db(){if(!pool){const uri=process.env.ACADEMY_RELAY_MONGODB_URI;if(!uri||!process.env.ACADEMY_RELAY_RATE_KEY)throw Error('not configured');const client=new MongoClient(uri,{maxPoolSize:3,minPoolSize:0,serverSelectionTimeoutMS:4000,socketTimeoutMS:6000});pool=client.connect().then(async()=>{const d=client.db('academy_login_relay');await Promise.all([d.collection('sessions').createIndex({expiresAt:1},{expireAfterSeconds:0}),d.collection('limits').createIndex({expiresAt:1},{expireAfterSeconds:0})]);return d}).catch(async e=>{pool=null;await client.close().catch(()=>{});throw e})}return pool}
export default async function handler(req,res){
res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Vary','Origin');
if(req.headers.origin===ORIGIN){res.setHeader('Access-Control-Allow-Origin',ORIGIN);res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type')}
if(req.method==='OPTIONS')return res.status(req.headers.origin===ORIGIN?204:403).end();
if(req.method==='GET'&&req.query?.health==='1'){try{await db();return res.status(200).json({ready:true})}catch{return res.status(503).json({ready:false})}}
if(req.method!=='POST'||req.headers.origin!==ORIGIN)return res.status(403).json({error:'forbidden'});
try{
const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body??{});if(Buffer.byteLength(raw)>16000)return res.status(413).json({error:'too_large'});const p=JSON.parse(raw);
if(!p||!HEX.test(p.id||'')||!['start','finish','read','cancel'].includes(p.action))return res.status(400).json({error:'invalid_request'});
const d=await db(),now=Date.now(),slot=Math.floor(now/60000),ip=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim(),bucket=createHmac('sha256',process.env.ACADEMY_RELAY_RATE_KEY).update(slot+'|'+ip+'|'+(p.action==='start'?'start':'other')).digest('hex');
const count=await d.collection('limits').findOneAndUpdate({_id:bucket},{$inc:{n:1},$setOnInsert:{expiresAt:new Date(now+120000)}},{upsert:true,returnDocument:'after'});
if(count.n>(p.action==='start'?12:180))return res.status(429).json({error:'rate_limited'});
const s=d.collection('sessions'),live={_id:p.id,expiresAt:{$gt:new Date(now)}};
if(p.action==='start'){
if(!HEX.test(p.readHash||'')||!HEX.test(p.writeHash||'')||p.readHash===p.writeHash)return res.status(400).json({error:'invalid_request'});
try{await s.insertOne({_id:p.id,readHash:p.readHash,writeHash:p.writeHash,expiresAt:new Date(now+TTL),state:'pending'});return res.status(201).json({ok:true,expiresAt:now+TTL})}catch(e){if(e.code===11000)return res.status(409).json({error:'duplicate'});throw e}
}
if(!HEX.test(p.proof||''))return res.status(400).json({error:'invalid_request'});
if(p.action==='finish'){
if(typeof p.box!=='string'||p.box.length<64||p.box.length>12000||!B64.test(p.box)||typeof p.iv!=='string'||p.iv.length!==16||!B64.test(p.iv))return res.status(400).json({error:'invalid_payload'});
const r=await s.updateOne({...live,writeHash:hash(p.proof),state:'pending'},{$set:{state:'ready',box:p.box,iv:p.iv},$unset:{writeHash:''}});return res.status(r.matchedCount?200:404).json({ok:!!r.matchedCount});
}
const filter={...live,readHash:hash(p.proof)};
if(p.action==='cancel'){await s.deleteOne(filter);return res.status(200).json({ok:true})}
const row=await s.findOneAndDelete({...filter,state:'ready'},{projection:{box:1,iv:1}});
if(row)return res.status(200).json({state:'ready',box:row.box,iv:row.iv});
const pending=await s.findOne({...filter,state:'pending'},{projection:{_id:1}});return res.status(pending?200:404).json({state:pending?'pending':'expired'});
}catch(e){if(e instanceof SyntaxError)return res.status(400).json({error:'invalid_json'});console.error('academy relay',e.name);return res.status(503).json({error:'unavailable'})}}
