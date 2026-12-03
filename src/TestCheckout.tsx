/// <reference types="vite/client" />
import {useEffect,useRef,useState} from 'react';

type Result={state:string;orderId?:string;reference?:string;acknowledgement?:string;key?:string;amount?:number};
type Checkout={open():void;on(event:string,fn:()=>void):void};
type CheckoutWindow=Window & {Razorpay?:new(options:Record<string,unknown>)=>Checkout};
async function post(body:Record<string,unknown>):Promise<Result>{
 const response=await fetch('/api/donations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok) throw new Error('Verification unavailable');
 return response.json();
}
function attempt(){
 let token=sessionStorage.getItem('temple-test-attempt');
 if(!token){
  token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  sessionStorage.setItem('temple-test-attempt',token);
 }
 return token;
}
export function TestCheckout(){
 const [enabled,enable]=useState(false),[amount,setAmount]=useState('101'),[consent,setConsent]=useState(false);
 const [state,setState]=useState<Result>({state:'ready'}), busy=useRef(false);
 useEffect(()=>{
  if(import.meta.env.VITE_DONATION_TEST_UI!=='true')return;
  fetch('/api/donations').then(async r=>{
   if(r.ok&&(await r.json()).mode==='test'){
    enable(true);
    const token=sessionStorage.getItem('temple-test-attempt');
    if(token)setState(await post({action:'status',token}));
   }
  }).catch(()=>setState({state:'network interrupted'}));
 },[]);
 if(!enabled)return <section className="donation-demo" id="checkout"><h2>Online donation · Razorpay</h2><p>Real donations are not enabled. The Razorpay test checkout is available only on the configured test deployment. No payment is due.</p><a href="/contact">Contact the temple for donation enquiries</a></section>;
 async function check(){
  try{setState(await post({action:'status',token:attempt()}));}catch{setState({state:'network interrupted'});}
 }
 async function start(){
  if(busy.current)return;
  busy.current=true;
  try{
   const token=attempt();
   setState({state:'verifying'});
   const order=await post({action:'create',amount:Math.round(Number(amount)*100),currency:'INR',domestic:consent,consent,token});
   if(!order.orderId || order.state==='confirmed'){setState(order);busy.current=false;return;}
   if(!(window as CheckoutWindow).Razorpay)await new Promise<void>((resolve,reject)=>{
    const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.onload=()=>resolve();script.onerror=()=>reject();document.head.append(script);
   });
   const Provider=(window as CheckoutWindow).Razorpay!;
   const checkout=new Provider({key:order.key,order_id:order.orderId,amount:order.amount,currency:'INR',name:'LOK CHARITABLE TRUST',description:'Test donation',
    retry:{enabled:false},modal:{ondismiss:()=>{busy.current=false;setState(current=>current.state==='confirmed'||current.state==='failed'?current:{state:'cancelled'});}},
    handler:async (r:{razorpay_payment_id:string;razorpay_order_id:string;razorpay_signature:string})=>{
     setState({state:'verifying'});
     try{setState(await post({action:'verify',token,paymentId:r.razorpay_payment_id,orderId:r.razorpay_order_id,signature:r.razorpay_signature}));}
     catch{setState({state:'network interrupted'});}finally{busy.current=false;}
    }});
   checkout.on('payment.failed',()=>{setState({state:'failed'});busy.current=false;});
   checkout.open();
  }catch{busy.current=false;setState({state:'network interrupted'});}
 }
 return <section className="donation-demo" id="checkout" aria-label="Razorpay test mode" lang="en"><h2>Donate with Razorpay · Test mode</h2><p>LOK CHARITABLE TRUST · No real money will be collected. Use Razorpay test instruments only.</p>
 <form onSubmit={e=>{e.preventDefault();void start();}}>
 <div className="demo-presets">{[101,501,1001,2501].map(n=><button type="button" key={n} aria-pressed={Number(amount)===n} disabled={busy.current} onClick={()=>setAmount(String(n))}>₹{n}</button>)}</div><label>Test amount in INR <input type="number" min="1" max="100000" step=".01" value={amount} onChange={e=>setAmount(e.target.value)} required/></label>
 <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/> I am testing a domestic contribution and accept the donation terms.</label>
 <button className="button" disabled={!consent||busy.current||state.state==='confirmed'}>Pay with Razorpay (test) · INR {amount}</button></form>
 <p role="status">{state.state}{state.reference?' · '+state.reference:''} {state.acknowledgement}</p>
 <button type="button" onClick={check}>Check existing attempt</button></section>;
}
