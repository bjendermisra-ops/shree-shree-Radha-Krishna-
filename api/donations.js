import Razorpay from 'razorpay';
import {liveSettings,liveHandler,readiness} from '../server/live-donations.js';
import crypto from 'node:crypto';
import {testSettings,services,RequestError,createOrder,getAttempt,confirm,status,verifyHmac} from '../server/donations.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method==='GET'&&req.query?.check==='readiness'&&process.env.VERCEL_ENV==='production'&&process.env.DONATION_MODE==='live'){
    const report=await readiness();return res.status(report.ready?200:503).json(report);
  }
  const live=liveSettings();
  if(live)return liveHandler(req,res,live);
  if(process.env.DONATION_MODE==='live')return res.status(503).json({state:'unavailable'});
  const fallback=providerSettings();
  if(fallback)return providerOnly(req,res,fallback);
  const env=testSettings();
  if (!env) return res.status(503).json({state:'unavailable'});
  if (req.method==='GET') return res.json({mode:'test'});
  if (req.method!=='POST') return res.status(405).end();
  if (req.headers.origin!==env.DONATION_TEST_ORIGIN || !/^application\/json\b/.test(req.headers['content-type']||''))
    return res.status(403).end();
  const input=req.body||{}, service=services(env);
  try {
    if (input.action==='create') {
      // Bound requests that create provider orders on this opt-in, protected test deployment.
      const minute=Math.floor(Date.now()/60000);
      const count=await service.command('EVAL',"local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],120) end; return n",1,'temple:test:limit:'+minute);
      if (count>30) throw new RequestError(429,'Please wait before retrying');
      const record=await createOrder(input,service);
      const current=record.orderId?await status(record,service):record;
      return res.json({...current,key:env.RAZORPAY_TEST_KEY_ID});
    }
    const record=await getAttempt(input.token,service);
    if (input.action==='status') return res.json(await status(record,service));
    if (input.action!=='verify' || !record.orderId || input.orderId!==record.orderId ||
        !verifyHmac(record.orderId+'|'+input.paymentId,input.signature,env.RAZORPAY_TEST_KEY_SECRET))
      throw new RequestError(400,'Invalid checkout response');
    return res.json(await confirm(record,input.paymentId,service));
  } catch(error) {
    return res.status(error instanceof RequestError?error.status:503).json({state:'unverified'});
  }
}

/* Explicit test-mode opt-in on approved website or protected preview. Razorpay stores test orders and
   captured payment state. No real collection or tax receipt is enabled. */
function providerSettings(env=process.env){
  return (env.VERCEL_ENV==='preview'||(env.VERCEL_ENV==='production'&&env.DONATION_PUBLIC_TEST==='true')) && env.DONATION_MODE==='test' &&
    env.DONATION_TEST_PROVIDER_ONLY==='true' &&
    env.RAZORPAY_TEST_KEY_ID?.startsWith('rzp_test_') && env.RAZORPAY_TEST_KEY_SECRET ? env : null;
}
async function providerOnly(req,res,env){
  if(req.method==='GET'){
    if(req.query?.check==='provider'){
      try{
        const gateway=new Razorpay({key_id:env.RAZORPAY_TEST_KEY_ID,key_secret:env.RAZORPAY_TEST_KEY_SECRET});
        await gateway.orders.all({count:1});
        return res.json({mode:'test',provider:'connected'});
      }catch{return res.status(503).json({mode:'test',provider:'unavailable'});}
    }
    return res.json({mode:'test'});
  }
  if(req.method!=='POST') return res.status(405).end();
  let origin;
  try{origin=new URL(req.headers.origin||'');}catch{return res.status(403).end();}
  const approved=env.VERCEL_ENV==='production'?origin.hostname==='www.srisriradhakrishnachandra.online':origin.hostname.endsWith('.vercel.app');
  if(origin.protocol!=='https:' || origin.host!==req.headers.host ||
     !approved || !/^application\/json\b/.test(req.headers['content-type']||''))
    return res.status(403).end();
  try {
    const input=req.body||{};
    if(typeof input.token!=='string'||!(/^[a-f0-9]{64}$/).test(input.token))
      throw new RequestError(400,'Invalid attempt');
    const gateway=new Razorpay({key_id:env.RAZORPAY_TEST_KEY_ID,key_secret:env.RAZORPAY_TEST_KEY_SECRET});
    const receipt='td_'+crypto.createHmac('sha256',env.RAZORPAY_TEST_KEY_SECRET).update('temple-test:'+input.token).digest('hex').slice(0,37);
    async function find(){
      const result=await gateway.orders.all({receipt,count:10});
      const orders=(result.items||[]).filter(o=>o.receipt===receipt);
      if(orders.length>1)throw new RequestError(409,'Duplicate provider reference');
      return orders[0];
    }
    if(!['create','status','verify'].includes(input.action))throw new RequestError(400,'Invalid action');
    const allowedPurposes=['General Seva','Deity Worship','Prasadam Seva','Temple Maintenance','Spiritual Education'];
    let order=await find();
    if(input.action==='create'){
      if(!Number.isSafeInteger(input.amount)||input.amount<100||input.amount>10000000||
         input.currency!=='INR'||input.domestic!==true||input.consent!==true)
        throw new RequestError(400,'Invalid amount or consent');
      const purpose=input.purpose??'General Seva';
      if(!allowedPurposes.includes(purpose))throw new RequestError(400,'Invalid seva');
      if(!order){
        try{order=await gateway.orders.create({amount:input.amount,currency:'INR',receipt,notes:{purpose}});}
        catch(error){order=await find();if(!order)throw error;}
      }
      if(Number(order.amount)!==input.amount)throw new RequestError(409,'Amount differs from existing attempt');
      if(allowedPurposes.includes(order.notes?.purpose)&&order.notes.purpose!==purpose)throw new RequestError(409,'Seva differs from existing attempt');
    }
    if(!order){
      if(input.action==='status')return res.json({state:'ready'});
      throw new RequestError(404,'Unknown attempt');
    }
    if(order.receipt!==receipt||order.currency!=='INR'||!/^order_[A-Za-z0-9]+$/.test(order.id)||
       !Number.isSafeInteger(Number(order.amount))||Number(order.amount)<100||Number(order.amount)>10000000)
      throw new RequestError(400,'Invalid provider order');
    const purpose=allowedPurposes.includes(order.notes?.purpose)?order.notes.purpose:'General Seva';
    function validate(payment){
      if(payment.order_id!==order.id||Number(payment.amount)!==Number(order.amount)||
         payment.currency!=='INR'||!/^pay_[A-Za-z0-9]+$/.test(payment.id))
        throw new RequestError(400,'Payment mismatch');
      return payment;
    }
    let payment, canRetry=false;
    if(input.action==='verify'){
      if(input.orderId!==order.id||!/^pay_[A-Za-z0-9]+$/.test(input.paymentId||'')||
         !verifyHmac(order.id+'|'+input.paymentId,input.signature,env.RAZORPAY_TEST_KEY_SECRET))
        throw new RequestError(400,'Invalid checkout signature');
      payment=validate(await gateway.payments.fetch(input.paymentId));
      if(payment.id!==input.paymentId)throw new RequestError(400,'Payment reference mismatch');
    }else{
      const list=await gateway.orders.fetchPayments(order.id);
      canRetry=Array.isArray(list.items)&&list.items.every(p=>p.status==='failed');
      payment=(list.items||[]).find(p=>p.status==='captured');
      if(payment)validate(payment);
      else if(list.items?.length && list.items.every(p=>p.status==='failed'))
        return res.json({state:'failed',purpose,canRetry:true,orderId:order.id,amount:Number(order.amount),key:env.RAZORPAY_TEST_KEY_ID});
    }
    if(payment?.status==='captured')return res.json({state:'confirmed',purpose,orderId:order.id,reference:payment.id,acknowledgement:'TEST-'+order.id,amount:Number(order.amount),currency:'INR',paymentMethod:payment.method,paidAt:payment.created_at});
    return res.json({state:payment?.status==='failed'?'failed':'pending',purpose,canRetry:canRetry||payment?.status==='failed',orderId:order.id,amount:Number(order.amount),currency:'INR',key:env.RAZORPAY_TEST_KEY_ID});
  }catch(error){
    return res.status(error instanceof RequestError?error.status:503).json({state:'unverified'});
  }
}
