import {testSettings,services,RequestError,webhook} from '../server/donations.js';
export const config={api:{bodyParser:false}};
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const env=testSettings();
  if (!env) return res.status(503).end();
  if (req.method!=='POST') return res.status(405).end();
  try {
    const chunks=[]; let size=0;
    for await (const chunk of req) {
      size+=chunk.length;
      if(size>65536) return res.status(413).end();
      chunks.push(Buffer.from(chunk));
    }
    await webhook(Buffer.concat(chunks),req.headers['x-razorpay-signature'],env,services(env));
    return res.status(204).end();
  } catch(error) {
    return res.status(error instanceof RequestError?error.status:error instanceof SyntaxError?400:503).end();
  }
}
