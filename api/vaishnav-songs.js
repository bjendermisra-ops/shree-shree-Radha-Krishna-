import catalog from '../server/vaishnav-song-catalog.js';
import {createHash} from 'node:crypto';

const ID=/^[a-z0-9][a-z0-9_-]{0,95}$/;
const LANG=/^[a-z]{2,3}(?:-[A-Z]{2})?$/;
const string=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const approved=p=>p?.approved===true&&p.redistribute===true&&p.monetized===true&&string(p.reference,250)&&string(p.attribution,300);
const mapText=(v,max)=>Object.fromEntries(Object.entries(v||{}).filter(([k,t])=>LANG.test(k)&&string(t,max)));
function audioUrl(v,hosts){
  if(!string(v,2048))return false;
  try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&hosts.includes(u.hostname)&&/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(u.pathname)}catch{return false}
}
export function normalize(raw){
  if(raw?.schema!==1||!string(raw.revision,100)||!Array.isArray(raw.songs)||raw.songs.length>5000)throw Error('Invalid catalog');
  const hosts=(Array.isArray(raw.approvedAudioHosts)?raw.approvedAudioHosts:[]).filter(h=>typeof h==='string'&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(h));
  const seen=new Set(),songs=[];
  for(const s of raw.songs){
    if(!s||!ID.test(s.id||'')||seen.has(s.id))throw Error('Invalid or duplicate song ID');
    seen.add(s.id);
    if(!approved(s.permission))continue;
    const titles=mapText(s.titles,250);
    if(!Object.keys(titles).length||!string(s.author,250)||!Array.isArray(s.verses)||!s.verses.length||s.verses.length>250)throw Error('Invalid approved song');
    const verses=s.verses.map((v,i)=>{
      const lyrics=mapText(v?.lyrics,12000),translations=mapText(v?.translations,12000),wordMeanings=mapText(v?.wordMeanings,12000);
      if(!Object.keys(lyrics).length)throw Error('Missing lyrics');
      return {number:i+1,lyrics,translations,wordMeanings};
    });
    const tracks=[],trackIds=new Set();
    if(Array.isArray(s.tracks)&&s.tracks.length>100)throw Error('Too many recordings');
    for(const t of Array.isArray(s.tracks)?s.tracks:[]){
      if(!approved(t?.permission))continue;
      if(!ID.test(t.id||'')||trackIds.has(t.id)||!string(t.performer,250)||!audioUrl(t.url,hosts))throw Error('Invalid approved recording');
      trackIds.add(t.id);
      const cues=[];let last=-1;
      for(const c of Array.isArray(t.cues)?t.cues:[]){
        if(!integer(c.verse,1,verses.length)||!integer(c.ms,0,43200000)||c.ms<=last)throw Error('Invalid cue');
        last=c.ms;cues.push({verse:c.verse,ms:c.ms});
      }
      tracks.push({id:t.id,performer:t.performer,url:t.url,offline:t.permission.offline===true,attribution:t.permission.attribution,
        ...(integer(t.bytes,1,100*1024*1024)?{bytes:t.bytes}:{}),
        ...(/^[a-f0-9]{64}$/i.test(t.sha256||'')?{sha256:t.sha256.toLowerCase()}:{}),cues});
    }
    songs.push({id:s.id,titles,author:s.author,category:string(s.category,80)?s.category:'Other',attribution:s.permission.attribution,offline:s.permission.offline===true,verses,tracks});
  }
  return {schema:1,revision:raw.revision,source:string(raw.source,200)?raw.source:'Temple library',songs};
}
const summary=s=>({id:s.id,titles:s.titles,author:s.author,category:s.category,offline:s.offline,trackCount:s.tracks.length,languages:[...new Set(s.verses.flatMap(v=>Object.keys(v.lyrics)))]});
const text=s=>s.normalize('NFKC').toLowerCase();
export function queryCatalog(data,q={}){
  const param=(k,d='')=>{const v=q[k];if(v===undefined)return d;if(typeof v!=='string'||v.length>200)throw Error('Invalid parameter');return v};
  const mode=param('mode','list'),id=param('id'),lang=param('lang'),search=text(param('q')).trim();
  if(lang&&!LANG.test(lang))throw Error('Invalid language');
  if(mode==='health')return {status:200,body:{schema:1,revision:data.revision,songCount:data.songs.length,recordingCount:data.songs.reduce((a,s)=>a+s.tracks.length,0),contentReady:data.songs.length>0}};
  if(mode==='song'){
    if(!ID.test(id))throw Error('Invalid song ID');
    const s=data.songs.find(x=>x.id===id);return s?{status:200,body:{revision:data.revision,song:s}}:{status:404,body:{error:'song_not_found'}};
  }
  if(mode!=='list'&&mode!=='offline')throw Error('Invalid mode');
  const limit=Number(param('limit','50')),offset=Number(param('offset','0'));
  if(!integer(limit,1,100)||!integer(offset,0,5000))throw Error('Invalid pagination');
  const matches=data.songs.filter(s=>(mode!=='offline'||s.offline)&&(!lang||s.verses.some(v=>v.lyrics[lang]))&&(!search||text([s.author,s.category,...Object.values(s.titles),...s.verses.flatMap(v=>[...Object.values(v.lyrics),...Object.values(v.translations)])].join(' ')).includes(search)));
  return {status:200,body:{schema:1,revision:data.revision,total:matches.length,nextOffset:offset+limit<matches.length?offset+limit:null,songs:matches.slice(offset,offset+limit).map(s=>mode==='offline'?{...s,tracks:s.tracks.filter(t=>t.offline)}:summary(s))}};
}
let data=null;
export default function handler(req,res){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','If-None-Match');
  res.setHeader('Access-Control-Expose-Headers','ETag');
  if(req.method==='OPTIONS')return res.status(204).end();
  if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD, OPTIONS');return res.status(405).json({error:'method_not_allowed'})}
  try{data??=normalize(catalog)}catch{res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'catalog_invalid'})}
  let out;try{out=queryCatalog(data,req.query)}catch{return res.status(400).json({error:'invalid_request'})}
  const body=JSON.stringify(out.body);
  if(Buffer.byteLength(body)>4*1024*1024)return res.status(413).json({error:'reduce_page_size'});
  const etag='"'+createHash('sha256').update(body).digest('hex')+'"';
  res.setHeader('ETag',etag);
  res.setHeader('Cache-Control',out.status===200?'public, max-age=60, s-maxage=300, stale-while-revalidate=60':'no-store');
  if(out.status===200&&req.headers['if-none-match']===etag)return res.status(304).end();
  if(req.method==='HEAD')return res.status(out.status).end();
  return res.status(out.status).json(out.body);
}
