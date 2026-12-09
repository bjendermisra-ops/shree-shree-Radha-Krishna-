import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const unapproved={approved:false,redistribute:false,monetized:false,offline:false,reference:'pending-source-review',attribution:'VS Nectar / original content owner'};
function permission(map,id){return has(map,id)?{...unapproved,...map[id]}:{...unapproved}}
function parts(body){
 const cut=body.search(/^\s*TRANSLATION\b.*$/im);
 const l=(cut<0?body:body.slice(0,cut)).trim();
 const t=cut<0?'':body.slice(cut).replace(/^\s*TRANSLATION\b[^\n]*\n?/i,'').trim();
 function numbered(text){const ms=[...text.matchAll(/^\s*(?:\((\d+)\)|(\d+)\))\s*/gm)];if(!ms.length)return null;
 if(text.slice(0,ms[0].index).trim())return null;
 const out=ms.map((m,i)=>({n:Number(m[1]||m[2]),text:text.slice(m.index+m[0].length,ms[i+1]?.index??text.length).trim()}));
 return out.every((x,i)=>x.n===i+1&&x.text)?out:null;
 }
 return {l,t,lv:numbered(l),tv:numbered(t)};
}
function versesFor(s,localized){
 const base=parts(s.body),langs={en:base};
 for(const [lang,rec] of Object.entries(localized))if(rec?.body&&parts(rec.body).l)langs[lang]=parts(rec.body);
 if(!base.l)return null;
 const n=base.lv?.length||0;
 const aligned=n>0&&Object.values(langs).every(x=>x.lv?.length===n&&(!x.t||x.tv?.length===n));
 const rows=aligned?Array.from({length:n},(_,i)=>({lyrics:Object.fromEntries(Object.entries(langs).map(([k,x])=>[k,x.lv[i].text])),translations:Object.fromEntries(Object.entries(langs).filter(([,x])=>x.t).map(([k,x])=>[k,x.tv[i].text])),wordMeanings:{}})):[{lyrics:Object.fromEntries(Object.entries(langs).map(([k,x])=>[k,x.l])),translations:Object.fromEntries(Object.entries(langs).filter(([,x])=>x.t).map(([k,x])=>[k,x.t])),wordMeanings:{}}];
 if(rows.some(v=>[...Object.values(v.lyrics),...Object.values(v.translations)].some(t=>t.length>12000)))return null;
 return rows;
}
export function convert(source,approvals={}){
 if(source.schema!==1||!Array.isArray(source.songs)||source.songs.length>5000)throw Error('Bad source schema');
 const hosts=new Set(),songs=[],review=[],seen=new Set();
 for(const s of source.songs){
  if(typeof s.name!=='string'||typeof s.body!=='string'||!Array.isArray(s.link))throw Error('Bad source record');
  const id='vs-'+hash(s.name);if(seen.has(id))throw Error('Duplicate song');seen.add(id);
  const localized=Object.fromEntries(Object.entries(source.languages||{}).filter(([,dict])=>has(dict,s.name)).map(([k,dict])=>[k,dict[s.name]]));
  const verses=versesFor(s,localized);if(!verses){review.push({id,name:s.name,reason:'Missing lyrics or long unaligned source body; manual review required'});continue}
  const tracks=[],trackSeen=new Set();
  for(const t of s.link){const u=new URL(t.linkaddress);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.pathname.toLowerCase().endsWith('.mp3'))throw Error('Invalid audio URL');
   const tid='rec-'+hash(s.name+'\0'+t.linkname+'\0'+u.href);if(trackSeen.has(tid))continue;trackSeen.add(tid);hosts.add(u.hostname);
   tracks.push({id:tid,performer:t.linkname,url:u.href,permission:permission(approvals.recordings,tid),cues:[]});
  }
  songs.push({id,titles:{en:s.name,...Object.fromEntries(Object.entries(localized).map(([k,x])=>[k,x.name]))},author:s.author||'Not specified in source',category:s.book||'Vaishnav Geet',permission:permission(approvals.songs,id),verses,tracks});
 }
 return {catalog:{schema:1,revision:source.revision,source:'VS Nectar 4.2.0 / original content owners',approvedAudioHosts:[...hosts].sort(),songs},review};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [input,output,approvalFile]=process.argv.slice(2);if(!input||!output)throw Error('Usage: node scripts/import-vsnectar.mjs SOURCE.json OUTPUT.js [APPROVALS.json]');
 const {catalog,review}=convert(JSON.parse(fs.readFileSync(input,'utf8')),approvalFile?JSON.parse(fs.readFileSync(approvalFile,'utf8')):{});
 fs.writeFileSync(output,'export default '+JSON.stringify(catalog,null,2)+';\n');fs.writeFileSync(output+'.review.json',JSON.stringify(review,null,2));
 console.log(JSON.stringify({songs:catalog.songs.length,recordings:catalog.songs.reduce((n,s)=>n+s.tracks.length,0),review:review.length,approvedSongs:catalog.songs.filter(s=>s.permission.approved&&s.permission.redistribute&&s.permission.monetized).length}));
}
