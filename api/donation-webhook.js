import {testSettings,services,RequestError,webhook} from '../server/donations.js';
import {liveSettings,liveServices,liveWebhook} from '../server/live-donations.js';
import {linkWebhook} from './donation-links.js';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const live=liveSettings();
  const env=live||testSettings();
  if (!env) return res.status(503).end();
  if (req.method!=='POST') return res.status(405).end();
  try {
    const chunks=[]; let size=0;
    for await (const chunk of req) {
      size+=chunk.length;
      if(size>65536) return res.status(413).end();
      chunks.push(Buffer.from(chunk));
    }
    if(live){const bytes=Buffer.concat(chunks),service=liveServices(live);await linkWebhook(bytes,req.headers['x-razorpay-signature'],live,service);await liveWebhook(bytes,req.headers['x-razorpay-signature'],req.headers['x-razorpay-event-id'],live,service);}
    else await webhook(Buffer.concat(chunks),req.headers['x-razorpay-signature'],env,services(env));
    return res.status(204).end();
  } catch(error) {
    return res.status(error instanceof RequestError?error.status:error instanceof SyntaxError?400:503).end();
  }
}
