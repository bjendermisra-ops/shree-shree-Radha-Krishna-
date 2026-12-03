import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {testSettings,createOrder,getAttempt,confirm,status,webhook,verifyHmac} from '../server/donations.js';
import donations from '../api/donations.js';
import push from '../notification/api/send-push.js';

const data=new Map();
let created=0, interrupted=false;
const payment={id:'pay_123',order_id:'order_123',amount:10100,currency:'INR',status:'authorized'};
const service={command:async(action,key,value,...options)=>{
 if(action==='GET')return data.get(key)??null;
 assert.equal(action,'SET');
 if(options.includes('NX')&&data.has(key))return null;
 data.set(key,value);return 'OK';
},gateway:{orders:{create:async input=>{
 created++;if(interrupted)throw new Error('network interrupted');
 return {...input,id:'order_123'};
},fetchPayments:async()=>({items:[payment]})},payments:{fetch:async()=>({...payment})}}};
const input={token:'ab'.repeat(32),amount:10100,currency:'INR',domestic:true,consent:true};
for(const patch of [{amount:0},{amount:1.5},{amount:10000001},{currency:'USD'},{domestic:false},{consent:false}]){
 await assert.rejects(()=>createOrder({...input,...patch},service));
}
const orders=await Promise.all([createOrder(input,service),createOrder(input,service)]);
assert.equal(created,1);
const record=await getAttempt(input.token,service);
assert(orders.some(o=>o.orderId===record.orderId));
await assert.rejects(()=>createOrder({...input,amount:100},service));
await assert.rejects(()=>getAttempt('ff'.repeat(32),service));
assert.equal((await status(record,service)).state,'pending');
payment.status='failed';
assert.equal((await status(record,service)).state,'failed');
payment.status='captured';payment.amount++;
await assert.rejects(()=>confirm(record,payment.id,service));payment.amount--;
payment.order_id='order_other';
await assert.rejects(()=>confirm(record,payment.id,service));payment.order_id=record.orderId;
const raw=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:payment}}}));
const env={RAZORPAY_TEST_WEBHOOK_SECRET:'fixture-webhook'};
const sign=(data,key)=>createHmac('sha256',key).update(data).digest('hex');
const sig=sign(raw,env.RAZORPAY_TEST_WEBHOOK_SECRET);
await assert.rejects(()=>webhook(raw,'invalid',env,service));
await assert.rejects(()=>webhook(Buffer.concat([raw,Buffer.from(' ')]),sig,env,service));
await Promise.all([webhook(raw,sig,env,service),webhook(raw,sig,env,service),confirm(record,payment.id,service)]);
assert.equal([...data.keys()].filter(k=>k.includes('receipt:')).length,1);
assert.equal((await status(record,service)).state,'confirmed');
assert(verifyHmac('order_123|pay_123',sign('order_123|pay_123','fixture'),'fixture'));
assert(!verifyHmac('order_other|pay_123',sign('order_123|pay_123','fixture'),'fixture'));
interrupted=true;
const later={...input,token:'cd'.repeat(32)};
await assert.rejects(()=>createOrder(later,service));assert.equal((await createOrder(later,service)).state,'verifying');assert.equal(created,2);
const configured={DONATION_MODE:'test',RAZORPAY_TEST_KEY_ID:'rzp_test_fixture',RAZORPAY_TEST_KEY_SECRET:'key',RAZORPAY_TEST_WEBHOOK_SECRET:'webhook',DONATION_REDIS_URL:'https://example.test',DONATION_REDIS_TOKEN:'dummy',DONATION_TEST_ORIGIN:'https://example.test'};
assert(testSettings(configured));assert.equal(testSettings({...configured,VERCEL_ENV:'production'}),null);
assert.equal(testSettings({...configured,RAZORPAY_TEST_KEY_ID:'rzp_live_fixture'}),null);
const res={setHeader(){},status(n){this.code=n;return this},json(){return this},end(){return this}};
await donations({method:'GET',headers:{}},res);assert.equal(res.code,503);
await push({method:'POST',headers:{}},res);assert([401,503].includes(res.code));
console.log('PASS: local fixtures for amount, source, consent, concurrency, signature, order binding, pending, failed, capture, duplicate webhook, acknowledgement, network interruption and production lock.');
