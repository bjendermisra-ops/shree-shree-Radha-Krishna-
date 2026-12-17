// Read-only provider diagnostics. Never expose response bodies or credentials.
function classify(status,description=''){
 if(status===401||status===400&&/authentication failed|invalid (?:api )?key|invalid credentials/i.test(description))return 'authentication_failed';
 if(status===403)return 'forbidden';
 if(status===429)return 'rate_limited';
 if(status>=500)return 'upstream_unavailable';
 if(status>=400)return 'request_rejected';
 return 'unexpected_response';
}
async function check(e,path,request){
 try{
  const response=await request('https://api.razorpay.com/v1/'+path,{method:'GET',headers:{Authorization:'Basic '+Buffer.from(e.RAZORPAY_LIVE_KEY_ID+':'+e.RAZORPAY_LIVE_KEY_SECRET).toString('base64'),Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(response.ok){await response.body?.cancel().catch(()=>{});return 'connected';}
  let description='';
  if(response.status===400){try{const data=await response.json();description=typeof data?.error?.description==='string'?data.error.description:'';}catch{}}
  else await response.body?.cancel().catch(()=>{});
  return classify(response.status,description);
 }catch(err){return err?.name==='TimeoutError'||err?.name==='AbortError'?'timeout':'network_error';}
}
export async function checkLiveProvider(e,request=fetch){
 if(!e.RAZORPAY_LIVE_KEY_ID?.startsWith('rzp_live_')||!e.RAZORPAY_LIVE_KEY_SECRET)return {provider:'not_configured',providerReason:'missing_credentials'};
 const [orders,links]=await Promise.all([check(e,'orders?count=1',request),check(e,'payment_links?count=1',request)]);
 const reason=orders!=='connected'?orders:links;
 return {provider:reason==='connected'?'connected':'unavailable',providerReason:reason};
}
