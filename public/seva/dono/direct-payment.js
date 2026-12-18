(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory;else root.TemplePay=factory(root);})(typeof window!=='undefined'?window:globalThis,function(w){
'use strict';
const premiumApp=/TempleSeva\/22\b/i.test(w.navigator?.userAgent||'');
const rkApp=premiumApp&&/RadhaKrishnaPay\/1\b/i.test(w.navigator?.userAgent||'');
let noticeSnapshot=null;
const linkApp=/TempleSeva\/(?:21|22)\b/i.test(w.navigator?.userAgent||'');
const demoMarker='temple-seva-demo-active-v1';
let demoApp=false;
if(linkApp){try{demoApp=w.localStorage.getItem(demoMarker)==='1';}catch{}}
const demoEndpoint='/api/demo-donation-links';
async function demoRequest(body){const r=await w.fetch(demoEndpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(18000)});let j;try{j=await r.json();}catch{throw Error('request');}if(!r.ok)throw Error(r.status===401?'demo-auth':(['demo_config_unavailable','test_provider_auth','test_provider_unavailable','rate_limited'].includes(j?.state)?j.state:'request'));return j;}

const purposes=['General Seva','Granth Daan','Gau Seva','Mandir Seva','Temple Development'], key=demoApp?'temple-seva-demo-v1-attempt':linkApp?'temple-seva-link-v21-attempt':'temple-seva-live-attempt', seen=demoApp?'temple-seva-demo-v1-acknowledged':linkApp?'temple-seva-link-v21-acknowledged':'temple-seva-live-acknowledged';
const terminal=s=>['confirmed','refunded','partially refunded'].includes(s);
function paise(raw){const value=String(raw).trim();if(!/^\d{1,6}(\.\d{1,2})?$/.test(value))throw Error('amount');const p=Math.round(Number(value)*100);if(p<100||p>10000000)throw Error('amount');return p;}
function format(p){return new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);}
function token(){return Array.from(w.crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');}
async function post(body){if(modeChanged())throw Error('mode-changed');if(demoApp){const result=await demoRequest(body);if(result.mode!=='test')throw Error('request');return result;}const r=await w.fetch(linkApp?'/api/donation-links':'/api/donations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)});const result=await r.json();if(!r.ok){const err=Error(result.state==='checkout_unavailable'?'unavailable':'request');err.noAttempt=result.state==='checkout_unavailable'&&result.attemptCreated===false;throw err;}return result;}
let scriptPromise,active=false,checking=false,pollTimer,polls=0,last,checkoutActive=false;
const nativeApp=/TempleSeva\/\d+/i.test(w.navigator?.userAgent||'');
let nativeSession,nativeTimer,nativeRunning=false,nativeCount=0,nativeGeneration=0;
const sdkApp=/TempleNative\/18\b/i.test(w.navigator?.userAgent||'');
const hybridApp=/TempleSeva\/20\b/i.test(w.navigator?.userAgent||'');
let sdkCallback;
// Browser session marker enables recovery UX only.
let appTab=false;
try {
 const marked=new URL(w.location.href).searchParams.get('app_checkout')==='1';
 if(marked)w.sessionStorage.setItem('temple-app-tab','1');
 appTab=marked||w.sessionStorage.getItem('temple-app-tab')==='1';
}catch{}
async function recoverTab(){
 if(!appTab||active||checking||checkoutActive)return;
 try{const t=w.localStorage.getItem(key);if(!t||w.localStorage.getItem(seen)===t)return;
 polls=0;await check(true);if(!terminal(last?.state)&&last?.state!=='ready')schedule();
 }catch{}
}
function nativeResult(result){const callback=sdkCallback;sdkCallback=undefined;if(callback)callback(result);else nativeReturn();}
function stopNative(){nativeGeneration++;w.clearTimeout(nativeTimer);nativeTimer=undefined;nativeCount=0;}
function nativeReturn(){if(!nativeApp)return;if(modeChanged()){w.location.reload();return;}if(premiumApp&&(nativeRunning||nativeTimer!==undefined))return;stopNative();const generation=nativeGeneration;const t=w.localStorage.getItem(key);if(!t){if(!linkApp)void check(true);return;}
 const tick=async()=>{nativeTimer=undefined;if(generation!==nativeGeneration||w.localStorage.getItem(key)!==t)return;if(active||checking||nativeRunning){nativeTimer=w.setTimeout(tick,1000);return;}nativeRunning=true;if(premiumApp&&nativeCount===0){let hint;try{hint=JSON.parse(w.localStorage.getItem(key+'-return')||'null');}catch{}if(hint?.token===t){w.localStorage.removeItem(key+'-return');w.localStorage.setItem(key+'-return-context',JSON.stringify(hint));display('loading',{amount:hint.amount,purpose:hint.purpose});}else if(!last||!terminal(last.state))display('loading',last);}try{const r=await post({action:'status',token:t});if(generation!==nativeGeneration||w.localStorage.getItem(key)!==t)return;last=r;if(terminal(r.state)){if(nativeSession?.token===t)nativeSession.finish(r);else show(r);stopNative();return;}if(!checkoutActive){if(!premiumApp||nativeCount===0||r.state!==premiumState||r.canRetry!==premiumRetry)show(r);}else if(nativeCount===7&&nativeSession?.token===t)nativeSession.finish(r);}catch{if(generation!==nativeGeneration||w.localStorage.getItem(key)!==t)return;if(premiumApp&&nativeCount===0&&!checkoutActive){let saved;try{saved=JSON.parse(w.localStorage.getItem(key+'-return-context')||'null');}catch{}display('error',last||(saved?.token===t?saved:undefined));}else if(nativeCount===7){if(nativeSession?.token===t)nativeSession.recover();else if(!checkoutActive)display('error',last);}}finally{nativeRunning=false;}if(generation===nativeGeneration&&++nativeCount<8)nativeTimer=w.setTimeout(tick,Math.min(30000,5000*nativeCount)+Math.floor(Math.random()*1500));};void tick();
}
function load(){if(w.Razorpay)return Promise.resolve();if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{const s=w.document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.async=true;const fail=()=>{w.clearTimeout(timer);s.remove();scriptPromise=undefined;reject(Error('checkout'));};const timer=w.setTimeout(fail,15000);s.onload=()=>{w.clearTimeout(timer);if(w.Razorpay)resolve();else fail();};s.onerror=fail;w.document.head.append(s);});return scriptPromise;}
const strings={
en:{unavailable:'Online donations are temporarily unavailable. Please try again later.',loading:'Connecting to Razorpay…',pending:'Payment not yet confirmed. Check status before paying again.',cancelled:'Checkout closed. You can choose another donation.',unpaid:'No payment received for this order.',history:'Recent donations',failed:'Payment not confirmed. Check status before retrying.',confirmed:'Payment verified successfully',refunded:'Payment refunded',partial:'Payment partially refunded',error:'Could not verify payment. Do not pay again until status is checked.',conflict:'A different donation attempt already exists. Check or resume that attempt before paying again.',check:'Check payment status',receipt:'View verified acknowledgement',new:'Start another donation',retry:'Resume existing payment',ready:'No existing payment found.',invalid:'Enter ₹1 to ₹1,00,000 with up to two decimals.',close:'Close',policy:'By tapping a payment button, I confirm an eligible domestic INR donation and accept the donation policy and terms. Seva is a preference, not a guaranteed allocation.',pay:'Pay',other:'Other methods',large:'Contact temple'},
hi:{unavailable:'ऑनलाइन दान फिलहाल उपलब्ध नहीं है। कृपया कुछ देर बाद प्रयास करें।',loading:'Razorpay से जुड़ रहा है…',pending:'भुगतान की पुष्टि बाकी है। दोबारा भुगतान से पहले स्थिति जाँचें।',cancelled:'चेकआउट बंद हुआ। अब आप दूसरा दान चुन सकते हैं।',unpaid:'इस ऑर्डर का भुगतान अभी प्राप्त नहीं हुआ।',history:'पिछले दान देखें',failed:'भुगतान की पुष्टि नहीं हुई। दोबारा भुगतान से पहले जाँचें।',confirmed:'भुगतान सफल और सत्यापित',refunded:'भुगतान वापस किया गया',partial:'आंशिक रिफंड',error:'स्थिति सत्यापित नहीं हुई। जाँच के बिना दोबारा भुगतान न करें।',conflict:'पहले का अलग दान लंबित है। पहले उसकी स्थिति जाँचें या उसे पुनः खोलें।',check:'भुगतान स्थिति जाँचें',receipt:'सत्यापित पावती देखें',new:'नया दान शुरू करें',retry:'पहला भुगतान खोलें',ready:'कोई पिछला भुगतान नहीं मिला।',invalid:'₹1 से ₹1,00,000 तक सही राशि भरें।',close:'बंद करें',policy:'भुगतान बटन दबाकर आप पात्र घरेलू INR दान और दान नीति व शर्तें स्वीकार करते हैं। सेवा केवल प्राथमिकता है।',pay:'दान दें',other:'अन्य विकल्प',large:'मंदिर से संपर्क'},
mr:{unavailable:'ऑनलाइन देणगी सध्या उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',loading:'Razorpay शी जोडत आहे…',pending:'पेमेंटची पुष्टी बाकी आहे. पुन्हा पेमेंटपूर्वी स्थिती तपासा.',cancelled:'पेमेंट विंडो बंद झाली. आता दुसरी देणगी निवडू शकता.',unpaid:'या ऑर्डरचे पेमेंट अजून मिळालेले नाही.',history:'आधीच्या देणग्या पाहा',failed:'पेमेंटची पुष्टी नाही. पुन्हा पेमेंटपूर्वी तपासा.',confirmed:'पेमेंट यशस्वी व सत्यापित',refunded:'पेमेंट परत केले',partial:'अंशतः परतावा',error:'स्थिती तपासता आली नाही. तपासल्याशिवाय पुन्हा पेमेंट करू नका.',conflict:'आधीची वेगळी देणगी प्रलंबित आहे. तिची स्थिती तपासा किंवा पुन्हा उघडा.',check:'पेमेंट स्थिती तपासा',receipt:'सत्यापित पावती पहा',new:'नवीन देणगी सुरू करा',retry:'आधीचे पेमेंट उघडा',ready:'आधीचे पेमेंट सापडले नाही.',invalid:'₹1 ते ₹1,00,000 पर्यंत योग्य रक्कम भरा.',close:'बंद करा',policy:'पेमेंट बटण दाबून आपण पात्र देशांतर्गत INR देणगी व देणगी धोरण आणि अटी स्वीकारता. सेवा ही केवळ प्राधान्य आहे.',pay:'देणगी द्या',other:'इतर पर्याय',large:'मंदिराशी संपर्क'}
};
function historyRows(){
 try{
  const rows=JSON.parse(w.localStorage.getItem(key+'-history')||'[]');
  return rows.filter(e=>/^[a-f0-9]{64}$/.test(e?.token||'')&&Number.isSafeInteger(e.amount)&&e.amount>0&&purposes.includes(e.purpose));
 }catch{return [];}
}
function rememberPayment(t,r){
 if(!linkApp||modeChanged()||!terminal(r?.state)||demoApp!==(r.mode==='test')||!Number.isSafeInteger(r.amount)||!purposes.includes(r.purpose)||!/^[a-f0-9]{64}$/.test(t||''))return;
 try{
  const rows=historyRows(),item={token:t,amount:r.amount,purpose:r.purpose,state:r.state,paidAt:Number(r.paidAt)||0,refundedAmount:r.refundedAmount||0};
  const updated=[item,...rows.filter(e=>e.token!==t)].sort((a,b)=>(b.paidAt||0)-(a.paidAt||0)).slice(0,100);
  w.localStorage.setItem(key+'-history',JSON.stringify(updated));
  const badge=w.document.getElementById('seva-history');
  if(badge&&!demoApp)badge.textContent=historyLabel();
 }catch{}
}
function historyLabel(){
 const latest=historyRows().find(e=>e.state==='confirmed');
 return (demoApp?'TEST · ':'')+pw().history+(latest?' · '+format(latest.amount):'');
}
function archive(t,r){
 if(!t)return;
 if(linkApp&&(!Number.isSafeInteger(r?.amount)||!r.purpose||r.state==='ready')){if(r?.state==='ready'&&w.localStorage.getItem(key)===t)w.localStorage.removeItem(key);return;}
 if(linkApp){rememberPayment(t,r);}else{
 const name=key+'-history';
 const entries=JSON.parse(w.localStorage.getItem(name)||'[]');
 w.localStorage.setItem(name,JSON.stringify([{token:t,amount:r?.amount,purpose:r?.purpose},...entries.filter(x=>x.token!==t)].slice(0,12)));}
 if(w.localStorage.getItem(key)===t){w.localStorage.removeItem(key);w.localStorage.removeItem(key+'-return');w.localStorage.removeItem(key+'-return-context');}
}
const lang=()=>strings[w.document.documentElement.lang]||strings.en;
function panel(){let p=w.document.getElementById('temple-payment-result');if(!p){p=w.document.createElement('section');p.id='temple-payment-result';p.setAttribute('role','status');p.setAttribute('aria-live','polite');p.style.cssText='position:fixed;z-index:10000;bottom:max(12px,env(safe-area-inset-bottom));left:12px;right:12px;max-width:520px;margin:auto;padding:18px;border-radius:20px;background:#fffaf0;color:#32241d;border:1px solid #c9aa77;box-shadow:0 12px 48px #0005;font:15px/1.5 system-ui;text-align:left;max-height:72vh;overflow:auto';w.document.body.append(p);}return p;}
function button(parent,label,fn){const b=w.document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='display:block;width:100%;min-height:44px;padding:9px;margin-top:8px;border-radius:10px;border:1px solid #8a4a27;background:#793217;color:white;font:600 14px system-ui';b.addEventListener('click',fn);parent.append(b);}
function display(code,result){if(premiumApp)return premiumResult(code,result);const p=panel(),d=lang();p.hidden=false;p.replaceChildren();const h=w.document.createElement('strong');h.textContent=(demoApp?'TEST ONLY · ':'')+(d[code]||d.pending);h.style.fontSize='17px';p.append(h);if(result?.amount){const amount=w.document.createElement('p');amount.textContent=format(result.amount)+' · '+(result.purpose||'');p.append(amount);}if(result?.reference){const ref=w.document.createElement('p');ref.textContent=result.reference;p.append(ref);}if(demoApp){const note=w.document.createElement('p');note.textContent='Simulated payment only. No real donation or tax receipt.';note.style.cssText='font-size:12px;color:#704400';p.append(note);}if(code==='loading')return;
 const current=w.localStorage.getItem(key);
 if(code==='cancelled')button(p,d.new,()=>{p.hidden=true;});
 if(code!=='cancelled' && current && (result || code==='error') && (!linkApp||terminal(result?.state)||['expired','cancelled'].includes(result?.state))){
  button(p,d.new,()=>{
   if(active||checking||checkoutActive)return;
   archive(current,result);stopPoll();last=undefined;p.hidden=true;
  });
 }
 if(current)button(p,d.check,()=>void check(true));
 if(linkApp&&current&&result?.canRetry&&validHosted(result.shortUrl)){button(p,d.retry,()=>{if(!active&&!checking)openHosted(result);});button(p,({hi:'पहला भुगतान रद्द करें',mr:'आधीचे पेमेंट रद्द करा'}[w.document.documentElement.lang]||'Cancel unpaid payment link'),async()=>{if(active||checking)return;stopNative();stopPoll();checking=true;try{show(await post({action:'cancel',token:current}));}catch{display('error',last);}finally{checking=false;}});}
 const entries=[]; // History is temporarily hidden from donor-facing screens.
 if(entries.length){
  const details=w.document.createElement('details'),summary=w.document.createElement('summary');
  summary.textContent=d.history;details.append(summary);
  for(const entry of entries){
   button(details,[entry.amount?format(entry.amount):'',entry.purpose,d.check].filter(Boolean).join(' · '),async()=>{
    output.textContent=d.loading;
    try{
     const r=await post({action:'status',token:entry.token});
     const label={confirmed:d.confirmed,failed:d.failed,refunded:d.refunded,'partially refunded':d.partial,ready:d.ready}[r.state]||(r.canRetry?d.unpaid:d.pending);
     output.textContent=[label,r.amount?format(r.amount):'',r.reference,r.acknowledgement].filter(Boolean).join(' · ');
    }catch{output.textContent=d.error;}
   });
   const output=w.document.createElement('p');output.setAttribute('role','status');details.append(output);
  }
  p.append(details);
 }
 if(code==='confirmed'&&current&&linkApp&&/^\d{4}$/.test(result?.receiptTargetLast4||''))button(p,(demoApp?'TEST · ':'')+receiptShareLabel(result.receiptTargetLast4),()=>void sendReceiptWhatsApp(current));
 if(result?.acknowledgement){const receipt=w.document.createElement('p');receipt.textContent=result.acknowledgement;p.append(receipt);}
 if(code!=='cancelled')button(p,d.close,()=>{stopPoll();p.hidden=true;});
}
function show(r){if(linkApp)rememberPayment(w.localStorage.getItem(key),r);if(rkApp){const t=w.localStorage.getItem(key);if(/^[a-f0-9]{64}$/.test(t||'')&&['confirmed','failed','cancelled','expired','pending','verifying','refunded','partially refunded'].includes(r.state))noticeSnapshot={token:t,mode:demoApp?'test':'live',state:r.state};}last=r;if(linkApp&&['expired','cancelled'].includes(r.state)){const t=w.localStorage.getItem(key);if(t)archive(t,r);display('cancelled',r);stopPoll();stopNative();return;}if(terminal(r.state)){w.localStorage.setItem(seen,w.localStorage.getItem(key)||'');display(r.state==='confirmed'?'confirmed':r.state==='refunded'?'refunded':'partial',r);stopPoll();}else if(r.state==='ready'){if(linkApp){const t=w.localStorage.getItem(key);if(t)archive(t,r);stopNative();}display('ready');stopPoll();}else display(r.state==='failed'?'failed':r.canRetry?'unpaid':'pending',r);}
function stopPoll(){w.clearTimeout(pollTimer);pollTimer=undefined;}
function schedule(){stopPoll();if(polls>=6||terminal(last?.state))return;pollTimer=w.setTimeout(async()=>{polls++;await check(false);if(!terminal(last?.state)&&last?.state!=='ready')schedule();},Math.min(30000,4000*2**polls));}
async function check(manual=false){if(active||checking||checkoutActive)return;checking=true;try{const t=w.localStorage.getItem(key);if(!t){if(manual)display('ready');return;}const r=await post({action:'status',token:t});if(manual||terminal(r.state)||r.state!==last?.state)show(r);else last=r;}catch{if(manual)display('error',last);}finally{checking=false;}}
function openHosted(r){const t=w.localStorage.getItem(key);if(!t||!validHosted(r?.shortUrl))return;try{w.localStorage.setItem(key+'-return',JSON.stringify({token:t,amount:r.amount,purpose:r.purpose}));}catch{}w.location.assign(r.shortUrl);}
function validHosted(url){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['rzp.io','razorpay.com','pages.razorpay.com','pay.razorpay.com'].includes(u.hostname)&&!u.search&&!u.hash&&/^\/[A-Za-z0-9/_-]+$/.test(u.pathname);}catch{return false;}}
function receiptShareLabel(last4){
 const labels={hi:'व्हाट्सऐप पर पावती भेजें',mr:'व्हॉट्सअॅपवर पावती पाठवा',en:'Send receipt on WhatsApp'};
 return (labels[w.document.documentElement.lang]||labels.en)+' · •••• '+last4;
}
async function sendReceiptWhatsApp(t){
 if(!linkApp||!(/^[a-f0-9]{64}$/.test(t||''))||modeChanged()||active||checking)return;
 checking=true;
 try{
  const result=await post({action:'whatsapp_receipt',token:t});
  if(result.state!=='confirmed'||modeChanged())throw Error('unverified');
  const url=new URL(result.whatsappUrl);
  if(url.protocol!=='https:'||url.hostname!=='api.whatsapp.com'||url.pathname!=='/send'||url.username||url.password||url.port||url.hash||!/^91[6-9]\d{9}$/.test(url.searchParams.get('phone')||'')||!url.searchParams.get('text'))throw Error('invalid receipt link');
  w.location.assign(url.href);
 }catch{
  const note=({hi:'व्हाट्सऐप पावती नहीं खुल सकी। PDF पावती शेयर करें।',mr:'व्हॉट्सअॅप पावती उघडता आली नाही. PDF पावती शेअर करा.'}[w.document.documentElement.lang]||'Could not open WhatsApp receipt. Share the PDF acknowledgement instead.');
  try{w.alert(note);}catch{}
 }finally{checking=false;}
}
let cancelReceiptPrompt;
function askReceipt(amount,purpose){
 const doc=w.document,locale=doc.documentElement.lang;
 const labels=({hi:{title:'पावती का मोबाइल नंबर',number:'मोबाइल नंबर',note:'यह नंबर Razorpay को भेजा जाएगा। चेकआउट पर भुगतान करने वाले का नंबर फिर भरें। WhatsApp पर पावती खुद शेयर करें।',agree:'मुझे यह नंबर साझा करने की अनुमति है।',pay:'आगे बढ़ें',skip:'अभी छोड़ें',close:'रद्द करें',invalid:'सही 10 अंकों का नंबर भरें।'},mr:{title:'पावतीसाठी मोबाइल नंबर',number:'मोबाइल नंबर',note:'हा नंबर Razorpay ला दिला जाईल. चेकआउटवर पैसे भरणाऱ्याचा नंबर पुन्हा भरा. WhatsApp वर पावती स्वतः शेअर करा.',agree:'मला हा नंबर देण्याची परवानगी आहे.',pay:'पुढे जा',skip:'आत्ता वगळा',close:'रद्द करा',invalid:'योग्य 10 अंकी नंबर भरा.'}}[locale]||{title:'Receipt mobile number',number:'Mobile number',note:'This number goes to Razorpay. Enter the payer’s number again at checkout. You can share the receipt manually on WhatsApp after payment.',agree:'I have permission to share this number.',pay:'Continue',skip:'Skip this step',close:'Cancel',invalid:'Enter a valid 10-digit Indian mobile number.'});
 return new Promise(resolve=>{
 const overlay=doc.createElement('div');overlay.id='temple-receipt-prompt';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',labels.title);overlay.style.cssText='position:fixed;inset:0;z-index:10010;background:#0008;display:flex;align-items:flex-end;justify-content:center;padding:12px;overflow:auto';
 const form=doc.createElement('form');const dark=doc.body.classList?.contains('dark-mode');form.style.cssText='width:100%;max-width:460px;background:'+(dark?'#302620':'#fffaf1')+';color:'+(dark?'#fff3e2':'#36241b')+';border-radius:24px;padding:22px;box-sizing:border-box;font:15px/1.5 system-ui;max-height:90vh;overflow:auto;box-shadow:0 10px 45px #0004';
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const h=el('h2',(demoApp?'TEST · ':'')+({hi:'दान की जानकारी',mr:'देणगीची माहिती'}[locale]||'Donation details'));h.style.cssText='font:750 22px/1.25 system-ui;margin:0 0 10px';form.append(h,el('strong',format(amount)+' · '+purpose),el('p',labels.note));
 const nameLabel=el('label',({hi:'दानकर्ता का नाम',mr:'देणगीदाराचे नाव'}[locale]||'Donor name'));
 const donor=el('input');donor.id='temple-donor-name';nameLabel.htmlFor=donor.id;donor.maxLength=60;donor.autocomplete='off';donor.type='text';
 form.append(nameLabel,donor);
 const label=el('label',labels.number);label.htmlFor='temple-receipt-mobile';form.append(label);
 const field=el('input');field.id='temple-receipt-mobile';field.type='tel';field.inputMode='numeric';field.autocomplete='off';field.maxLength=10;field.placeholder='10-digit mobile number';field.style.cssText='width:100%;box-sizing:border-box;min-height:52px;border:1px solid #ba9c76;border-radius:12px;padding:12px;margin:8px 0;font:17px system-ui;background:#fff;color:#32241d';donor.style.cssText=field.style.cssText;form.append(field);
 const agree=el('label');agree.style.cssText='display:flex;gap:10px;align-items:flex-start;padding:10px 0';const cb=el('input');cb.type='checkbox';cb.style.cssText='width:20px;height:20px;flex:none';agree.append(cb,el('span',labels.agree));form.append(agree);
 const error=el('p','');error.setAttribute('role','status');error.style.cssText='color:'+(dark?'#ffb0ac':'#a62e33')+';margin:0;min-height:20px;font-size:13px';form.append(error);
 function action(label,primary,fn){const b=el('button',label);b.type=primary?'submit':'button';b.style.cssText='display:block;width:100%;min-height:49px;padding:10px;margin-top:8px;border-radius:12px;border:1px solid #a48058;background:'+(primary?'#793217':dark?'#3c302a':'#fffaf1')+';color:'+(primary||dark?'#fff':'#793217')+';font:650 15px system-ui';if(fn)b.addEventListener('click',fn);form.append(b);}
 let settled=false;function finish(value){if(settled)return;settled=true;cancelReceiptPrompt=undefined;donor.value='';field.value='';overlay.remove();resolve(value);}
 cancelReceiptPrompt=()=>{finish(null);return true;};action(labels.pay,true);action(labels.close,false,cancelReceiptPrompt);
 form.addEventListener('submit',e=>{e.preventDefault();const name=(donor.value||'').trim().normalize('NFC');
 if(!/^\p{L}[\p{L}\p{M} .’'-]{0,59}$/u.test(name)){error.textContent=({hi:'सही नाम भरें',mr:'योग्य नाव भरा'}[locale]||'Enter a valid donor name');return;}
 const value=field.value.trim();if(!/^[6-9]\d{9}$/.test(value)||!cb.checked){error.textContent=labels.invalid+' '+labels.agree;return;}finish({donorName:name,receiptContact:'+91'+value,receiptConsent:true});});
 overlay.append(form);doc.body.append(overlay);
 });
}
async function startLink(raw,purpose,method){if(active||checking||nativeRunning)return;let amount;try{amount=paise(raw);if(!purposes.includes(purpose))throw Error('purpose');}catch{display('invalid');return;}active=true;let endFeedback=paymentFeedback();stopNative();stopPoll();try{let t=w.localStorage.getItem(key);if(t){const old=await post({action:'status',token:t});last=old;if(terminal(old.state)&&w.localStorage.getItem(seen)!==t){show(old);return;}if(terminal(old.state)||['expired','cancelled'].includes(old.state)){archive(t,old);t=null;}else if(old.state!=='ready'){if(old.amount===amount&&old.purpose===purpose&&['all','upi'].includes(old.method)&&old.canRetry&&validHosted(old.shortUrl)){openHosted(old);return;}show(old);return;}}endFeedback();endFeedback=()=>{};const receipt=await askReceipt(amount,purpose);if(receipt===null)return;if(modeChanged()){w.location.reload();return;}endFeedback=paymentFeedback();if(!t){t=token();w.localStorage.setItem(key,t);}const r=await post({action:'create',token:t,amount,purpose,currency:'INR',domestic:true,consent:true,method:'all',...(rkApp?{returnApp:'rk'}:{}),...receipt});last=r;if(r.amount===amount&&r.purpose===purpose&&r.canRetry&&validHosted(r.shortUrl)){openHosted(r);return;}show(r);}catch(e){if(e.noAttempt){w.localStorage.removeItem(key);stopNative();stopPoll();last=undefined;display('unavailable',{amount,purpose});}else{display(e.message==='unavailable'?'unavailable':'error',last||{amount,purpose});if(demoApp&&e.message==='demo-auth')demoAuthNotice();}}finally{active=false;endFeedback();}}
function modeChanged(){if(!linkApp)return false;try{return (w.localStorage.getItem(demoMarker)==='1')!==demoApp;}catch{return true;}}
async function start(raw,purpose,method='upi'){
 if(modeChanged()){w.location.reload();return;}
 if(linkApp)return startLink(raw,purpose,method);
 if(active||checking||checkoutActive)return;
 let amount;try{amount=paise(raw);if(!purposes.includes(purpose))throw Error('purpose');}catch{display('invalid');return;}
 active=true;stopNative();nativeSession=undefined;stopPoll();polls=0;display('loading',{amount,purpose});
 try{
  if(!sdkApp&&!hybridApp)await load();
  let t=w.localStorage.getItem(key);
  if(t){const previous=await post({action:'status',token:t});last=previous;if(terminal(previous.state)&&previous.amount===amount&&previous.purpose===purpose&&w.localStorage.getItem(seen)!==t){show(previous);return;}if(terminal(previous.state)||(previous.state!=='ready'&&(previous.amount!==amount||previous.purpose!==purpose))){archive(t,previous);t=null;}else if(previous.state!=='ready'&&!previous.canRetry){show(previous);schedule();return;}}
  if(!t){t=token();w.localStorage.setItem(key,t);}
  const order=await post({action:'create',amount,currency:'INR',purpose,domestic:true,consent:true,token:t});
  last=order;if(terminal(order.state)){show(order);return;}
  if(order.amount!==amount||order.purpose!==purpose||!order.canRetry||!/^order_[A-Za-z0-9]+$/.test(order.orderId||'')||!/^rzp_live_/.test(order.key||'')){show(order);schedule();return;}
  if(hybridApp){display('pending',order);w.location.assign('/seva/dono/handoff.html#'+t+'.'+(method==='upi'?'upi':'all'));return;}
  let settled=false,dismissed=false;checkoutActive=true;const p=panel();p.hidden=true;
  const options={key:order.key,order_id:order.orderId,amount:order.amount,currency:'INR',name:'LOK CHARITABLE TRUST',description:order.purpose,theme:{color:'#793217'},retry:{enabled:false},modal:{ondismiss:()=>{if(settled||dismissed)return;dismissed=true;checkoutActive=false;nativeSession=undefined;stopPoll();if(nativeApp){display('pending',order);nativeReturn();}else if(appTab){display('pending',order);void recoverTab();schedule();}else{archive(t,order);display('cancelled',order);}}},handler:async result=>{if(dismissed||w.localStorage.getItem(key)!==t){try{await post({action:'verify',token:t,orderId:result.razorpay_order_id,paymentId:result.razorpay_payment_id,signature:result.razorpay_signature});}catch{}return;}settled=true;checkoutActive=false;nativeSession=undefined;stopNative();checking=true;display('loading',order);try{show(await post({action:'verify',token:t,orderId:result.razorpay_order_id,paymentId:result.razorpay_payment_id,signature:result.razorpay_signature}));}catch{display('error',order);}finally{checking=false;schedule();}}};
  const userAgent=w.navigator?.userAgent||'';
  if(/TempleSeva\/\d+/i.test(userAgent)||(/Android/i.test(userAgent)&&/;\s*wv\)/i.test(userAgent)))options.webview_intent=true;
  if(method==='upi')options.config={display:{blocks:{upi:{name:'Pay using UPI',instruments:[{method:'upi'}]}},sequence:['block.upi'],preferences:{show_default_blocks:true}}};
  const checkout=sdkApp?{on(){},close(){sdkCallback=undefined;},open(){sdkCallback=result=>{if(result&&result.razorpay_order_id===order.orderId&&result.razorpay_payment_id&&result.razorpay_signature)void options.handler(result);else options.modal.ondismiss();};const query=['order='+encodeURIComponent(order.orderId),'key='+encodeURIComponent(order.key),'amount='+encodeURIComponent(order.amount),'purpose='+encodeURIComponent(order.purpose)].join('&');w.location.assign('/seva/dono/__native_checkout?'+query);}}:new w.Razorpay(options);
  if(nativeApp){const endNative=()=>{if(settled||dismissed||w.localStorage.getItem(key)!==t)return false;settled=true;checkoutActive=false;nativeSession=undefined;try{if(typeof checkout.close==='function')checkout.close();}catch{}return true;};nativeSession={token:t,finish:r=>{if(endNative())show(r);},recover:()=>{if(endNative())display('error',last);}};}
  checkout.on('payment.failed',()=>{if(settled||dismissed)return;settled=true;checkoutActive=false;nativeSession=undefined;display('failed',order);if(nativeApp)nativeReturn();else if(appTab){void recoverTab();schedule();}});checkout.open();
 }catch(error){checkoutActive=false;nativeSession=undefined;if(error.message==='unavailable')display('unavailable',{amount,purpose});else{display('error',last);schedule();}}finally{active=false;}
}
if(appTab){
 const ready=()=>void recoverTab();
 if(w.document.readyState==='loading')w.document.addEventListener('DOMContentLoaded',ready,{once:true});else w.setTimeout(ready,0);
 w.addEventListener('pageshow',e=>{if(e.persisted)ready();});
 w.document.addEventListener('visibilitychange',()=>{if(w.document.visibilityState==='visible')ready();});
}
function paymentFeedback(){
 const doc=w.document;if(!doc?.createElement||!doc.body)return ()=>{};
 if(premiumApp){try{w.navigator.vibrate?.(12);}catch{}}const pressed=doc.activeElement;const isButton=pressed?.tagName==='BUTTON';let old;
 if(isButton){old=pressed.style.opacity;pressed.setAttribute('aria-busy','true');pressed.style.opacity='.66';}
 const progress=doc.createElement('div');progress.setAttribute('role','status');progress.setAttribute('aria-label','Preparing secure payment');progress.style.cssText='position:fixed;top:0;left:0;right:0;height:4px;z-index:10002;background:#ead9bc;overflow:hidden;pointer-events:none';
 const line=doc.createElement('div');line.style.cssText='width:45%;height:100%;background:#d9a331;transform:translateX(0)';progress.append(line);doc.body.append(progress);
 const feedback=doc.createElement('div');feedback.setAttribute('role','status');feedback.style.cssText='position:fixed;z-index:10003;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;gap:11px;width:max-content;max-width:calc(100% - 28px);padding:12px 18px;border-radius:16px;background:#44251c;color:#fff;font:600 14px/1.35 system-ui;box-shadow:0 5px 20px #0004;pointer-events:none';
 const spin=doc.createElement('span');spin.style.cssText='display:block;width:20px;height:20px;flex:0 0 20px;border:2px solid #ffffff55;border-top-color:#fff;border-radius:50%';spin.setAttribute('aria-hidden','true');feedback.append(spin);const msg=doc.createElement('span');msg.textContent=({hi:'सुरक्षित भुगतान खोल रहे हैं…',mr:'सुरक्षित पेमेंट उघडत आहे…'}[doc.documentElement.lang]||'Opening secure payment…');feedback.append(msg);doc.body.append(feedback);let spinAnimation;try{if(!w.matchMedia('(prefers-reduced-motion: reduce)').matches)spinAnimation=spin.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:750,iterations:Infinity});}catch{}
 let animation;try{if(!w.matchMedia('(prefers-reduced-motion: reduce)').matches)animation=line.animate([{transform:'translateX(-100%)'},{transform:'translateX(320%)'}],{duration:900,iterations:Infinity});}catch{}
 return ()=>{try{animation?.cancel();spinAnimation?.cancel();progress.remove();feedback.remove();if(isButton){pressed.removeAttribute('aria-busy');pressed.style.opacity=old;}}catch{}};
}
function demoAuthNotice(){const p=panel();const note=w.document.createElement('p');note.textContent='Demo session expired. Sign in again below. Live payments remain disabled in this demo session.';p.append(note);button(p,'Re-authenticate demo',()=>w.document.getElementById('temple-demo-control')?.scrollIntoView({block:'center'}));}
function installDemoControl(){
 if(!linkApp||!w.document?.body||w.document.getElementById('temple-demo-control'))return;
 const doc=w.document;
 const historyButton=premiumEl('button',demoApp?'TEST · '+pw().history:historyLabel());
 historyButton.type='button';historyButton.id='seva-history';
 historyButton.style.cssText='display:block;width:92%;max-width:460px;min-height:48px;margin:16px auto;padding:12px;background:#793217;color:#fff;border:0;border-radius:14px;font:600 16px system-ui';
 historyButton.addEventListener('click',premiumHistory);
 const form=doc.querySelector('.seva-pay-form');
 if(form)form.after(historyButton);else doc.body.append(historyButton);
 const panel=doc.createElement('section');panel.id='temple-demo-control';panel.style.cssText='margin:24px auto;padding:16px;max-width:480px;color:#49301c;background:#fff7e7;border:1px solid #d3b475;border-radius:14px;font:14px/1.5 system-ui;text-align:left';
 const title=doc.createElement('strong');title.textContent=demoApp?'Developer payment testing · TEST MODE':'Developer payment testing';panel.append(title);
 const detail=doc.createElement('p');detail.textContent=demoApp?'No real money. Test mode stays on until you explicitly exit.':'Authorized testing only. Normal donations remain live.';panel.append(detail);
 const label=doc.createElement('label');label.textContent='Demo access code';label.htmlFor='temple-demo-code';panel.append(label);
 const input=doc.createElement('input');input.id='temple-demo-code';input.type='password';input.autocomplete='off';input.maxLength=128;input.style.cssText='display:block;width:100%;min-height:44px;padding:8px;border:1px solid #a68b63;border-radius:8px;margin-top:6px;background:white;color:#32241d;font:16px system-ui;box-sizing:border-box';panel.append(input);
 const status=doc.createElement('p');status.setAttribute('role','status');status.style.minHeight='20px';
 let busy=false;
 button(panel,demoApp?'Renew demo access':'Enable demo mode',async()=>{if(busy||active||checking)return;busy=true;status.textContent='Verifying test account…';try{const r=await demoRequest({action:'login',access:input.value});if(r.mode!=='test'||r.state!=='authenticated')throw Error('request');w.localStorage.setItem(demoMarker,'1');input.value='';w.location.reload();}catch(e){status.textContent=({ 'demo-auth':'Incorrect access code.',demo_config_unavailable:'Demo server configuration unavailable. No real payment opened.',test_provider_auth:'Razorpay rejected the test API credentials. No real payment opened.',test_provider_unavailable:'Razorpay test API unavailable. Try again later.',rate_limited:'Too many attempts. Try again in a minute.'}[e.message]||'Demo server or network unavailable. No payment opened.');}finally{busy=false;}});
 panel.append(status);
 if(demoApp){
  const banner=doc.createElement('div');banner.style.cssText='position:sticky;top:0;z-index:9998;background:#ffdc77;color:#422800;font:700 12px/1.3 system-ui;padding:9px 12px;text-align:center;display:flex;gap:10px;align-items:center;justify-content:center';
  const t=doc.createElement('span');t.textContent='TEST MODE · NO REAL MONEY';banner.append(t);
  const jump=doc.createElement('button');jump.type='button';jump.textContent='Manage';jump.style.cssText='min-height:32px;padding:4px 10px;border:1px solid #684309;border-radius:8px;background:#fff6dd;color:#422800;font:600 12px system-ui';jump.addEventListener('click',()=>panel.scrollIntoView({behavior:'smooth',block:'center'}));banner.append(jump);doc.body.prepend(banner);
  let armed=false;
  button(panel,'Exit demo mode',async()=>{if(busy||active||checking)return;if(!armed){armed=true;status.textContent='Tap Exit demo mode again to enable REAL payments.';return;}busy=true;try{await demoRequest({action:'logout'});}catch(e){if(e.message!=='demo-auth'){status.textContent='Unable to exit safely. Demo mode stays enabled.';busy=false;return;}}w.localStorage.removeItem(demoMarker);w.location.reload();});
  doc.querySelectorAll('.muted').forEach(el=>{if(el.textContent.includes('This is a real payment.'))el.textContent=el.textContent.replace('This is a real payment.','This is a simulated test payment.');});
  void demoRequest({action:'session'}).catch(()=>{status.textContent='Demo session expired. Sign in again. No live payment fallback.';});
 }
 if(premiumApp&&!demoApp){const disclosure=doc.createElement('details');disclosure.style.cssText='margin:12px auto;max-width:480px;padding:0 14px;color:inherit;font:13px system-ui';const summary=doc.createElement('summary');summary.textContent='Developer tools';summary.style.cssText='padding:14px;min-height:24px';disclosure.append(summary,panel);doc.body.append(disclosure);}else doc.body.append(panel);

}

let premiumState,premiumRetry,celebrated='';
const premiumWords={
 en:{success:'Donation successful',failure:'Payment unsuccessful',waiting:'Verifying payment',closed:'Payment cancelled',refund:'Payment refunded',thanks:'Thank you for your generous contribution. Hare Krishna!',verify:'Verified by the temple server',safe:'Check status before paying again. Do not repeat a debited payment.',details:'Transaction details',recipient:'Recipient',method:'Payment method',ref:'Payment reference',ack:'Acknowledgement',date:'Payment date',save:'Save PDF acknowledgement',share:'Share acknowledgement',back:'Back to Seva',cancel:'Cancel unpaid link',test:'TEST ONLY · NO REAL MONEY',empty:'No donations on this device yet.',history:'Donation history',retry:'Resume payment',missing:'No payment has been confirmed.',check:'Check status',partial:'Partially refunded'},
 hi:{success:'दान सफल हुआ',failure:'भुगतान असफल',waiting:'भुगतान सत्यापन जारी',closed:'भुगतान रद्द',refund:'भुगतान वापस किया गया',thanks:'आपके सहयोग के लिए हार्दिक धन्यवाद। हरे कृष्ण!',verify:'मंदिर के सर्वर द्वारा सत्यापित',safe:'दोबारा भुगतान से पहले स्थिति जाँचें। राशि कट चुकी हो तो फिर भुगतान न करें।',details:'लेनदेन का विवरण',recipient:'प्राप्तकर्ता',method:'भुगतान का तरीका',ref:'भुगतान संदर्भ',ack:'पावती',date:'भुगतान की तारीख',save:'PDF पावती सहेजें',share:'पावती शेयर करें',back:'सेवा पर लौटें',cancel:'अवैतनिक लिंक रद्द करें',test:'केवल परीक्षण · वास्तविक पैसा नहीं',empty:'इस डिवाइस पर कोई दान नहीं है।',history:'दान इतिहास',retry:'भुगतान जारी रखें',missing:'भुगतान की पुष्टि नहीं हुई है।',check:'स्थिति जाँचें',partial:'आंशिक रिफंड'},
 mr:{success:'देणगी यशस्वी',failure:'पेमेंट अयशस्वी',waiting:'पेमेंट पडताळणी सुरू',closed:'पेमेंट रद्द',refund:'पेमेंट परत केले',thanks:'आपल्या योगदानाबद्दल मनःपूर्वक धन्यवाद. हरे कृष्ण!',verify:'मंदिराच्या सर्व्हरद्वारे पडताळले',safe:'पुन्हा पेमेंटपूर्वी स्थिती तपासा. पैसे वजा झाले असल्यास पुन्हा पेमेंट करू नका.',details:'व्यवहाराचा तपशील',recipient:'प्राप्तकर्ता',method:'पेमेंट पद्धत',ref:'पेमेंट संदर्भ',ack:'पावती',date:'पेमेंट तारीख',save:'PDF पावती जतन करा',share:'पावती शेअर करा',back:'सेवेकडे परत',cancel:'न भरलेली लिंक रद्द करा',test:'फक्त चाचणी · खरे पैसे नाहीत',empty:'या डिव्हाइसवर देणगी नाही.',history:'देणगी इतिहास',retry:'पेमेंट सुरू ठेवा',missing:'पेमेंटची पुष्टी झालेली नाही.',check:'स्थिती तपासा',partial:'अंशतः परतावा'}
};
function pw(){return premiumWords[w.document.documentElement.lang]||premiumWords.en;}
function premiumEl(tag,txt,cls){const n=w.document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;}
function premiumAction(parent,label,fn,secondary=false){const b=premiumEl('button',label,secondary?'tp-secondary':'tp-primary');b.type='button';b.addEventListener('click',fn);parent.append(b);return b;}
function premiumShell(){
 const p=panel(),doc=w.document;p.setAttribute('role','dialog');p.setAttribute('aria-modal','true');p.setAttribute('aria-label','Donation result');p.style.cssText='position:fixed;inset:0;z-index:10000;overflow:auto;background:var(--tp-bg);color:var(--tp-ink);font:16px/1.5 system-ui,sans-serif;padding:0;max-width:none;max-height:none;border:0;border-radius:0;box-shadow:none;text-align:left;margin:0';p.className='tp-premium';
 if(!doc.getElementById('tp-premium-style')){const css=premiumEl('style');css.id='tp-premium-style';css.textContent='.tp-premium{--tp-bg:#faf6ee;--tp-card:#fffdf8;--tp-ink:#32221b;--tp-muted:#705c4c;--tp-line:#e4d8c4;--tp-brand:#793217;--tp-good:#236844;--tp-warn:#8b5d12;--tp-bad:#a62e33}.dark-mode .tp-premium{--tp-bg:#211b18;--tp-card:#302620;--tp-ink:#fff3e2;--tp-muted:#d2bea9;--tp-line:#534239;--tp-brand:#9b4d27;--tp-good:#8ad7a4;--tp-warn:#ffcf7d;--tp-bad:#ffaba8}.tp-premium *{box-sizing:border-box}.tp-wrap{max-width:540px;margin:auto;padding:20px 20px 30px}.tp-hero{text-align:center;padding:18px 0 24px}.tp-hero h2{font-size:26px;line-height:1.25;margin:16px 0 8px;color:var(--tp-ink)}.tp-amount{font-size:42px;font-weight:800;letter-spacing:-1.5px;margin:4px 0;font-variant-numeric:tabular-nums}.tp-muted{color:var(--tp-muted);font-size:14px;margin:6px 0;overflow-wrap:anywhere}.tp-card{background:var(--tp-card);border:1px solid var(--tp-line);border-radius:18px;padding:18px;margin:12px 0}.tp-row{display:flex;justify-content:space-between;gap:14px;padding:12px 0;border-bottom:1px solid var(--tp-line);font-size:14px}.tp-row:last-child{border:0}.tp-row span:last-child{text-align:right;font-weight:650;overflow-wrap:anywhere;min-width:0}.tp-primary,.tp-secondary{display:block;width:100%;min-height:50px;border-radius:13px;padding:12px 15px;margin-top:10px;font:650 15px system-ui;cursor:pointer;white-space:normal}.tp-primary{background:var(--tp-brand);border:1px solid var(--tp-brand);color:white}.tp-secondary{background:var(--tp-card);border:1px solid var(--tp-line);color:var(--tp-ink)}.tp-primary:active,.tp-secondary:active{transform:scale(.98)}.tp-primary:disabled,.tp-secondary:disabled{opacity:.6}.tp-header{display:flex;align-items:center;justify-content:space-between;font-size:12px;letter-spacing:1px;color:var(--tp-muted);font-weight:700}.tp-header button{min-height:44px;min-width:44px;color:var(--tp-ink);background:transparent;border:0;font-size:24px}.tp-stamp{width:88px;height:88px;margin:auto;border-radius:50%;display:grid;place-items:center;font-size:47px;font-weight:500;background:var(--tp-card);border:2px solid currentColor;animation:tp-in .35s ease-out}.tp-note{padding:10px;border-radius:10px;background:#ffe7aa;color:#5b3906;font-size:12px;text-align:center;font-weight:700}.tp-card summary{min-height:44px;padding-top:10px;cursor:pointer;font-weight:650}.tp-screen-footer{text-align:center;color:var(--tp-muted);font-size:12px;margin-top:24px}@keyframes tp-in{from{opacity:0;transform:scale(.7)}to{opacity:1;transform:scale(1)}}@media(prefers-reduced-motion:reduce){.tp-stamp{animation:none}}';doc.head.append(css);}
 p.hidden=false;p.replaceChildren();const wrap=premiumEl('div',undefined,'tp-wrap');p.append(wrap);const top=premiumEl('div',undefined,'tp-header');const close=premiumEl('button','‹');close.type='button';close.setAttribute('aria-label',pw().back);close.addEventListener('click',premiumClose);top.append(close,premiumEl('span','SEVA / PAYMENTS'));wrap.append(top);if(demoApp)wrap.append(premiumEl('div',pw().test,'tp-note'));return wrap;
}
function premiumClose(){const p=w.document.getElementById('temple-payment-result');if(!p||p.hidden)return false;const t=w.localStorage.getItem(key);if(t&&terminal(last?.state)&&w.localStorage.getItem(seen)===t){archive(t,last);last=undefined;}p.hidden=true;stopPoll();stopNative();return true;}
function receiptRoute(t,action){if(!/^[a-f0-9]{64}$/.test(t||''))return;w.location.assign('/seva/dono/__receipt#'+(demoApp?'test':'live')+'.'+action+'.'+t);}
function premiumResult(code,r,historyToken){
 const d=pw(),old=lang();premiumState=r?.state;premiumRetry=r?.canRetry;const wrap=premiumShell();
 const ok=code==='confirmed'&&r?.state==='confirmed',bad=code==='failed',refund=code==='refunded'||code==='partial',closed=code==='cancelled',unavailable=code==='unavailable',loading=code==='loading';
 const hero=premiumEl('div',undefined,'tp-hero'),stamp=premiumEl('div',ok?'✓':bad?'×':refund?'↶':closed||unavailable?'–':'◷','tp-stamp');stamp.setAttribute('aria-hidden','true');if(loading){stamp.textContent='';stamp.style.borderColor='var(--tp-line)';stamp.style.borderTopColor='var(--tp-warn)';try{if(!w.matchMedia('(prefers-reduced-motion: reduce)').matches)stamp.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:900,iterations:Infinity});}catch{}}stamp.style.color=ok?'var(--tp-good)':bad?'var(--tp-bad)':'var(--tp-warn)';hero.append(stamp,premiumEl('h2',ok?d.success:bad?d.failure:refund?(code==='partial'?d.partial:d.refund):closed?d.closed:code==='pending'||code==='loading'?d.waiting:old[code]||d.missing));
 if(r?.amount)hero.append(premiumEl('div',format(r.amount),'tp-amount'),premiumEl('p',r.purpose||'','tp-muted'));
 hero.append(premiumEl('p',ok?(demoApp?d.test:d.thanks):loading?({hi:'कृपया प्रतीक्षा करें। भुगतान की स्थिति जाँची जा रही है।',mr:'कृपया थांबा. पेमेंटची स्थिती तपासत आहे.'}[w.document.documentElement.lang]||'Checking your payment securely. Please do not pay again.'):closed||refund?old[code]:bad||code==='pending'||code==='error'?d.safe:old[code]||d.missing,'tp-muted'));wrap.append(hero);if(loading){hero.setAttribute('role','status');hero.setAttribute('aria-live','polite');return;}
 if(ok&&r.reference!==celebrated){celebrated=r.reference;try{w.navigator.vibrate?.(25);}catch{}}
 const card=premiumEl('div',undefined,'tp-card');const row=(k,v,parent=card)=>{if(!v)return;const rr=premiumEl('div',undefined,'tp-row');rr.append(premiumEl('span',k,'tp-muted'),premiumEl('span',v));parent.append(rr);};if(r?.donorName)row(({hi:'नाम',mr:'नाव'}[w.document.documentElement.lang]||'Name'),r.donorName);row(d.recipient,'LOK CHARITABLE TRUST');if(ok||refund)row(d.verify,ok?'✓':'—');const details=premiumEl('details');details.append(premiumEl('summary',d.details));row(d.ref,r?.reference,details);row(d.ack,r?.acknowledgement,details);row(d.method,r?.paymentMethod,details);if(r?.paidAt)row(d.date,new Date(r.paidAt*1000).toLocaleString(),details);if(r?.refundedAmount)row(d.refund,format(r.refundedAmount),details);card.append(details);wrap.append(card);
 const t=historyToken||w.localStorage.getItem(key);
 if(ok&&t){if(linkApp&&/^\d{4}$/.test(r?.receiptTargetLast4||''))premiumAction(wrap,(demoApp?'TEST · ':'')+receiptShareLabel(r.receiptTargetLast4),()=>void sendReceiptWhatsApp(t));premiumAction(wrap,d.save,()=>receiptRoute(t,'save'));premiumAction(wrap,d.share,()=>receiptRoute(t,'share'),true);}
 if(!historyToken&&t&&!ok&&!refund&&!closed){premiumAction(wrap,d.check,()=>{if(active||checking||nativeRunning)return;stopNative();premiumResult('loading',r);void check(true);});if(r?.canRetry&&validHosted(r.shortUrl)){premiumAction(wrap,d.retry,()=>{if(!active&&!checking&&!nativeRunning){stopNative();openHosted(r);}},true);premiumAction(wrap,d.cancel,async()=>{if(active||checking||nativeRunning)return;stopNative();stopPoll();checking=true;try{show(await post({action:'cancel',token:t}));}catch{premiumResult('error',last);}finally{checking=false;}},true);}}
 premiumAction(wrap,d.back,()=>{if(!historyToken&&t&&terminal(r?.state)&&w.localStorage.getItem(key)===t){archive(t,r);last=undefined;}premiumClose();},true);
 if(ok||refund)premiumAction(wrap,(demoApp?'TEST · ':'')+d.history,premiumHistory,true);
 if(demoApp||ok||refund)wrap.append(premiumEl('div',demoApp?d.test:d.verify,'tp-screen-footer'));
}
async function premiumHistory(){
 if(modeChanged()||active||checking||nativeRunning)return;
 if(demoApp){try{const auth=await demoRequest({action:'session'});if(auth.mode!=='test'||auth.state!=='authenticated')throw Error('demo-auth');}catch{display('unavailable');demoAuthNotice();return;}}
 if(modeChanged())return;
 const d=pw(),wrap=premiumShell();
 wrap.append(premiumEl('h2',(demoApp?'TEST · ':'')+d.history));
 const entries=historyRows(),t=w.localStorage.getItem(key);
 if(t&&!entries.some(e=>e.token===t)&&Number.isSafeInteger(last?.amount)&&last?.purpose)entries.unshift({token:t,amount:last.amount,purpose:last.purpose});
 if(!entries.length)wrap.append(premiumEl('p',d.empty,'tp-muted'));
 for(const e of entries){
  const card=premiumEl('div',undefined,'tp-card');
  card.append(premiumEl('strong',format(e.amount)+' · '+e.purpose));
  const state=e.state==='confirmed'?d.success:e.state==='partially refunded'?lang().partial:e.state==='refunded'?d.refund:d.check;
  const date=e.paidAt?new Date(e.paidAt*1000).toLocaleString('en-IN'):'';
  card.append(premiumEl('p',[demoApp?'TEST':'',state,date].filter(Boolean).join(' · '),'tp-muted'));
  const b=premiumAction(card,d.check,async()=>{
   if(checking)return;
   checking=true;b.disabled=true;
   try{
    const r=await post({action:'status',token:e.token});
    if(modeChanged()||!wrap.isConnected||panel().hidden)return;
    rememberPayment(e.token,r);
    const code=r.state==='partially refunded'?'partial':['cancelled','expired'].includes(r.state)?'cancelled':['confirmed','refunded','failed','ready'].includes(r.state)?r.state:'pending';
    premiumResult(code,r,e.token);
   }catch{card.append(premiumEl('p',lang().error,'tp-muted'));}finally{checking=false;b.disabled=false;}
  },true);wrap.append(card);
 }
 premiumAction(wrap,d.back,premiumClose,true);
}
if(linkApp&&w.document?.addEventListener){w.addEventListener('pageshow',()=>{if(modeChanged())w.location.reload();});if(w.document.readyState==='loading')w.document.addEventListener('DOMContentLoaded',installDemoControl,{once:true});else installDemoControl();}
if(linkApp&&w.document?.addEventListener){const recover=()=>{try{if(!modeChanged()&&w.localStorage.getItem(key)&&w.localStorage.getItem(key+'-return'))nativeReturn();}catch{}};if(w.document.readyState==='loading')w.document.addEventListener('DOMContentLoaded',recover,{once:true});else w.setTimeout(recover,0);}
return {start,check,load,paise,purposes,format,nativeReturn,nativeResult,noticeSnapshot:()=>rkApp&&!modeChanged()?noticeSnapshot:null,dismissResult:()=>cancelReceiptPrompt?cancelReceiptPrompt():premiumApp?premiumClose():false};
});
