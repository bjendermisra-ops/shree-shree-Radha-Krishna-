(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory;else root.TemplePay=factory(root);})(typeof window!=='undefined'?window:globalThis,function(w){
'use strict';
const linkApp=/TempleSeva\/21\b/i.test(w.navigator?.userAgent||'');
const purposes=['General Seva','Granth Daan','Gau Seva','Mandir Seva','Temple Development'], key=linkApp?'temple-seva-link-v21-attempt':'temple-seva-live-attempt', seen=linkApp?'temple-seva-link-v21-acknowledged':'temple-seva-live-acknowledged';
const terminal=s=>['confirmed','refunded','partially refunded'].includes(s);
function paise(raw){const value=String(raw).trim();if(!/^\d{1,6}(\.\d{1,2})?$/.test(value))throw Error('amount');const p=Math.round(Number(value)*100);if(p<100||p>10000000)throw Error('amount');return p;}
function format(p){return new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);}
function token(){return Array.from(w.crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');}
async function post(body){const r=await w.fetch(linkApp?'/api/donation-links':'/api/donations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)});const result=await r.json();if(!r.ok)throw Error(result.state==='checkout_unavailable'?'unavailable':'request');return result;}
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
function nativeReturn(){if(!nativeApp)return;stopNative();const generation=nativeGeneration;const t=w.localStorage.getItem(key);if(!t){if(!linkApp)void check(true);return;}
 const tick=async()=>{if(generation!==nativeGeneration||w.localStorage.getItem(key)!==t)return;if(active||checking||nativeRunning){nativeTimer=w.setTimeout(tick,1000);return;}nativeRunning=true;try{const r=await post({action:'status',token:t});if(generation!==nativeGeneration||w.localStorage.getItem(key)!==t)return;last=r;if(terminal(r.state)){if(nativeSession?.token===t)nativeSession.finish(r);else show(r);stopNative();return;}if(!checkoutActive)show(r);else if(nativeCount===7&&nativeSession?.token===t)nativeSession.finish(r);}catch{if(nativeCount===7){if(nativeSession?.token===t)nativeSession.recover();else if(!checkoutActive)display('error',last);}}finally{nativeRunning=false;}if(generation===nativeGeneration&&++nativeCount<8)nativeTimer=w.setTimeout(tick,Math.min(15000,3000*nativeCount));};void tick();
}
function load(){if(w.Razorpay)return Promise.resolve();if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{const s=w.document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.async=true;const fail=()=>{w.clearTimeout(timer);s.remove();scriptPromise=undefined;reject(Error('checkout'));};const timer=w.setTimeout(fail,15000);s.onload=()=>{w.clearTimeout(timer);if(w.Razorpay)resolve();else fail();};s.onerror=fail;w.document.head.append(s);});return scriptPromise;}
const strings={
en:{unavailable:'Online donations are temporarily unavailable. Please try again later.',loading:'Connecting to Razorpay…',pending:'Payment not yet confirmed. Check status before paying again.',cancelled:'Checkout closed. You can choose another donation.',unpaid:'No payment received for this order.',history:'Recent donations',failed:'Payment not confirmed. Check status before retrying.',confirmed:'Payment verified successfully',refunded:'Payment refunded',partial:'Payment partially refunded',error:'Could not verify payment. Do not pay again until status is checked.',conflict:'A different donation attempt already exists. Check or resume that attempt before paying again.',check:'Check payment status',receipt:'View verified acknowledgement',new:'Start another donation',retry:'Resume existing payment',ready:'No existing payment found.',invalid:'Enter ₹1 to ₹1,00,000 with up to two decimals.',close:'Close',policy:'By tapping a payment button, I confirm an eligible domestic INR donation and accept the donation policy and terms. Seva is a preference, not a guaranteed allocation.',pay:'Pay',other:'Other methods',large:'Contact temple'},
hi:{unavailable:'ऑनलाइन दान फिलहाल उपलब्ध नहीं है। कृपया कुछ देर बाद प्रयास करें।',loading:'Razorpay से जुड़ रहा है…',pending:'भुगतान की पुष्टि बाकी है। दोबारा भुगतान से पहले स्थिति जाँचें।',cancelled:'चेकआउट बंद हुआ। अब आप दूसरा दान चुन सकते हैं।',unpaid:'इस ऑर्डर का भुगतान अभी प्राप्त नहीं हुआ।',history:'पिछले दान देखें',failed:'भुगतान की पुष्टि नहीं हुई। दोबारा भुगतान से पहले जाँचें।',confirmed:'भुगतान सफल और सत्यापित',refunded:'भुगतान वापस किया गया',partial:'आंशिक रिफंड',error:'स्थिति सत्यापित नहीं हुई। जाँच के बिना दोबारा भुगतान न करें।',conflict:'पहले का अलग दान लंबित है। पहले उसकी स्थिति जाँचें या उसे पुनः खोलें।',check:'भुगतान स्थिति जाँचें',receipt:'सत्यापित पावती देखें',new:'नया दान शुरू करें',retry:'पहला भुगतान खोलें',ready:'कोई पिछला भुगतान नहीं मिला।',invalid:'₹1 से ₹1,00,000 तक सही राशि भरें।',close:'बंद करें',policy:'भुगतान बटन दबाकर आप पात्र घरेलू INR दान और दान नीति व शर्तें स्वीकार करते हैं। सेवा केवल प्राथमिकता है।',pay:'दान दें',other:'अन्य विकल्प',large:'मंदिर से संपर्क'},
mr:{unavailable:'ऑनलाइन देणगी सध्या उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',loading:'Razorpay शी जोडत आहे…',pending:'पेमेंटची पुष्टी बाकी आहे. पुन्हा पेमेंटपूर्वी स्थिती तपासा.',cancelled:'पेमेंट विंडो बंद झाली. आता दुसरी देणगी निवडू शकता.',unpaid:'या ऑर्डरचे पेमेंट अजून मिळालेले नाही.',history:'आधीच्या देणग्या पाहा',failed:'पेमेंटची पुष्टी नाही. पुन्हा पेमेंटपूर्वी तपासा.',confirmed:'पेमेंट यशस्वी व सत्यापित',refunded:'पेमेंट परत केले',partial:'अंशतः परतावा',error:'स्थिती तपासता आली नाही. तपासल्याशिवाय पुन्हा पेमेंट करू नका.',conflict:'आधीची वेगळी देणगी प्रलंबित आहे. तिची स्थिती तपासा किंवा पुन्हा उघडा.',check:'पेमेंट स्थिती तपासा',receipt:'सत्यापित पावती पहा',new:'नवीन देणगी सुरू करा',retry:'आधीचे पेमेंट उघडा',ready:'आधीचे पेमेंट सापडले नाही.',invalid:'₹1 ते ₹1,00,000 पर्यंत योग्य रक्कम भरा.',close:'बंद करा',policy:'पेमेंट बटण दाबून आपण पात्र देशांतर्गत INR देणगी व देणगी धोरण आणि अटी स्वीकारता. सेवा ही केवळ प्राधान्य आहे.',pay:'देणगी द्या',other:'इतर पर्याय',large:'मंदिराशी संपर्क'}
};
function archive(t,r){
 const name=key+'-history';
 const entries=JSON.parse(w.localStorage.getItem(name)||'[]');
 w.localStorage.setItem(name,JSON.stringify([{token:t,amount:r?.amount,purpose:r?.purpose},...entries.filter(x=>x.token!==t)].slice(0,12)));
 if(w.localStorage.getItem(key)===t)w.localStorage.removeItem(key);
}
const lang=()=>strings[w.document.documentElement.lang]||strings.en;
function panel(){let p=w.document.getElementById('temple-payment-result');if(!p){p=w.document.createElement('section');p.id='temple-payment-result';p.setAttribute('role','status');p.setAttribute('aria-live','polite');p.style.cssText='position:fixed;z-index:10000;bottom:max(12px,env(safe-area-inset-bottom));left:12px;right:12px;max-width:520px;margin:auto;padding:18px;border-radius:20px;background:#fffaf0;color:#32241d;border:1px solid #c9aa77;box-shadow:0 12px 48px #0005;font:15px/1.5 system-ui;text-align:left;max-height:72vh;overflow:auto';w.document.body.append(p);}return p;}
function button(parent,label,fn){const b=w.document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='display:block;width:100%;min-height:44px;padding:9px;margin-top:8px;border-radius:10px;border:1px solid #8a4a27;background:#793217;color:white;font:600 14px system-ui';b.addEventListener('click',fn);parent.append(b);}
function display(code,result){const p=panel(),d=lang();p.hidden=false;p.replaceChildren();const h=w.document.createElement('strong');h.textContent=d[code]||d.pending;h.style.fontSize='17px';p.append(h);if(result?.amount){const amount=w.document.createElement('p');amount.textContent=format(result.amount)+' · '+(result.purpose||'');p.append(amount);}if(result?.reference){const ref=w.document.createElement('p');ref.textContent=result.reference;p.append(ref);}if(code==='loading')return;
 const current=w.localStorage.getItem(key);
 if(code==='cancelled')button(p,d.new,()=>{p.hidden=true;});
 if(code!=='cancelled' && current && (result || code==='error') && (!linkApp||terminal(result?.state)||['expired','cancelled'].includes(result?.state))){
  button(p,d.new,()=>{
   if(active||checking||checkoutActive)return;
   archive(current,result);stopPoll();last=undefined;p.hidden=true;
  });
 }
 if(current)button(p,d.check,()=>void check(true));
 if(linkApp&&current&&result?.canRetry&&validHosted(result.shortUrl)){button(p,d.retry,()=>{if(!active&&!checking)w.location.assign(result.shortUrl);});button(p,({hi:'पहला भुगतान रद्द करें',mr:'आधीचे पेमेंट रद्द करा'}[w.document.documentElement.lang]||'Cancel unpaid payment link'),async()=>{if(active||checking)return;stopNative();stopPoll();checking=true;try{show(await post({action:'cancel',token:current}));}catch{display('error',last);}finally{checking=false;}});}
 const entries=JSON.parse(w.localStorage.getItem(key+'-history')||'[]');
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
 if(result?.acknowledgement){const receipt=w.document.createElement('p');receipt.textContent=result.acknowledgement;p.append(receipt);}
 if(code!=='cancelled')button(p,d.close,()=>{stopPoll();p.hidden=true;});
}
function show(r){last=r;if(linkApp&&['expired','cancelled'].includes(r.state)){const t=w.localStorage.getItem(key);if(t)archive(t,r);display('cancelled',r);stopPoll();stopNative();return;}if(terminal(r.state)){w.localStorage.setItem(seen,w.localStorage.getItem(key)||'');display(r.state==='confirmed'?'confirmed':r.state==='refunded'?'refunded':'partial',r);stopPoll();}else if(r.state==='ready'){display('ready');stopPoll();}else display(r.state==='failed'?'failed':r.canRetry?'unpaid':'pending',r);}
function stopPoll(){w.clearTimeout(pollTimer);pollTimer=undefined;}
function schedule(){stopPoll();if(polls>=6||terminal(last?.state))return;pollTimer=w.setTimeout(async()=>{polls++;await check(false);if(!terminal(last?.state)&&last?.state!=='ready')schedule();},Math.min(30000,4000*2**polls));}
async function check(manual=false){if(active||checking||checkoutActive)return;checking=true;try{const t=w.localStorage.getItem(key);if(!t){if(manual)display('ready');return;}const r=await post({action:'status',token:t});if(manual||terminal(r.state)||r.state!==last?.state)show(r);else last=r;}catch{if(manual)display('error',last);}finally{checking=false;}}
function validHosted(url){try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['rzp.io','razorpay.com','pages.razorpay.com','pay.razorpay.com'].includes(u.hostname)&&!u.search&&!u.hash&&/^\/[A-Za-z0-9/_-]+$/.test(u.pathname);}catch{return false;}}
async function startLink(raw,purpose,method){if(active||checking)return;let amount;try{amount=paise(raw);if(!purposes.includes(purpose))throw Error('purpose');}catch{display('invalid');return;}active=true;stopNative();stopPoll();try{let t=w.localStorage.getItem(key);if(t){const old=await post({action:'status',token:t});last=old;if(terminal(old.state)&&w.localStorage.getItem(seen)!==t){show(old);return;}if(terminal(old.state)||['expired','cancelled'].includes(old.state)){archive(t,old);t=null;}else if(old.state!=='ready'){if(old.amount===amount&&old.purpose===purpose&&old.method===(method==='upi'?'upi':'all')&&old.canRetry&&validHosted(old.shortUrl)){w.location.assign(old.shortUrl);return;}show(old);return;}}if(!t){t=token();w.localStorage.setItem(key,t);}const r=await post({action:'create',token:t,amount,purpose,currency:'INR',domestic:true,consent:true,method:method==='upi'?'upi':'all'});last=r;if(r.amount===amount&&r.purpose===purpose&&r.canRetry&&validHosted(r.shortUrl)){w.location.assign(r.shortUrl);return;}show(r);}catch(e){display(e.message==='unavailable'?'unavailable':'error',last);}finally{active=false;}}
async function start(raw,purpose,method='upi'){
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
return {start,check,load,paise,purposes,format,nativeReturn,nativeResult};
});
