// Radha Krishna Chandra FCM v1 gateway. Existing Firebase project, credentials and admin key.
const crypto = require('node:crypto');
const PROJECT_ID = 'radha-krishna-chandra';
const CLIENT_EMAIL = 'firebase-adminsdk-fbsvc@radha-krishna-chandra.iam.gserviceaccount.com';
const DB = 'https://radha-krishna-chandra-default-rtdb.asia-southeast1.firebasedatabase.app';
const ROOT = 'notification_delivery_v31';
const RETENTION = 7 * 86400000;
const MAX_DATA_BYTES = 1900; // topic messages have a smaller payload budget
// Accept a Firebase download directly in the production secret or a PEM.
function key(){
  const raw=process.env.RADHA_FCM_PRIVATE_KEY?.trim();
  if(!raw)return '';
  try{
    if(!raw.startsWith('{'))return raw.replace(/\\n/g,'\n');
    const account=JSON.parse(raw);
    if(account.type!=='service_account'||account.project_id!==PROJECT_ID||
       account.client_email!==CLIENT_EMAIL||typeof account.private_key!=='string')return '';
    return account.private_key;
  }catch{return '';}
}

async function validateSender(){
  if(!key())return false;
  try{
    const access=await accessToken('https://www.googleapis.com/auth/firebase.messaging');
    const response=await fetch('https://fcm.googleapis.com/v1/projects/'+PROJECT_ID+'/messages:send',{
      method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},
      body:JSON.stringify({validate_only:true,message:{topic:'mandir_setup_validation',data:{check:'1'}}}),
      signal:AbortSignal.timeout(6000)
    });
    return response.ok;
  }catch{return false;}
}
const digest = value => crypto.createHash('sha256').update(value).digest();
const equal = (a,b) => typeof a === 'string' && typeof b === 'string' && crypto.timingSafeEqual(digest(a),digest(b));
const browserKey=()=>process.env.MANDIR_PANEL_DIGEST||'';
const origin='https://www.srisriradhakrishnachandra.online';
const fromPanel=req=>req.headers.origin===origin && req.headers['x-mandir-panel']==='1';
function session(req){
  if(!fromPanel(req)||!browserKey())return false;
  const v=(req.headers.cookie||'').match(/(?:^|; *)__Host-mandirPush=(\d{13})\.([a-f0-9]{64})(?:;|$)/);
  return !!v&&Number(v[1])>Date.now()&&equal(v[2],signExpiry(v[1]));
}
function signExpiry(expires){return crypto.createHmac('sha256',browserKey()).update('notify:'+expires).digest('hex')}
const admin = req => session(req) || !!process.env.FCM_ADMIN_KEY && equal(req.headers['x-admin-key'],process.env.FCM_ADMIN_KEY);
const validId = id => typeof id === 'string' && /^\d{13}-[a-f0-9]{24}$/.test(id);
const stamp = id => Number(id.slice(0,13));
const expired = id => !validId(id) || Date.now()-stamp(id)>RETENTION || stamp(id)>Date.now()+60000;
const signature = id => crypto.createHmac('sha256',key()).update('temple-notice-v31:'+id).digest('base64url');
const fail = (res,status,reason) => res.status(status).json({success:false,reason});
const tokens = new Map();

async function accessToken(scope) {
  const existing=tokens.get(scope);
  if(existing && existing.until>Date.now()+60000)return existing.value;
  const now=Math.floor(Date.now()/1000);
  const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
  const input=b64({alg:'RS256',typ:'JWT'})+'.'+b64({
    iss:CLIENT_EMAIL,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600
  });
  const assertion=input+'.'+crypto.createSign('RSA-SHA256').update(input).sign(key()).toString('base64url');
  const r=await fetch('https://oauth2.googleapis.com/token',{
    method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),
    signal:AbortSignal.timeout(6000)
  });
  const data=await r.json();
  if(!r.ok||typeof data.access_token!=='string')throw Error('OAuth unavailable');
  tokens.set(scope,{value:data.access_token,until:Date.now()+Math.min(3500,Number(data.expires_in)||3600)*1000});
  return data.access_token;
}
async function rt(path,{method='GET',data,query=''}={},token){
  const r=await fetch(DB+'/'+path+'.json'+query,{method,headers:{
    Authorization:'Bearer '+token,'Content-Type':'application/json'
  },body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(4500)});
  if(!r.ok)throw Error('Notification store unavailable');
  // Bound memory on large campaigns rather than pretending to know their totals.
  if(Number(r.headers.get('content-length')||0)>8000000)throw Error('Metrics response too large');
  const raw=await r.text();if(raw.length>8000000)throw Error('Metrics response too large');
  return JSON.parse(raw||'null');
}
// Refuse to write metrics if an existing global or wildcard rule could grant client access.
function rulesPrivate(rules){
  if(!rules||typeof rules!=='object')return false;
  const denied=v=>v===undefined||v===false||v==='false';
  if(!denied(rules['.read'])||!denied(rules['.write']))return false;
  if(Object.keys(rules).some(k=>k.startsWith('$')))return false;
  function inspect(node){
    if(node===undefined)return true;
    if(!node||typeof node!=='object'||Array.isArray(node))return false;
    if(!denied(node['.read'])||!denied(node['.write']))return false;
    return Object.entries(node).every(([k,v])=>k.startsWith('.')||inspect(v));
  }
  return inspect(rules[ROOT]);
}
let ruleCache;
async function metricsToken(){
  const token=await accessToken('https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email');
  if(ruleCache&&ruleCache.until>Date.now()){if(!ruleCache.ok)throw Error('Metrics rules not private');return token;}
  const config=await rt('.settings/rules',{},token);
  let ok=rulesPrivate(config?.rules||config);
  ruleCache={ok,until:Date.now()+60000};
  if(!ok)throw Error('Metrics rules not private');
  return token;
}
function safeLink(value){
  if(!value)return 'index.html';
  if(typeof value!=='string'||value.length>800||/[\u0000-\u0020\\]/.test(value))return null;
  if(/^[a-zA-Z0-9_/-]+\.html(?:[?#][^\s]*)?$/.test(value)&&!value.startsWith('/')&&!value.includes('..'))return value;
  try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443'))return u.href;}catch{}
  return null;
}
function internalLink(link){
  if(!link.startsWith('https://'))return true;
  const u=new URL(link);
  return (u.hostname==='bjendermisra-ops.github.io'&&u.pathname.startsWith('/iskcon-mob/'))
    || (u.hostname==='www.srisriradhakrishnachandra.online'&&['/open/content','/open/content.html','/bhakti/watch','/bhakti/watch.html','/darshan/view','/darshan/view.html'].includes(u.pathname));
}
function payload({title,body,imageUrl,actionUrl,topic,isLoudAlert,campaignId,receiptToken}){
  const data={title,body,target_page:actionUrl,open_in_app:internalLink(actionUrl)?'true':'false',
    sound_mode:isLoudAlert?'loud':'normal',campaign_id:campaignId};
  if(imageUrl)data.image=imageUrl;
  if(receiptToken)data.receipt_token=receiptToken;
  // No collapse key: distinct important notices must not replace each other while offline.
  return {message:{topic,data,android:{priority:'HIGH',ttl:isLoudAlert?'86400s':'21600s'}}};
}
async function recordReceipt(input,res){
  const {campaignId:id,token,receipt,flags}=input;
  if(!validId(id)||expired(id))return res.status(410).json({success:false,expired:true});
  if(!equal(token,signature(id))||typeof receipt!=='string'||!/^[a-f0-9]{64}$/.test(receipt)
    ||!Number.isInteger(flags)||flags<1||flags>7||!(flags&1))return fail(res,400,'Invalid receipt');
  try{
    const auth=await metricsToken();
    const campaign=await rt(ROOT+'/campaigns/'+id,{},auth);
    if(!campaign)return res.status(410).json({success:false,expired:true});
    const patch={['received/'+receipt]:true};
    if(flags&2)patch['posted/'+receipt]=true;
    if(flags&4)patch['opened/'+receipt]=true;
    await rt(ROOT+'/receipts/'+id,{method:'PATCH',data:patch},auth);
    return res.status(200).json({success:true});
  }catch{return fail(res,503,'Delivery metrics temporarily unavailable');}
}
async function stats(id,res){
  if(expired(id))return fail(res,410,'Campaign expired');
  try{
    const auth=await metricsToken();
    const c=await rt(ROOT+'/campaigns/'+id,{},auth);
    if(!c)return fail(res,404,'No tracked campaign');
    const counts=await Promise.all(['received','posted','opened'].map(async event=>{
      const value=await rt(ROOT+'/receipts/'+id+'/'+event,{query:'?shallow=true'},auth);
      return value&&typeof value==='object'?Object.keys(value).length:0;
    }));
    return res.status(200).json({success:true,accepted:c.accepted===true,received:counts[0],posted:counts[1],opened:counts[2],
      note:'V31 app-confirmed estimates only; topic audience size and actual screen impressions are unknown.'});
  }catch{return fail(res,503,'Delivery metrics unavailable');}
}
async function feed(res){
  try{
    const auth=await metricsToken();
    const raw=await rt(ROOT+'/campaigns',{query:'?orderBy=%22%24key%22&limitToLast=30'},auth);
    const notices=Object.entries(raw||{}).filter(([id,n])=>!expired(id)&&n?.accepted===true&&n.topic==='temple_all')
      .sort(([a],[b])=>b.localeCompare(a)).slice(0,20).map(([id,n])=>({id,title:n.title,body:n.body,link:n.link,external:n.external}));
    return res.status(200).json({success:true,notices});
  }catch{return fail(res,503,'Announcement feed unavailable');}
}
async function prune(auth){
  try{
    const cut=String(Date.now()-RETENTION).padStart(13,'0')+'-~';
    const rows=await rt(ROOT+'/campaigns',{query:'?orderBy=%22%24key%22&endAt='+encodeURIComponent(JSON.stringify(cut))+'&limitToFirst=10'},auth);
    if(!rows)return;
    const updates={};
    for(const id of Object.keys(rows))if(validId(id)&&expired(id)){updates['campaigns/'+id]=null;updates['receipts/'+id]=null;}
    if(Object.keys(updates).length)await rt(ROOT,{method:'PATCH',data:updates},auth);
  }catch{}
}
let checkPromise;
async function handler(req,res) {
  // Temporary non-delivery commissioning check. No user input goes to Google.
  if(req.method==='GET' && req.query?.op==='ed620bb4f59a9f074505e906f428119e' && Date.now()<1798884641000){
    res.setHeader('Cache-Control','no-store');
    checkPromise ??= validateSender();
    return res.status(200).json({validated:await checkPromise});
  }
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');
  if(req.method==='GET'&&req.query?.op==='panel-status')return res.status(200).json({sessionValidation:true,panel:!!browserKey(),senderConfigured:!!key()});
  if(req.method!=='POST')return fail(res,405,'Method Not Allowed');
  const input=req.body||{};
  if(['pair','session','lock'].includes(input.op)){
    if(!fromPanel(req))return fail(res,403,'Open the official notification page');
    if(input.op==='lock'){
      res.setHeader('Set-Cookie','__Host-mandirPush=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
      return res.status(200).json({locked:true});
    }
    if(input.op==='pair'){
      if(!browserKey()||typeof input.token!=='string'||!/^[a-f0-9]{64}$/.test(input.token)||!equal(digest(input.token).toString('hex'),browserKey()))return fail(res,401,'Invalid private link');
      const expires=String(Date.now()+2592000000);
      res.setHeader('Set-Cookie','__Host-mandirPush='+expires+'.'+signExpiry(expires)+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000');
    }else if(!session(req))return fail(res,401,'Private link required');
    return res.status(200).json({success:true,configured:input.op==='session'?await validateSender():!!key()});
  }
  if(!key()||(!process.env.FCM_ADMIN_KEY&&!browserKey()))return fail(res,503,'Notification service is not configured');
  if(input.op==='receipt')return recordReceipt(input,res);
  if(input.op==='feed')return feed(res);
  if(!admin(req))return fail(res,401,'Admin authentication required');
  if(input.op==='stats')return stats(input.campaignId,res);
  if(input.op==='readiness'){
    try{await metricsToken();return res.status(200).json({success:true,metrics:true});}
    catch{return res.status(200).json({success:true,metrics:false,reason:'Metrics store or private rules unavailable'});}
  }
  if(input.op)return fail(res,400,'Unknown operation');
  const {title,body,imageUrl,topic,isLoudAlert}=input;
  if(typeof title!=='string'||!title.trim()||title.length>200)return fail(res,400,'Invalid Title');
  if(typeof body!=='string'||!body.trim()||body.length>4000)return fail(res,400,'Invalid Body');
  if(topic&&(typeof topic!=='string'||!/^[A-Za-z0-9_.~%-]{1,128}$/.test(topic)))return fail(res,400,'Invalid topic');
  const targetTopic=!topic||topic==='all'||topic==='temple_all'?'temple_all':topic;
  const safeAction=safeLink(input.actionUrl);
  const safeImg=imageUrl?safeLink(imageUrl):'';
  if(!safeAction||(imageUrl&&(!safeImg||!safeImg.startsWith('https://'))))return fail(res,400,'Invalid notification destination');
  const campaignId=String(Date.now()).padStart(13,'0')+'-'+crypto.randomBytes(12).toString('hex');
  const fields={title:title.trim(),body:body.trim(),imageUrl:safeImg,actionUrl:safeAction,topic:targetTopic,isLoudAlert:isLoudAlert===true,campaignId};
  const provisional=payload({...fields,receiptToken:signature(campaignId)});
  if(Buffer.byteLength(JSON.stringify(provisional.message.data),'utf8')>MAX_DATA_BYTES)return fail(res,400,'Notification too large for a topic; shorten text or links');
  let auth=null,tracked=false;
  try{
    // Tracking is best effort. Failure to provision it must not prevent an important push.
    auth=await metricsToken();
    await rt(ROOT+'/campaigns/'+campaignId,{method:'PUT',data:{title:fields.title,body:fields.body,
      link:safeAction,external:!internalLink(safeAction),topic:targetTopic,accepted:false,createdAt:Date.now()}},auth);
    tracked=true;
  }catch{auth=null;}
  try{
    const access=await accessToken('https://www.googleapis.com/auth/firebase.messaging');
    const message=payload({...fields,receiptToken:tracked?signature(campaignId):null});
    const response=await fetch('https://fcm.googleapis.com/v1/projects/'+PROJECT_ID+'/messages:send',{
      method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},
      body:JSON.stringify(message),signal:AbortSignal.timeout(10000)
    });
    const result=await response.json();
    if(!response.ok)return fail(res,response.status,result.error?.status||'FCM_API_ERROR');
    if(tracked){try{
      await rt(ROOT+'/campaigns/'+campaignId,{method:'PATCH',data:{accepted:true,messageId:result.name||''}},auth);
      await prune(auth);
    }catch{tracked=false;}}
    return res.status(200).json({success:true,messageId:result.name,campaignId,targetTopic,targetLink:safeAction,
      isLoud:fields.isLoudAlert,metricsEnabled:tracked,timestamp:new Date().toISOString()});
  }catch{return fail(res,503,'FCM result unconfirmed; check before resending to avoid duplicates');}
}
module.exports=handler;
module.exports._test={validId,safeLink,internalLink,rulesPrivate,payload};
