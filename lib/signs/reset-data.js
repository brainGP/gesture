// Explicit maintenance operation: this is the only collection Learn persists to.
// No dropDatabase/dropCollection and no account/game/wallet/session mutations.
export async function resetLearnData(db,{apply=false}={}){
  const collection=db.collection('signcontributions');
  const summary=await collection.aggregate([{$group:{_id:{$ifNull:['$status','legacy']},count:{$sum:1}}}]).toArray();
  const before=Object.fromEntries(summary.map(row=>[String(row._id),row.count]));
  if(!apply)return {collection:'signcontributions',before,deleted:0,dryRun:true};
  // Snapshot IDs: records added after the reset begins are not accidentally erased.
  const ids=await collection.find({},{projection:{_id:1}}).toArray();
  let deleted=0;
  for(let start=0;start<ids.length;start+=500){
    const result=await collection.deleteMany({_id:{$in:ids.slice(start,start+500).map(row=>row._id)}});
    deleted+=result.deletedCount;
  }
  return {collection:'signcontributions',before,deleted,remaining:await collection.countDocuments(),dryRun:false};
}
