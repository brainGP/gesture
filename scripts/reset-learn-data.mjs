import 'dotenv/config';
import mongoose from 'mongoose';
import { resetLearnData } from '../lib/signs/reset-data.js';

const apply=process.argv.includes('--apply');
let connection;
try{
  if(!process.env.MONGODB_URI)throw new Error('MISSING_CONFIG');
  connection=await mongoose.createConnection(process.env.MONGODB_URI,{serverSelectionTimeoutMS:15000,connectTimeoutMS:15000}).asPromise();
  const usersBefore=await connection.db.collection('accounts').countDocuments();
  const result=await resetLearnData(connection.db,{apply});
  const usersAfter=await connection.db.collection('accounts').countDocuments();
  console.log(JSON.stringify({...result,usersBefore,usersAfter}));
}catch(error){
  // Never print a URI, credentials, labels or raw database error.
  console.error(JSON.stringify({ok:false,code:error.codeName||error.code||error.name,message:'Could not reset Learn data. Check the configured database connection.'}));
  process.exitCode=1;
}finally{await connection?.close();}
