/// <reference types="vite/client" />
import {useEffect,useRef,useState} from 'react';
import {Heart,Flower2,BookOpen,HandHeart,Landmark,ShieldCheck,CheckCircle2,AlertCircle,Clock,Download,ArrowRight,RefreshCw,LockKeyhole} from 'lucide-react';

type Result={state:string;orderId?:string;reference?:string;acknowledgement?:string;key?:string;amount?:number;purpose?:string;paymentMethod?:string;paidAt?:number;refundedAmount?:number;canRetry?:boolean};
type Checkout={open():void;on(event:string,fn:()=>void):void};
type CheckoutWindow=Window & {Razorpay?:new(options:Record<string,unknown>)=>Checkout};
const storageKey=(mode:string)=>'temple-main-'+mode+'-attempt';
function storage(mode:string){return mode==='live'?localStorage:sessionStorage;}
type PastAttempt={token:string;amount?:number;purpose?:string};
function pastAttempts(mode:string):PastAttempt[]{
 try{return JSON.parse(storage(mode).getItem(storageKey(mode)+'-history')||'[]');}catch{return [];}
}
const liveNames=['General Seva','Granth Daan','Gau Seva','Mandir Seva','Temple Development'];
const choices=[{name:'General Seva',detail:'Support temple activities',Icon:Heart},{name:'Granth Daan',detail:'Sacred literature preference',Icon:BookOpen},{name:'Gau Seva',detail:'Cow care preference',Icon:HandHeart},{name:'Mandir Seva',detail:'Temple worship preference',Icon:Flower2},{name:'Temple Development',detail:'Development preference',Icon:Landmark},{name:'Deity Worship',detail:'Daily worship and offerings',Icon:Flower2},{name:'Prasadam Seva',detail:'Support prasadam service',Icon:HandHeart},{name:'Temple Maintenance',detail:'Care for the temple',Icon:Landmark},{name:'Spiritual Education',detail:'Support devotional learning',Icon:BookOpen}];
const money=(paise:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2}).format(paise/100);
async function post(body:Record<string,unknown>):Promise<Result>{
 const response=await fetch('/api/donations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error('Payment status unavailable');
 return response.json();
}
function attempt(mode:string){
 let token=storage(mode).getItem(storageKey(mode));
 if(!token){token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');storage(mode).setItem(storageKey(mode),token);}
 return token;
}
function showRoute(state:string){
 const url=new URL(window.location.href);
 if(state==='confirmed')url.searchParams.set('result','success');
 else if(['failed','cancelled','pending','network interrupted','verifying'].includes(state))url.searchParams.set('result',state==='failed'?'failed':state==='cancelled'?'cancelled':'pending');
 else if(['refunded','partially refunded'].includes(state))url.searchParams.set('result',state==='refunded'?'refunded':'partially-refunded');
 else url.searchParams.delete('result');
 window.history.replaceState(null,'',url);
}
let checkoutScript:Promise<void>|undefined;
function loadCheckout(){
 if((window as CheckoutWindow).Razorpay)return Promise.resolve();
 if(!checkoutScript)checkoutScript=new Promise<void>((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.async=true;
  const fail=()=>{clearTimeout(timer);script.remove();checkoutScript=undefined;reject(new Error('Checkout unavailable'));};
  const timer=window.setTimeout(fail,15000);script.onload=()=>{clearTimeout(timer);if((window as CheckoutWindow).Razorpay)resolve();else fail();};script.onerror=fail;document.head.append(script);
 });
 return checkoutScript;
}
const css=`
.dn-shell{--dn-ink:#33211c;--dn-muted:#67554b;--dn-line:#e6d7c2;--dn-accent:#98401d;--dn-gold:#e9bf7b;color:var(--dn-ink);background:#fffaf2;border:1px solid var(--dn-line);border-radius:24px;overflow:hidden;margin:24px 0 30px;box-shadow:0 16px 45px #4a2a1710;text-align:left}
.dn-shell *{box-sizing:border-box}.dn-shell h2,.dn-shell h3,.dn-shell p{color:inherit;margin:0}.dn-shell p{line-height:1.6}.dn-shell h2{font-size:clamp(24px,4vw,36px);line-height:1.18}.dn-shell h3{font-size:18px;margin-bottom:9px}.dn-head{background:linear-gradient(135deg,#54291e,#8a4225 70%,#af6e34);color:#fff7e9;padding:30px clamp(18px,4vw,32px)}.dn-head p{color:#f9e7cc;margin-top:10px}.dn-kicker{font-size:11px;letter-spacing:.13em;font-weight:800;display:flex;align-items:center;gap:8px;margin-bottom:12px}.dn-mode{display:inline-flex;padding:6px 10px;border:1px solid #f7d6a3;border-radius:99px;color:#fff7e9;font-size:11px;letter-spacing:.07em;margin-bottom:16px}.dn-body{padding:clamp(16px,4vw,28px);display:grid;gap:22px}.dn-step{display:flex;align-items:center;gap:10px;margin-bottom:12px;font-weight:750}.dn-step b{display:grid;place-items:center;background:#f1dfc4;color:#753718;border-radius:50%;width:30px;height:30px;flex:none}.dn-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.dn-shell button{font:inherit;cursor:pointer;min-height:44px}.dn-shell button:disabled{opacity:.55;cursor:not-allowed}.dn-shell button:focus-visible,.dn-shell input:focus-visible,.dn-shell a:focus-visible{outline:3px solid #b16728;outline-offset:3px}.dn-choice,.dn-amount{border:1px solid var(--dn-line);border-radius:13px;background:#fff;color:var(--dn-ink);padding:12px;text-align:left}.dn-choice{display:flex;gap:10px;align-items:flex-start}.dn-choice svg{flex:none;color:var(--dn-accent)}.dn-choice strong,.dn-choice small{display:block}.dn-choice small{font-size:12px;color:var(--dn-muted);line-height:1.35;margin-top:5px}.dn-choice[aria-pressed=true],.dn-amount[aria-pressed=true]{border:2px solid var(--dn-accent);background:#fff0dc;box-shadow:0 0 0 1px #98401d10}.dn-amounts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.dn-amount{text-align:center;font-weight:750;padding:9px 2px}.dn-input{display:grid;gap:6px;margin-top:14px;font-weight:650}.dn-input input{width:100%;min-height:50px;padding:12px;border:1px solid var(--dn-line);border-radius:12px;background:white;color:#33211c;font:inherit}.dn-summary{background:#f5e8d4;border-radius:15px;padding:17px;display:grid;gap:10px}.dn-summary>div,.dn-detail{display:flex;justify-content:space-between;align-items:baseline;gap:14px}.dn-summary strong{font-size:23px;color:#753718}.dn-consent{display:flex;align-items:flex-start;gap:10px;font-size:14px}.dn-consent input{width:20px;height:20px;flex:none;accent-color:#98401d;margin-top:3px}.dn-shell a{color:#843713;text-decoration:underline;text-underline-offset:3px}.dn-primary,.dn-secondary{display:flex;justify-content:center;align-items:center;gap:8px;width:100%;border-radius:12px;padding:13px 16px;font-weight:750!important}.dn-primary{background:#98401d;border:1px solid #98401d;color:white}.dn-secondary{background:white;border:1px solid var(--dn-line);color:#753718}.dn-safe{display:flex;align-items:center;justify-content:center;gap:8px;color:var(--dn-muted);font-size:12px;text-align:center}.dn-result{text-align:center;display:grid;gap:12px;justify-items:center}.dn-symbol{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;background:#f4e5c9;color:#815019}.dn-success .dn-symbol{background:#e4f2e8;color:#24673d}.dn-failure .dn-symbol{background:#fce9e0;color:#a13b28}.dn-receipt{width:100%;text-align:left;background:#fff;border:1px solid var(--dn-line);border-radius:14px;padding:16px;display:grid;gap:12px}.dn-detail{font-size:13px;border-bottom:1px solid #eee4d8;padding-bottom:8px}.dn-detail:last-child{border-bottom:0;padding-bottom:0}.dn-detail strong{overflow-wrap:anywhere;text-align:right;max-width:67%}.dn-big{font-size:34px;font-weight:800;letter-spacing:-.03em}.dn-note{font-size:13px;color:var(--dn-muted)!important}.dn-actions{width:100%;display:grid;gap:10px}.dn-error{background:#fff0e9;border:1px solid #edc2ae;border-radius:12px;padding:12px;color:#88301e!important}.dn-form{display:grid;gap:22px}.dn-shell .dn-busy{opacity:.7}.dn-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}@media(max-width:420px){.dn-options{grid-template-columns:1fr}.dn-head{padding:22px 18px}.dn-amounts{grid-template-columns:repeat(2,1fr)}}@media print{body *{visibility:hidden}.dn-shell,.dn-shell *{visibility:visible}.dn-shell{position:absolute;left:0;top:0;width:100%;box-shadow:none}.dn-actions,.dn-actions *,.dn-safe,.dn-safe *{display:none!important}}
`;
function requestedAmount(){
 const raw=new URLSearchParams(window.location.search).get('amount');
 if(!raw||!/^\d{1,6}(\.\d{1,2})?$/.test(raw))return '101';
 const value=Number(raw);return value>=1&&value<=100000?String(value):'101';
}
export function TestCheckout(){
 const [mode,setMode]=useState<'test'|'live'>('test');
 const [enabled,enable]=useState(false),[loading,setLoading]=useState(true),[amount,setAmount]=useState('101'),[purpose,setPurpose]=useState('General Seva'),[consent,setConsent]=useState(false);
 const [state,setState]=useState<Result>({state:'ready'}),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [connectionAttempt,setConnectionAttempt]=useState(0);
 const [pastResult,setPastResult]=useState('');
 const polls=useRef(0);
 const active=useRef(false),verifying=useRef(false), resultRef=useRef<HTMLDivElement>(null);
 const locked=Boolean(state.orderId)||state.state==='network interrupted'||state.state==='verifying';
 function apply(next:Result){
  setState(next);
  if(next.amount!==undefined)setAmount(String(next.amount/100));
  if(next.purpose)setPurpose(next.purpose);
  showRoute(next.state);
 }
 function finish(){active.current=false;setBusy(false);}
 useEffect(()=>{
  let live=true;
  setAmount(requestedAmount());
  const requestedPurpose=new URLSearchParams(window.location.search).get('purpose');
  if(requestedPurpose&&liveNames.includes(requestedPurpose))setPurpose(requestedPurpose);
  (async()=>{
   try{
    const r=await fetch('/api/donations',{cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!r.ok){if(live)setMessage('Payment service is not configured or temporarily unavailable. No payment can be started.');return;}
    const config=await r.json();if(config.mode!=='live'&&config.mode!=='test')return;
    if(config.mode==='test'&&import.meta.env.VITE_DONATION_TEST_UI!=='true')return;
    if(config.mode==='test'){
     const health=await fetch('/api/donations?check=provider',{cache:'no-store',signal:AbortSignal.timeout(12000)});
     if(!health.ok){if(live){enable(false);setMessage('Razorpay test connection is unavailable. No real money can be collected here.');}return;}
    }
    if(!live)return;setMode(config.mode);enable(true);
    const token=storage(config.mode).getItem(storageKey(config.mode));
    if(token){const next=await post({action:'status',token});if(live)apply(next);}
    else showRoute('ready');
   }catch{if(live){setState({state:'network interrupted'});showRoute('network interrupted');setMessage('Could not restore payment status. Check the existing attempt before retrying.');}}
   finally{if(live)setLoading(false);}
  })();
  return()=>{live=false;};
 },[connectionAttempt]);
 useEffect(()=>{
  if(['confirmed','failed','cancelled','pending','network interrupted'].includes(state.state)&&!busy)resultRef.current?.focus();
 },[state.state,busy]);
 useEffect(()=>{
  if(!enabled||busy||!['pending','network interrupted','verifying'].includes(state.state)||polls.current>=6)return;
  try{if(!storage(mode).getItem(storageKey(mode)))return;}catch{return;}
  const delay=Math.min(30000,4000*2**polls.current);
  const timer=window.setTimeout(()=>{polls.current++;void check();},delay);
  return()=>window.clearTimeout(timer);
 },[enabled,busy,state.state,mode]);
 async function checkPast(entry:PastAttempt){
  if(active.current)return;
  active.current=true;setBusy(true);
  try{
   const r=await post({action:'status',token:entry.token});
   const label=({confirmed:'Payment received',failed:'Payment failed',refunded:'Refunded','partially refunded':'Partially refunded'} as Record<string,string>)[r.state]||(r.canRetry?'No payment received':'Awaiting confirmation');
   setPastResult([r.amount && money(r.amount),r.purpose,label,r.reference].filter(Boolean).join(' · '));
  }catch{setPastResult('Status unavailable. Please check again later.');}finally{finish();}
 }
 async function check(){
  if(active.current)return;
  let token:string|null;try{token=storage(mode).getItem(storageKey(mode));}catch{setMessage('Browser storage is unavailable. Contact the temple before trying again.');return;}if(!token){apply({state:'ready'});return;}
  active.current=true;setBusy(true);setMessage('');
  try{apply(await post({action:'status',token}));}
  catch{setState(s=>({...s,state:'network interrupted'}));showRoute('network interrupted');setMessage('The status could not be verified. Do not make a second payment.');}
  finally{finish();}
 }
 async function start(){
  if(active.current||!consent)return;
  const paise=Math.round(Number(amount)*100);
  if(!Number.isSafeInteger(paise)||paise<100||paise>10000000){setMessage('Enter an amount from ₹1 to ₹1,00,000.');return;}
  polls.current=0;active.current=true;setBusy(true);setMessage('');verifying.current=false;
  try{
   const token=attempt(mode);
   const order=await post({action:'create',amount:paise,currency:'INR',domestic:true,consent:true,token,purpose});
   apply(order);
   if(!order.orderId||['confirmed','refunded','partially refunded'].includes(order.state)||order.canRetry===false){finish();return;}
   if(!order.key?.startsWith(mode==='live'?'rzp_live_':'rzp_test_'))throw new Error('Checkout key unavailable');
   await loadCheckout();
   const Provider=(window as CheckoutWindow).Razorpay!;
   const checkout=new Provider({key:order.key,order_id:order.orderId,amount:order.amount,currency:'INR',name:'LOK CHARITABLE TRUST',description:purpose+(mode==='test'?' · TEST':''),theme:{color:'#98401d'},retry:{enabled:false},
    ...(new URLSearchParams(window.location.search).get('method')==='upi'?{config:{display:{blocks:{upi:{name:'Pay using UPI',instruments:[{method:'upi'}]}},sequence:['block.upi'],preferences:{show_default_blocks:true}}}}:{}),
    modal:{ondismiss:()=>{if(verifying.current)return;setState(current=>{if(['confirmed','failed','refunded','partially refunded'].includes(current.state))return current;showRoute('cancelled');return {...current,state:'cancelled'};});finish();}},
    handler:async(r:{razorpay_payment_id:string;razorpay_order_id:string;razorpay_signature:string})=>{
     verifying.current=true;setBusy(true);setState(s=>({...s,state:'verifying'}));showRoute('verifying');
     try{apply(await post({action:'verify',token,paymentId:r.razorpay_payment_id,orderId:r.razorpay_order_id,signature:r.razorpay_signature}));}
     catch{setState(s=>({...s,state:'network interrupted'}));showRoute('network interrupted');}
     finally{verifying.current=false;finish();}
    }});
   checkout.on('payment.failed',()=>{if(verifying.current)return;setState(s=>['confirmed','refunded','partially refunded'].includes(s.state)?s:{...s,state:'failed',canRetry:false});showRoute('failed');finish();});
   checkout.open();
  }catch{setState(s=>({...s,state:'network interrupted'}));showRoute('network interrupted');setMessage('Checkout could not be completed. Check payment status before retrying.');finish();}
 }
 function resetTest(){if(mode!=='test'||active.current)return;try{storage('test').removeItem(storageKey('test'));}catch{return;}polls.current=0;setConsent(false);setAmount('101');setPurpose('General Seva');setMessage('');apply({state:'ready'});}
 function reset(){if(active.current)return;
  const store=storage(mode),key=storageKey(mode),token=store.getItem(key);
  if(token){store.setItem(key+'-history',JSON.stringify([{token,amount:state.amount,purpose:state.purpose},...pastAttempts(mode).filter(x=>x.token!==token)].slice(0,12)));store.removeItem(key);}
  polls.current=0;setConsent(false);setAmount('101');setPurpose('General Seva');setMessage('');apply({state:'ready'});}
 function receipt(){
  if(state.state!=='confirmed'||!state.reference||state.amount===undefined)return;
  const rows=['LOK CHARITABLE TRUST',mode==='live'?'DONATION ACKNOWLEDGEMENT — NOT AN 80G TAX CERTIFICATE':'TEST PAYMENT ACKNOWLEDGEMENT — NOT A DONATION OR TAX RECEIPT',mode==='live'?'Verified captured payment.':'No real money collected.','Amount: '+money(state.amount),'Seva: '+(state.purpose||purpose),'Payment ID: '+state.reference,'Order ID: '+(state.orderId||'—'),'Acknowledgement: '+(state.acknowledgement||'—'),'Payment date: '+dateText,'Payment status: Captured ('+mode+')'];
  const url=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='Temple-'+mode+'-'+state.reference+'.txt';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const dateText=state.paidAt?new Date(state.paidAt*1000).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'Not available';
 const isSuccess=state.state==='confirmed'&&Boolean(state.reference)&&state.amount!==undefined;
 const isProblem=['failed','cancelled','pending','network interrupted','verifying','refunded','partially refunded'].includes(state.state);
 const retryable=Boolean(state.orderId)&&state.canRetry===true&&['failed','cancelled','pending'].includes(state.state);
 const total=Number.isFinite(Number(amount))?money(Math.round(Number(amount)*100)):money(0);
 if(!enabled)return <section className="dn-shell" id="checkout"><style>{css}</style><div className="dn-head"><div className="dn-kicker"><Heart size={16}/> TEMPLE SEVA</div><h2>Offer your seva</h2><p>LOK CHARITABLE TRUST</p></div><div className="dn-body"><h3>{loading?'Checking donation availability…':'Online donations are not active'}</h3><p>No payment is due. Online payments are unavailable until the payment service is ready.</p>{message&&<p role="alert" className="dn-error">{message}</p>}<button type="button" className="dn-secondary" disabled={loading} onClick={()=>{setLoading(true);setMessage('');setConnectionAttempt(n=>n+1);}}>Retry connection</button><a href="/contact">Contact the temple for donation enquiries</a></div></section>;
 return <section className="dn-shell" id="checkout" aria-label="Temple donation checkout" lang="en"><style>{css}</style>
 <div className="dn-head"><div className="dn-kicker"><Heart size={16}/> LOK CHARITABLE TRUST</div><span className="dn-mode">{mode==='live'?'LIVE DONATION · INR':'RAZORPAY TEST MODE · NO REAL MONEY'}</span><h2>{isSuccess?'Thank you for your seva.':'Every offering begins with devotion.'}</h2><p>Shree Shree Radha Krishna Chandra Mandir · Hadapsar, Pune</p></div>
 <div className="dn-body">
 {isSuccess?<div className="dn-result dn-success" ref={resultRef} tabIndex={-1}><div className="dn-symbol"><CheckCircle2 size={38}/></div><h2>Payment verified successfully</h2><p>{mode==='live'?'Hare Krishna! Your donation was verified by Razorpay.':'Hare Krishna! Your test contribution was confirmed by Razorpay.'}</p><div className="dn-big">{money(state.amount!)}</div><div className="dn-receipt"><h3>{mode==='live'?'Donation acknowledgement':'Test payment acknowledgement'}</h3>{[['Recipient','LOK CHARITABLE TRUST'],['Seva',state.purpose||purpose],['Status',mode==='live'?'Captured':'Captured · Test mode'],['Payment ID',state.reference],['Order ID',state.orderId||'—'],['Reference',state.acknowledgement||'—'],['Payment date (IST)',dateText],['Method',state.paymentMethod||'—']].map(([k,v])=><div className="dn-detail" key={k}><span>{k}</span><strong>{v}</strong></div>)}</div><p className="dn-note">{mode==='live'?'Payment acknowledgement only. Not an 80G tax certificate.':'Not a real donation or an 80G/tax receipt. No funds were collected.'}</p><div className="dn-actions"><button type="button" className="dn-primary" onClick={receipt}><Download size={18}/> Download acknowledgement</button><button type="button" className="dn-secondary" onClick={()=>window.print()}>Print acknowledgement</button><button type="button" className="dn-secondary" onClick={reset}>{mode==='live'?'Make another donation':'Make another test donation'}</button><a href="/">Return to temple home</a></div></div>:
 isProblem?<div className={'dn-result '+(state.state==='failed'?'dn-failure':'')} ref={resultRef} tabIndex={-1}><div className="dn-symbol">{state.state==='failed'||state.state==='cancelled'?<AlertCircle size={38}/>:<Clock size={38}/>}</div><h2>{state.state==='refunded'?'Payment refunded':state.state==='partially refunded'?'Payment partially refunded':state.state==='failed'?'Payment unsuccessful':state.state==='cancelled'?'Payment cancelled':state.state==='verifying'?'Verifying your payment…':state.canRetry?'No payment received':'Awaiting payment confirmation'}</h2><p>{['refunded','partially refunded'].includes(state.state)?'A refund is recorded by Razorpay. Contact the temple for details.':state.state==='failed'?'Razorpay has not confirmed payment. A delayed bank confirmation is possible. Check the status before retrying.':state.state==='cancelled'?'You closed the checkout. Your order is saved for a status check.':'We have not verified a captured payment yet. Check the status before paying again.'}</p><div className="dn-receipt"><div className="dn-detail"><span>Seva</span><strong>{purpose}</strong></div><div className="dn-detail"><span>Amount</span><strong>{total}</strong></div>{state.orderId&&<div className="dn-detail"><span>Order ID</span><strong>{state.orderId}</strong></div>}{state.refundedAmount!==undefined&&state.refundedAmount>0&&<div className="dn-detail"><span>Refunded amount</span><strong>{money(state.refundedAmount)}</strong></div>}</div>{message&&<p className="dn-error">{message}</p>}<div className="dn-actions"><button type="button" className="dn-primary" disabled={busy} onClick={check}><RefreshCw size={17}/>{busy?'Processing…':'Check payment status'}</button>{retryable&&<><label className="dn-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I accept the donation terms for this domestic contribution.</label><button type="button" className="dn-secondary" disabled={busy||!consent} onClick={start}>Retry same payment <ArrowRight size={17}/></button></>}{mode==='live'&&<button type="button" className="dn-primary" disabled={busy} onClick={reset}>Start a new donation</button>}{mode==='test'&&<button type="button" className="dn-secondary" disabled={busy} onClick={resetTest}>Start a new test donation (no real money)</button>}<a href="/contact">Need help? Contact the temple</a></div></div>:
 <form className="dn-form" onSubmit={e=>{e.preventDefault();void start();}}>
 <div><div className="dn-step"><b>1</b> Choose your seva</div><div className="dn-options">{choices.filter(c=>mode==='live'?liveNames.includes(c.name):!liveNames.slice(1).includes(c.name)).map(({name,detail,Icon})=><button type="button" key={name} className="dn-choice" aria-pressed={purpose===name} disabled={busy||locked} onClick={()=>setPurpose(name)}><Icon size={21}/><span><strong>{name}</strong><small>{detail}</small></span></button>)}</div><p className="dn-note">{mode==='live'?'Voluntary donation to the trust. Selected seva is a donor preference; confirm restricted use with the trust in writing.':'Seva categories are test preferences, not confirmed earmarked programmes.'}</p></div>
 <div><div className="dn-step"><b>2</b> Select your contribution</div><div className="dn-amounts">{[101,501,1001,2501].map(n=><button key={n} type="button" className="dn-amount" aria-pressed={Number(amount)===n} disabled={busy||locked} onClick={()=>setAmount(String(n))}>₹{n.toLocaleString('en-IN')}</button>)}</div><label className="dn-input">Custom amount (INR)<input type="number" min="1" max="100000" step=".01" value={amount} disabled={busy||locked} onChange={e=>setAmount(e.target.value)} required inputMode="decimal"/></label></div>
 <div><div className="dn-step"><b>3</b> Review & confirm</div><div className="dn-summary"><div><span>{purpose}</span><strong>{total}</strong></div><div><span>Payment gateway</span><b>Razorpay</b></div><div><span>Mode</span><b>{mode==='live'?'Live payment':'Test only'}</b></div></div></div>
 <label className="dn-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)} required/><span>{mode==='live'?'I confirm that this is an eligible domestic INR contribution and accept the ':'I am testing a domestic INR contribution and accept the '}<a href="/donation-policy" target="_blank" rel="noopener noreferrer">donation policy</a> and <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">terms</a>.</span></label>
 {message&&<p role="alert" className="dn-error">{message}</p>}<button className="dn-primary" disabled={!consent||busy||loading||Number(amount)<1||Number(amount)>100000||!Number.isFinite(Number(amount))}><LockKeyhole size={18}/>{busy?'Connecting to Razorpay…':'Pay '+total+' with Razorpay'}<ArrowRight size={18}/></button><div className="dn-safe"><ShieldCheck size={18}/> Official Razorpay checkout · {mode==='live'?'Secure payment':'Use test instruments only'}</div><button type="button" className="dn-secondary" disabled={busy||loading} onClick={check}>Check existing payment</button></form>}
 {enabled && pastAttempts(mode).length>0 && <details><summary>Recent donations on this device</summary>{pastAttempts(mode).map((entry,i)=><button type="button" className="dn-secondary" key={entry.token} disabled={busy} onClick={()=>void checkPast(entry)}>{entry.amount?money(entry.amount):'Donation'} · {entry.purpose||'Seva'} · Check status #{i+1}</button>)}<p role="status">{pastResult}</p></details>}
 <span className="dn-sr" role="status" aria-live="polite">{busy?'Processing payment':state.state}</span></div></section>;
}
