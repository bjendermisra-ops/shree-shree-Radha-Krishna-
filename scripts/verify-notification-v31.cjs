const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
process.env.RADHA_FCM_PRIVATE_KEY=privateKey.export({type:'pkcs8',format:'pem'});
process.env.FCM_ADMIN_KEY='test-admin-key';
const handler=require('../notification/api/send-push.js');
const {rulesPrivate,safeLink,internalLink,payload}=handler._test;
assert.equal(rulesPrivate({}),true);
assert.equal(rulesPrivate({'.read':true}),false);
assert.equal(rulesPrivate({'.write':'auth != null'}),false);
assert.equal(rulesPrivate({'$any':{'.read':true}}),false);
assert.equal(rulesPrivate({notification_delivery_v31:{'.write':false,'sub':{'.read':true}}}),false);
assert.equal(safeLink('javascript:alert(1)'),null);
assert.equal(safeLink('../secret.html'),null);
assert.equal(safeLink(), 'index.html');
assert.equal(internalLink('https://www.srisriradhakrishnachandra.online/open/content?type=geet&id=vs-abcd'),true);
assert.equal(internalLink('https://example.com/path'),false);
let sent=[],db=new Map(),rules={}, lastMessage;
function response(data,status=200){return {ok:status<300,status,headers:new Headers(),json:async()=>data,text:async()=>JSON.stringify(data)};}
global.fetch=async function(url,opts){
  if(url==='https://oauth2.googleapis.com/token')return response({access_token:'test-oauth',expires_in:3600});
  if(url.includes('fcm.googleapis.com/')){lastMessage=JSON.parse(opts.body);sent.push(lastMessage);return response({name:'projects/test/messages/123'});}
  if(url.includes('firebaseio.com')||url.includes('firebasedatabase.app')){
    const u=new URL(url),p=u.pathname.replace(/\.json$/,'');
    if(p==='/.settings/rules')return response({rules});
    if(opts.method==='PUT')db.set(p,JSON.parse(opts.body));
    else if(opts.method==='PATCH'){
      const changes=JSON.parse(opts.body);
      if(p.includes('/receipts/')){for(const [name,val] of Object.entries(changes)){const path=p+'/'+name.split('/')[0];db.set(path,{...db.get(path),[name.split('/')[1]]:val});}}
      else db.set(p,{...db.get(p),...changes});
    }else if(p.endsWith('/campaigns'))return response(Object.fromEntries([...db].filter(([k])=>k.startsWith(p+'/')).map(([k,v])=>[k.slice(p.length+1),v])));
    return response(db.get(p)||null);
  }
  throw Error('Unexpected network');
};
async function call(body,key='test-admin-key'){
  let result,status=200;
  const res={setHeader(){},status(n){status=n;return this;},json(x){result=x;return this;}};
  await handler({method:'POST',body,headers:{'x-admin-key':key}},res);
  return {status,result};
}
(async()=>{
  assert.equal((await call({title:'a',body:'b'},'wrong')).status,401);
  assert.equal((await call({title:'a',body:'b',actionUrl:'javascript:alert(1)'})).status,400);
  assert.equal((await call({title:'a',body:'क'.repeat(1500)})).status,400);
  const r=await call({title:'Important',body:'New event',isLoudAlert:true,actionUrl:'https://www.srisriradhakrishnachandra.online/open/content?type=geet&id=vs-abcd'});
  assert.equal(r.status,200);assert.equal(r.result.metricsEnabled,true);
  assert.equal(lastMessage.message.android.priority,'HIGH');assert.equal(lastMessage.message.android.ttl,'86400s');
  assert.equal(lastMessage.message.data.open_in_app,'true');assert.equal(lastMessage.message.topic,'temple_all');
  assert.equal(lastMessage.message.android.collapse_key,undefined);assert.equal(lastMessage.message.data.receipt_token.length,43);
  const id=r.result.campaignId,token=lastMessage.message.data.receipt_token,receipt='a'.repeat(64);
  assert.equal((await call({op:'receipt',campaignId:id,token:'bad',receipt,flags:3},'')).status,400);
  assert.equal((await call({op:'receipt',campaignId:id,token,receipt,flags:3},'')).status,200);
  assert.equal((await call({op:'receipt',campaignId:id,token,receipt,flags:7},'')).status,200);
  let stat=await call({op:'stats',campaignId:id});assert.equal(stat.result.received,1);assert.equal(stat.result.posted,1);assert.equal(stat.result.opened,1);
  let feed=await call({op:'feed'},'');assert.equal(feed.result.notices[0].id,id);
  const normal=await call({title:'Normal',body:'A notice'});assert.equal(normal.status,200);assert.equal(lastMessage.message.android.ttl,'21600s');assert.equal(lastMessage.message.data.target_page,'index.html');
  assert.equal(sent.length,2);
  console.log('PASS: authenticated send, validation/payload size, normal/important TTL, trusted deep link, signed receipt, duplicate receipt, receipt counts, public feed, database rules privacy guards.');
})().catch(e=>{console.error(e);process.exitCode=1});
