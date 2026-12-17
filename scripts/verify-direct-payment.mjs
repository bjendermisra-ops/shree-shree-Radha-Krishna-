import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const src=readFileSync('public/seva/dono/direct-payment.js','utf8'),module={exports:{}};vm.runInNewContext(src,{module,Intl,AbortSignal,Uint8Array});
function harness(previous,userAgent=''){const store=new Map(),calls=[],nodes=new Map();if(previous)store.set('temple-seva-live-attempt','a'.repeat(64));let options,opened=0;
const node=()=>({style:{},hidden:false,children:[],setAttribute(){},append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},addEventListener(){}});
const doc={documentElement:{lang:'en'},getElementById:id=>nodes.get(id),createElement:()=>node(),body:{append(p){nodes.set(p.id,p)}},head:{append(){}}};
const w={navigator:{userAgent},document:doc,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},crypto:{getRandomValues:a=>a.fill(7)},fetch:async(url,o)=>{const b=JSON.parse(o.body);calls.push(b);return {ok:true,json:async()=>b.action==='status'?(previous||{state:'ready'}):b.action==='verify'?{state:'confirmed',amount:28000,purpose:'Granth Daan',reference:'pay_mock'}:{state:'pending',amount:b.amount,purpose:b.purpose,orderId:'order_mock',key:'rzp_live_mock',canRetry:true}}},Razorpay:class{constructor(o){options=o;}on(){}open(){opened++;}},setTimeout:()=>0,clearTimeout(){}};
return {store,api:module.exports(w),calls,get options(){return options},get opened(){return opened}};}
for(const [purpose,amount] of [['Granth Daan','280'],['Gau Seva','501'],['Mandir Seva','201'],['Temple Development','1001'],['General Seva','1']]){const h=harness();await h.api.start(amount,purpose);assert.equal(h.opened,1);assert.equal(h.calls[0].action,'create');assert.equal(h.options.amount,Number(amount)*100);assert.equal(h.options.order_id,'order_mock');assert.equal(h.calls[0].purpose,purpose);await h.api.start(amount,purpose);assert.equal(h.opened,1);await h.options.handler({razorpay_order_id:'order_mock',razorpay_payment_id:'pay_mock',razorpay_signature:'fixture'});assert.equal(h.calls.at(-1).action,'verify');}
const conflict=harness({state:'pending',amount:50100,purpose:'Gau Seva',canRetry:true});await conflict.api.start('280','Granth Daan');assert.equal(conflict.opened,1);assert.equal(conflict.options.amount,28000);
assert.notEqual(conflict.calls[0].token,conflict.calls[1].token);
const archived=()=>JSON.parse(conflict.store.get('temple-seva-live-attempt-history'));
assert.equal(archived()[0].purpose,'Gau Seva');
conflict.options.modal.ondismiss();
assert.equal(conflict.store.has('temple-seva-live-attempt'),false);assert.equal(archived()[0].amount,28000);
await conflict.api.start('320','Granth Daan');assert.equal(conflict.options.amount,32000);assert.equal(conflict.opened,2);
const invalid=harness();await invalid.api.start('100001','General Seva');assert.equal(invalid.calls.length,0);assert.throws(()=>invalid.api.paise('1.999'));assert.equal(invalid.api.paise('280'),28000);console.log('PASS direct checkout: five seva amounts, one order per click, signature verification handoff, existing attempt conflict, limits');

const isolated=harness();
for(const key of ['temple-main-live-attempt','temple-live-attempt'])isolated.store.set(key,'b'.repeat(64));
await isolated.api.start('280','Granth Daan');
assert.deepEqual(isolated.calls.map(c=>c.action),['create']);
assert.equal(isolated.store.get('temple-main-live-attempt'),'b'.repeat(64));
console.log('PASS independent main and seva checkout attempts');

for(const [ua,expected] of [
 ['Mozilla/5.0 (Linux; Android 14; V2414; wv) AppleWebKit/537.36',true],
 ['Mozilla/5.0 (Linux; Android 14) TempleSeva/16',true],
 ['Mozilla/5.0 (Linux; Android 14) Chrome/140.0 Mobile Safari/537.36',undefined]
]){
 for(const method of ['upi','all']){
  const h=harness(null,ua);await h.api.start('240','Granth Daan',method);
  assert.equal(h.options.amount,24000);assert.equal(h.options.webview_intent,expected);
 }
}
console.log('PASS Android WebView UPI checkout for both payment buttons and mobile Chrome');


const linkModule={exports:{}};vm.runInNewContext(src,{module:linkModule,Intl,AbortSignal,Uint8Array,URL});
function linkHarness(demo=false){
 const store=new Map(),calls=[],destinations=[],nodes=[];if(demo)store.set('temple-seva-demo-active-v1','1');
 const el=()=>({style:{},children:[],setAttribute(){},append(...children){this.children.push(...children)},remove(){},replaceChildren(){this.children=[]},addEventListener(){}});
 const doc={documentElement:{lang:'en'},getElementById:id=>nodes.find(n=>n.id===id),createElement:()=>{const n=el();nodes.push(n);return n;},body:{append(){}},head:{append(){}}};let random=0;
 const w={navigator:{userAgent:'TempleSeva/22 RadhaKrishnaPay/1'},document:doc,location:{href:'https://www.srisriradhakrishnachandra.online/seva/dono/',assign:u=>destinations.push(u)},sessionStorage:{getItem:()=>null,setItem(){}},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},crypto:{getRandomValues:a=>a.fill(++random)},fetch:async(url,o)=>{const b=JSON.parse(o.body);calls.push({url,b});return {ok:true,json:async()=>b.action==='status'?{state:'cancelled',amount:100,purpose:'General Seva',...(demo?{mode:'test'}:{})}:{state:'pending',amount:b.amount,purpose:b.purpose,shortUrl:'https://rzp.io/i/fixture',canRetry:true,...(demo?{mode:'test'}:{})}}},setTimeout:()=>0,clearTimeout(){}};
 return {api:linkModule.exports(w),calls,destinations,nodes,store};
}
for(const demo of [false,true]){
 const h=linkHarness(demo);await h.api.start('1','General Seva');await h.api.start('2','Granth Daan');
 const creates=h.calls.filter(x=>x.b.action==='create');
 assert.equal(creates.length,2);assert.notEqual(creates[0].b.token,creates[1].b.token);
 assert.deepEqual(creates.map(x=>x.b.amount),[100,200]);
 assert(creates.every(x=>x.url===(demo?'/api/demo-donation-links':'/api/donation-links')));
 assert(creates.every(x=>!Object.hasOwn(x.b,'receiptContact')&&!Object.hasOwn(x.b,'receiptConsent')));
 assert.equal(h.destinations.length,2);assert(h.nodes.every(x=>x.id!=='temple-receipt-prompt'));
}
console.log('PASS hosted live/demo: new attempt per donation, one number at Razorpay, no extra prompt or contact transmission');
