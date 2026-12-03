import Razorpay from 'razorpay';
import crypto from 'node:crypto';

export function testSettings(env = process.env) {
  if (env.VERCEL_ENV === 'production' || env.DONATION_MODE !== 'test' ||
      !env.RAZORPAY_TEST_KEY_ID?.startsWith('rzp_test_') || !env.RAZORPAY_TEST_KEY_SECRET ||
      !env.RAZORPAY_TEST_WEBHOOK_SECRET || !env.DONATION_REDIS_URL?.startsWith('https://') ||
      !env.DONATION_REDIS_TOKEN || !env.DONATION_TEST_ORIGIN?.startsWith('https://')) return null;
  return env;
}

export class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function verifyHmac(bytes, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const expected = crypto.createHmac('sha256', secret).update(bytes).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(signature,'hex'));
}
export function services(env) {
  const gateway = new Razorpay({key_id:env.RAZORPAY_TEST_KEY_ID,key_secret:env.RAZORPAY_TEST_KEY_SECRET});
  async function command(...args) {
    const response = await fetch(env.DONATION_REDIS_URL, {
      method:'POST', headers:{Authorization:'Bearer '+env.DONATION_REDIS_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify(args), signal:AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('Test storage unavailable');
    const data = await response.json();
    if (data.error) throw new Error('Test storage error');
    return data.result;
  }
  return {gateway,command};
}
const prefix = 'temple:test:';
function attemptKey(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) throw new RequestError(400,'Invalid attempt');
  return prefix+crypto.createHash('sha256').update(token).digest('hex');
}
export async function getAttempt(token, service) {
  const raw = await service.command('GET',attemptKey(token));
  if (!raw) throw new RequestError(404,'Unknown attempt');
  return JSON.parse(raw);
}
export async function createOrder(input, service) {
  const key=attemptKey(input.token);
  if (!Number.isSafeInteger(input.amount) || input.amount < 100 || input.amount > 10000000 ||
      input.currency !== 'INR' || input.domestic !== true || input.consent !== true)
    throw new RequestError(400,'Invalid test amount, source or consent');
  const record = {amount:input.amount,currency:'INR',state:'verifying'};
  const reserved=await service.command('SET',key,JSON.stringify(record),'NX','EX',604800);
  if (!reserved) {
    const prior=await getAttempt(input.token,service);
    if (prior.amount!==record.amount) throw new RequestError(409,'Amount differs from existing attempt');
    return prior;
  }
  // A timeout may follow successful order creation. Keep the reservation and never create another order for it.
  const order = await service.gateway.orders.create({amount:record.amount,currency:'INR',receipt:key.slice(-40)});
  if (!/^order_[a-zA-Z0-9]+$/.test(order.id) || Number(order.amount)!==record.amount || order.currency!=='INR')
    throw new Error('Unexpected order response');
  const ready={...record,state:'pending',orderId:order.id};
  await service.command('SET',prefix+order.id,key,'EX',604800);
  await service.command('SET',key,JSON.stringify(ready),'EX',604800);
  return ready;
}
export async function confirm(record, paymentId, service) {
  if (!record.orderId || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new RequestError(400,'Invalid reference');
  const payment=await service.gateway.payments.fetch(paymentId);
  if (payment.id!==paymentId || payment.order_id!==record.orderId || Number(payment.amount)!==record.amount ||
      payment.currency!=='INR') throw new RequestError(400,'Payment mismatch');
  const receiptKey=prefix+'receipt:'+record.orderId;
  if (payment.status==='captured') {
    const ack={state:'confirmed',reference:payment.id,acknowledgement:'TEST-'+record.orderId,amount:record.amount,currency:'INR'};
    await service.command('SET',receiptKey,JSON.stringify(ack),'NX','EX',604800);
  }
  const stored=await service.command('GET',receiptKey);
  return stored?JSON.parse(stored):{state:payment.status==='failed'?'failed':'pending'};
}
export async function status(record,service){
  if (!record.orderId) return {state:'verifying'};
  const ack=await service.command('GET',prefix+'receipt:'+record.orderId);
  if (ack) return JSON.parse(ack);
  const result=await service.gateway.orders.fetchPayments(record.orderId);
  const payment=result.items?.find(p=>p.status==='captured');
  if (payment) return confirm(record,payment.id,service);
  return {...record,state:result.items?.length && result.items.every(p=>p.status==='failed')?'failed':'pending'};
}
export async function webhook(bytes, signature, env, service){
  if (!verifyHmac(bytes,signature,env.RAZORPAY_TEST_WEBHOOK_SECRET)) throw new RequestError(401,'Invalid signature');
  const event=JSON.parse(bytes.toString());
  if (event.event!=='payment.captured') return;
  const payment=event.payload?.payment?.entity;
  if (!payment || !/^order_[A-Za-z0-9]+$/.test(payment.order_id)) throw new RequestError(400,'Invalid order');
  const key=await service.command('GET',prefix+payment.order_id);
  if (!key) {
    const order=await service.gateway.orders.fetch(payment.order_id);
    // Another integration can use this test account. Retry only donations marked by our receipt format.
    if (/^[a-f0-9]{40}$/.test(order.receipt)) throw new RequestError(503,'Order registration pending');
    return;
  }
  const raw=await service.command('GET',key);
  if (!raw) throw new RequestError(503,'Order registration pending');
  const record=JSON.parse(raw);
  if (record.orderId!==payment.order_id) throw new RequestError(503,'Order registration pending');
  await confirm(record,payment.id,service);
}
