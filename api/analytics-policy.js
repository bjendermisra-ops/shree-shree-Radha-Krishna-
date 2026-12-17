// Only a coarse country eligibility boolean, no identifier or location is persisted.
export default function handler(req,res){
  res.setHeader('Cache-Control','no-store, max-age=0');
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Allow-Origin','https://bjendermisra-ops.github.io');
  if(req.method!=='GET')return res.status(405).json({basic:false});
  // Default to limited cookieless measurement in India only; new regions require review.
  // Never interpret a browser locale or VPN as consent. Missing geography fails closed.
  const approved=new Set((process.env.TEMPLE_BASIC_ANALYTICS_COUNTRIES||'IN').split(',').map(x=>x.trim().toUpperCase()).filter(x=>/^[A-Z]{2}$/.test(x)));
  const country=typeof req.headers['x-vercel-ip-country']==='string'?req.headers['x-vercel-ip-country'].toUpperCase():'';
  const blocked=req.headers['sec-gpc']==='1'||req.headers.dnt==='1';
  return res.status(200).json({basic:!!country&&!blocked&&approved.has(country)});
}
