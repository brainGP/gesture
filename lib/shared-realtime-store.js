import { createHash } from 'node:crypto';

export function createSharedRealtimeStore(connection,io){
  const rooms=connection.db.collection('handplay_rooms'),rates=connection.db.collection('handplay_rates');
  return {
    rooms,
    async init(){
      await Promise.all([rooms.createIndex({nextAt:1}),rooms.createIndex({expiresAt:1},{expireAfterSeconds:0}),rates.createIndex({expiresAt:1},{expireAfterSeconds:0})]);
    },
    async rate(scope,key,limit,windowMs){
      const now=Date.now(),bucket=Math.floor(now/windowMs);
      const _id=createHash('sha256').update(`${scope}:${key}:${bucket}`).digest('hex');
      const counter=await rates.findOneAndUpdate({_id},{$inc:{count:1},$setOnInsert:{expiresAt:new Date((bucket+2)*windowMs)}},{upsert:true,returnDocument:'after'});
      return counter.count<=limit;
    },
    async create(kind,data){
      await rooms.insertOne({_id:`${kind}:${data.code}`,kind,data,nextAt:data.nextAt??null,...(data.expiresAt?{expiresAt:new Date(data.expiresAt)}:{})});
    },
    async run(kind,code,work,afterCommit){
      let result,effects=[];
      await connection.transaction(async session=>{
        effects=[];
        const doc=await rooms.findOne({_id:`${kind}:${code}`},{session});
        if(!doc)throw new Error('Өрөө олдсонгүй. Кодоо шалгана уу.');
        const emit=(target,event,data,namespace='/')=>effects.push({target,event,data,namespace});
        result=await work(doc.data,session,emit);
        if(doc.data.remove)await rooms.deleteOne({_id:doc._id},{session});
        else await rooms.replaceOne({_id:doc._id},{...doc,data:doc.data,nextAt:doc.data.nextAt??null,...(doc.data.expiresAt?{expiresAt:new Date(doc.data.expiresAt)}:{})},{session});
      });
      // Broadcast only committed transitions. The document snapshot is the source
      // of truth if a transport closes before an event reaches its recipient.
      await afterCommit?.(result);
      for(const e of effects)io.of(e.namespace).to(e.target).emit(e.event,e.data);
      return result;
    }
  };
}
