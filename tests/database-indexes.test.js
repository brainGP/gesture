import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {createHmac} from 'node:crypto';

test('real query plans use ranking and owner/status pagination indexes without collection scans or sorts',{timeout:45000},async t=>{
  const replica=await MongoMemoryReplSet.create({replSet:{count:1}});
  process.env.DOTENV_CONFIG_PATH='/dev/null';process.env.MONGODB_URI=replica.getUri();process.env.VERCEL='1';process.env.NODE_ENV='production';
  process.env.AUTH_SECRET='index-fixture-auth-secret-at-least-32-characters';
  const {default:server,ensureBackend}=await import('../server.js');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await mongoose.disconnect();await replica.stop();});
  await ensureBackend();const db=mongoose.connection.db,owner=new mongoose.Types.ObjectId();
  await db.collection('accounts').insertMany(Array.from({length:1000},(_,i)=>({email:`index-${i}@example.test`,displayName:`Player ${i}`,rating:i%50,wins:i%7})));
  await db.collection('signcontributions').insertMany(Array.from({length:1000},(_,i)=>({contributorId:i%2?owner:new mongoose.Types.ObjectId(),status:i%3?'private':'approved',meaning:`Sign ${i}`,samples:[]})));
  for(const [name,query,sort,expected] of [
    ['accounts',{}, {rating:-1,wins:-1,_id:1},'leaderboard_rank_v1'],
    ['signcontributions',{contributorId:owner,status:'private'},{_id:-1},'owner_sign_page_v1'],
    ['signcontributions',{status:'approved'},{_id:-1},'status_sign_page_v1']
  ]){
    const result=await db.collection(name).find(query).sort(sort).limit(20).explain('executionStats');
    const plan=JSON.stringify(result.queryPlanner.winningPlan);
    assert.match(plan,new RegExp(expected));assert.doesNotMatch(plan,/"stage":"(?:COLLSCAN|SORT)"/);
    assert.ok(result.executionStats.totalDocsExamined<=20);
    console.log(`${expected}: ${result.executionStats.nReturned} returned, ${result.executionStats.totalDocsExamined} documents examined`);
  }
  const sessions=await db.collection('accountsessions').indexes();
  assert.ok(sessions.some(i=>i.key.tokenHash===1&&i.unique));assert.ok(sessions.some(i=>i.key.expiresAt===1&&i.expireAfterSeconds===0));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url=`http://127.0.0.1:${server.address().port}`;
  const board=await fetch(url+'/api/leaderboard');assert.match(board.headers.get('cache-control'),/^public/);assert.equal((await board.json()).players.length,20);
  const guest=await fetch(url+'/api/auth/me');assert.equal(guest.status,401);assert.equal(guest.headers.get('cache-control'),'no-store');
  // Seed a synthetic OTP directly; this checks cookies without contacting Gmail.
  const email='signin@example.test',code='123456';
  await db.collection('emailcodes').insertOne({email,name:'Fixture',attempts:0,expiresAt:new Date(Date.now()+60000),codeHash:createHmac('sha256',process.env.AUTH_SECRET).update(`${email}:${code}`).digest('hex')});
  const login=await fetch(url+'/api/auth/verify-code',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,code})});
  assert.equal(login.status,200);const cookie=login.headers.get('set-cookie');
  for(const flag of ['HttpOnly','Secure','SameSite=Lax','Path=/'])assert.ok(cookie.includes(flag));
  assert.equal(login.headers.get('cache-control'),'no-store');
  const mine=await fetch(url+'/api/signs/mine',{headers:{cookie:cookie.split(';')[0]}});assert.equal(mine.status,200);assert.equal(mine.headers.get('cache-control'),'no-store');
  assert.deepEqual((await mine.json()).signs,[]);
});
