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
 const el=()=>({style:{},children:[],setAttribute(){},append(...children){this.children.push(...children)},remove(){},replaceChildren(){this.children=[]},addEventListener(k,f){this[k]=f}});
 const doc={documentElement:{lang:'en'},getElementById:id=>nodes.find(n=>n.id===id),createElement:()=>{const n=el();nodes.push(n);return n;},body:{append(){}},head:{append(){}}};let random=0;
 const w={navigator:{userAgent:'TempleSeva/22 RadhaKrishnaPay/1'},document:doc,location:{href:'https://www.srisriradhakrishnachandra.online/seva/dono/',assign:u=>destinations.push(u)},sessionStorage:{getItem:()=>null,setItem(){}},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},crypto:{getRandomValues:a=>a.fill(++random)},fetch:async(url,o)=>{const b=JSON.parse(o.body);calls.push({url,b});return {ok:true,json:async()=>b.action==='status'?{state:'cancelled',amount:100,purpose:'General Seva',...(demo?{mode:'test'}:{})}:{state:'pending',amount:b.amount,purpose:b.purpose,shortUrl:'https://rzp.io/i/fixture',canRetry:true,...(demo?{mode:'test'}:{})}}},setTimeout:()=>0,clearTimeout(){}};
 return {api:linkModule.exports(w),calls,destinations,nodes,store};
}
for(const demo of [false,true]){
 const h=linkHarness(demo);
 for(const amount of ['1','2']){
 const pending=h.api.start(amount,'General Seva');
 {
 await new Promise(resolve=>setImmediate(resolve));
 const field=h.nodes.findLast(n=>n.id==='temple-receipt-mobile'),form=h.nodes.findLast(n=>n.submit);
 const name=h.nodes.findLast(n=>n.id==='temple-donor-name');assert(!name.value);name.value='श्री राम';assert(!field.value);field.value='900000000'+amount;
 form.submit({preventDefault(){}});assert.equal(h.calls.filter(c=>c.b.action==='create').length,Number(amount)-1);
 h.nodes.findLast(n=>n.type==='checkbox').checked=true;form.submit({preventDefault(){}});
 }
 await pending;
 }
 const creates=h.calls.filter(x=>x.b.action==='create');
 assert.equal(creates.length,2);assert.notEqual(creates[0].b.token,creates[1].b.token);
 assert.deepEqual(creates.map(x=>x.b.amount),[100,200]);
 assert(creates.every(x=>x.url===(demo?'/api/demo-donation-links':'/api/donation-links')));
 assert(creates.every(({b},i)=>b.donorName==='श्री राम'&&b.receiptConsent&&b.receiptContact==='+91900000000'+(i+1)));
 assert.equal(h.destinations.length,2);
}
for(const label of ['Cancel']){
 const h=linkHarness(),p=h.api.start('1','General Seva');
 h.nodes.find(n=>n.textContent===label).click();await p;
 assert.equal(h.calls.length,label==='Cancel'?0:1);assert(!h.calls[0]?.b.receiptContact);
}
console.log('PASS hosted donations: separate contacts, consent, name, cancel and demo');

const historyModule={exports:{}};
vm.runInNewContext(src.replace('return {start,check,load,','return {historyRows,rememberPayment,start,check,load,'),{module:historyModule,Intl,AbortSignal,Uint8Array});
const db=new Map(),browser={navigator:{userAgent:'TempleSeva/22 RadhaKrishnaPay/1'},document:{getElementById:()=>null},localStorage:{getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,v)}};
for(const test of [false,true,false]){
 db.set('temple-seva-demo-active-v1',test?'1':'0');
 const api=historyModule.exports(browser),token=(test?'b':'a').repeat(64);
 const item={amount:test?100:1100,purpose:'General Seva',state:'confirmed',paidAt:123,contact:'private',...(test?{mode:'test'}:{})};
 api.rememberPayment(token,item);api.rememberPayment(token,item);
 api.rememberPayment('c'.repeat(64),{...item,state:'pending'});
 api.rememberPayment('d'.repeat(64),{...item,mode:test?'live':'test'});
 assert.equal(api.historyRows().length,1);assert.equal(api.historyRows()[0].amount,item.amount);
 assert(!JSON.stringify(api.historyRows()).includes('private'));
 api.rememberPayment(token,{...item,state:'refunded'});assert.equal(api.historyRows()[0].state,'refunded');
}
console.log('PASS local history: verified amounts, deduplication, refunds and mode isolation');

const mounted=[];
const el=()=>({style:{},append(...children){mounted.push(...children)},setAttribute(){},addEventListener(){}});
db.clear();
historyModule.exports({...browser,document:{readyState:'complete',documentElement:{lang:'en'},createElement:el,body:el(),getElementById:()=>null,querySelector:()=>null,addEventListener(){}},addEventListener(){},setTimeout(){}});
assert(mounted.some(n=>n.id==='seva-history'));
console.log('PASS history button after document ready');
