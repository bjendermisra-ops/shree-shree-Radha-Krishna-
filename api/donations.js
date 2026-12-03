import {testSettings,services,RequestError,createOrder,getAttempt,confirm,status,verifyHmac} from '../server/donations.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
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
