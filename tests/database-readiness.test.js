import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {MongoMemoryReplSet} from 'mongodb-memory-server';

test('account API recovers from a stale serverless heartbeat without replacing the MongoClient', {timeout:45000},async t=>{
  const replica=await MongoMemoryReplSet.create({replSet:{count:1}});
  process.env.DOTENV_CONFIG_PATH='/dev/null';process.env.MONGODB_URI=replica.getUri();
  process.env.VERCEL='1';process.env.APP_ORIGIN='http://localhost:3000';
  const {default:server,ensureBackend}=await import('../server.js');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await mongoose.disconnect();await replica.stop();});
  await ensureBackend();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const connection=mongoose.connection,client=connection.getClient(),url=`http://127.0.0.1:${server.address().port}`;
  const id=new mongoose.Types.ObjectId(),token='isolated-readiness-session';
  await connection.db.collection('accounts').insertOne({_id:id,email:'readiness@example.test',displayName:'Readiness tester',coins:0,wins:0,losses:0,rating:1000});
  await connection.db.collection('accountsessions').insertOne({accountId:id,tokenHash:createHash('sha256').update(token).digest('hex'),expiresAt:new Date(Date.now()+600000)});
  const heartbeatListeners=client.listenerCount('serverHeartbeatSucceeded');
  // Test-only reproduction of a frozen function: the connection's last monitor
  // timestamp is stale, although the underlying driver can still query MongoDB.
  connection._lastHeartbeatAt=Date.now()-60000;
  assert.equal(connection.readyState,0);assert.equal((await connection.db.command({ping:1})).ok,1);
  let pings=0;const command=connection.db.command;
  t.mock.method(connection.db,'command',function(...args){if(args[0]?.ping)pings++;return command.apply(this,args);});
  const responses=await Promise.all(Array.from({length:6},(_,i)=>fetch(url+'/api/auth/me',i%2?{headers:{cookie:`hand_session=${token}`}}:{})));
  for(let i=0;i<responses.length;i++){
    assert.equal(responses[i].status,i%2?200:401,'A reachable database must not be rejected solely for a stale heartbeat.');
    const body=await responses[i].json();if(i%2)assert.equal(body.account.coins,100);else assert.equal(body.account,null);
  }
  assert.equal(connection.getClient(),client,'Reuse the existing pool; no connection storm.');
  assert.equal(pings,1,'Concurrent requests share one readiness check.');
  assert.equal(client.listenerCount('serverHeartbeatSucceeded'),heartbeatListeners);
  assert.equal((await connection.db.collection('accounts').findOne({_id:id})).coins,100,'Daily grant remains exactly once.');
});
