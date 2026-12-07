import {MongoClient} from 'mongodb';

// Only the commands used by the existing payment ledger are supported.
// The live financial ledger has no expiry. Only transient rate counters expire.
let pool;
export function mongoStorage(uri){
 if(!pool||pool.uri!==uri){
  const client=new MongoClient(uri,{maxPoolSize:5,minPoolSize:0,serverSelectionTimeoutMS:5000,connectTimeoutMS:5000,socketTimeoutMS:10000,tls:true,retryWrites:true,w:'majority'});
  const ready=client.connect().then(async()=>{
   const db=client.db('temple_donations');
   const records=db.collection('ledger_records'),index=db.collection('ledger_index');
   await records.createIndex({expiresAt:1},{expireAfterSeconds:0});
   await index.createIndex({namespace:1,score:1});
   return {client,records,index};
  }).catch(async error=>{if(pool?.client===client)pool=undefined;await client.close().catch(()=>{});throw error;});
  pool={uri,client,ready};
 }
 return async function command(op,...a){
  const {client,records,index}=await pool.ready;
  if(op==='PING'){await client.db('temple_donations').command({ping:1});return 'PONG';}
  if(op==='GET'){
   const row=await records.findOne({_id:a[0]});
   return row&&(!row.expiresAt||row.expiresAt>new Date())?row.value:null;
  }
  if(op==='SET'){
   const [id,value,...flags]=a;
   if(flags.includes('NX')){
    try{await records.insertOne({_id:id,value});return 'OK';}catch(e){if(e.code===11000)return null;throw e;}
   }
   if(flags.length)throw Error('Unsupported SET options');
   await records.updateOne({_id:id},{$set:{value}},{upsert:true});return 'OK';
  }
  async function putIndex(namespace,score,member,session){
   return index.updateOne({_id:namespace+':'+member},{$set:{namespace,score:Number(score),member}},{upsert:true,...(session?{session}:{})});
  }
  if(op==='ZADD'){await putIndex(...a);return 1;}
  if(op==='EVAL'){
   const [script,n,...args]=a;
   if(n===1&&script.includes("redis.call('INCR'")){
    const id=args[0],expiresAt=new Date(Date.now()+120000);
    const row=await records.findOneAndUpdate({_id:id},{$inc:{value:1},$setOnInsert:{expiresAt}},{upsert:true,returnDocument:'after'});
    return row.value;
   }
   if(n===3&&script.includes("redis.call('ZADD'")){
    const [id,captured,outbox,value,score,member]=args;
    const session=client.startSession();
    try{
     return await session.withTransaction(async()=>{
      const old=await records.findOne({_id:id},{session});
      if(old)return old.value;
      await records.insertOne({_id:id,value},{session});
      await putIndex(captured,score,member,session);
      await putIndex(outbox,score,member,session);
      return value;
     },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'}});
    }catch(e){
     if(e.code===11000){const old=await records.findOne({_id:id});if(old)return old.value;}
     throw e;
    }finally{await session.endSession();}
   }
  }
  throw Error('Unsupported ledger operation');
 };
}
