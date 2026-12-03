import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { resetLearnData } from '../lib/signs/reset-data.js';

test('Learn reset previews then deletes only snapshotted Learn records, preserving other data and new recordings',async t=>{
 const mongo=await MongoMemoryServer.create();t.after(()=>mongo.stop());
 const connection=await mongoose.createConnection(mongo.getUri()).asPromise();t.after(()=>connection.close());
 const db=connection.db,collection=db.collection('signcontributions');
 await collection.insertMany(['private','pending','approved','rejected'].map(status=>({status,meaning:'Fixture'})));
 const protectedCollections=['accounts','accountsessions','emailcodes','matches','coinpots'];
 for(const name of protectedCollections)await db.collection(name).insertOne({marker:'preserve'});
 const preview=await resetLearnData(db);assert.equal(preview.dryRun,true);assert.equal(preview.deleted,0);assert.equal(await collection.countDocuments(),4);
 // Simulate a new take arriving immediately after the maintenance snapshot.
 const proxy={collection(name){assert.equal(name,'signcontributions');return {aggregate:p=>collection.aggregate(p),countDocuments:()=>collection.countDocuments(),deleteMany:filter=>collection.deleteMany(filter),find(){return {async toArray(){const ids=await collection.find({},{projection:{_id:1}}).toArray();await collection.insertOne({status:'private',meaning:'New take'});return ids;}};}};}};
 const reset=await resetLearnData(proxy,{apply:true});assert.equal(reset.deleted,4);assert.equal(reset.remaining,1);assert.equal((await collection.findOne({})).meaning,'New take');
 for(const name of protectedCollections)assert.equal(await db.collection(name).countDocuments({marker:'preserve'}),1);
 const final=await resetLearnData(db,{apply:true});assert.equal(final.deleted,1);assert.equal(final.remaining,0);
});
