import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash,randomInt } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { io } from 'socket.io-client';

test('two instances share games, transactionally settle coins and resume after instance loss', {timeout:180000},async t=>{
 const replica=await MongoMemoryReplSet.create({replSet:{count:1}});t.after(()=>replica.stop());
 const db=await mongoose.createConnection(replica.getUri()).asPromise();t.after(()=>db.close());
 const ids=[new mongoose.Types.ObjectId(),new mongoose.Types.ObjectId(),new mongoose.Types.ObjectId()],tokens=['shared-alice','shared-bob','shared-other'];
 await db.collection('accounts').insertMany(ids.map((_id,i)=>({_id,email:`shared${i}@example.test`,displayName:['Alice','Bob','Other'][i],coins:0,wins:0,losses:0,rating:1000})));
 await db.collection('accountsessions').insertMany(ids.map((accountId,i)=>({accountId,tokenHash:createHash('sha256').update(tokens[i]).digest('hex'),expiresAt:new Date(Date.now()+600000)})));
 const origin='http://localhost:3000',cron='shared-cron-secret-at-least-32-characters';
 const start=async()=>{
  const port=randomInt(41000,57000),url=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',REALTIME_MODE:'mongo',PORT:String(port),APP_ORIGIN:origin,MONGODB_URI:replica.getUri(),AUTH_SECRET:'shared-auth-secret-at-least-32-characters',CRON_SECRET:cron},stdio:['ignore','pipe','pipe']});
  t.after(async()=>{if(child.exitCode!==null||child.signalCode)return;await new Promise(resolve=>{const timer=setTimeout(()=>{child.kill('SIGKILL');resolve();},1500);child.once('exit',()=>{clearTimeout(timer);resolve();});child.kill('SIGTERM');});});
  await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(new Error('Shared server startup timeout: '+output)),30000);child.stdout.on('data',c=>{output+=c;if(output.includes('coin wallet ready')){clearTimeout(timer);resolve();}});child.stderr.on('data',c=>{output+=c;});child.once('exit',()=>{clearTimeout(timer);reject(new Error('Shared server exited: '+output));});});
  return {url,child};
 };
 const event=(socket,name,predicate=()=>true,timeout=12000)=>new Promise((resolve,reject)=>{
  const handler=data=>{if(predicate(data)){clearTimeout(timer);socket.off(name,handler);resolve(data);}};
  const timer=setTimeout(()=>{socket.off(name,handler);reject(new Error('Missing '+name));},timeout);socket.on(name,handler);
 });
 const connect=async(server,index,namespace='')=>{
  const socket=io(server.url+namespace,{path:'/api/realtime/socket.io',transports:['websocket'],reconnection:false,autoConnect:false,extraHeaders:{origin,...(index==null?{}:{cookie:`hand_session=${tokens[index]}`})}});t.after(()=>socket.close());
  await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);socket.connect();});
  if(!namespace){const timer=setInterval(()=>socket.connected&&socket.emit('room:heartbeat'),10000);t.after(()=>clearInterval(timer));}
  return socket;
 };
 const request=(socket,name,data={})=>new Promise((resolve,reject)=>socket.timeout(8000).emit(name,data,(error,result)=>error?reject(error):result?.error?reject(new Error(result.error)):resolve(result)));
 const [a,b]=await Promise.all([start(),start()]);const [alice,bob]=await Promise.all([connect(a,0),connect(b,1)]);
 const created=event(alice,'room:joined');alice.emit('room:create',{name:'Alice',game:'rps',bestOf:3,coinBet:25});const room=await created;
 const bobJoined=event(bob,'room:joined'),firstSnapshot=event(alice,'room:update',r=>r.players.length===2);bob.emit('room:join',{name:'Bob',code:room.code});const bobSession=await bobJoined;
 const snapshot=await firstSnapshot;assert.ok(!JSON.stringify(snapshot).includes(room.playerKey));assert.ok(!JSON.stringify(snapshot).includes(bobSession.playerKey));
 const started=event(bob,'match:started'),countdown=event(bob,'match:countdown');bob.emit('stake:accept',true);alice.emit('room:ready',true);bob.emit('room:ready',true);await countdown;
 const c=await start();assert.equal((await db.collection('coinpots').findOne({state:'held'})).runtime,'shared','Another instance must not refund an active pot.');
 const intruder=await connect(c,2),denied=event(intruder,'app:error');intruder.emit('room:join',{name:'Other',code:room.code,playerKey:room.playerKey});assert.match((await denied).message,/account/);
 await started;
 const firstResult=event(bob,'round:result'),nextRound=event(bob,'match:started',r=>r.round===2);
 const hidden=event(bob,'room:update',r=>r.status==='playing'&&r.players.some(p=>p.hasPlayed));alice.emit('round:move','rock');const masked=await hidden;assert.equal(masked.moves,undefined);assert.equal(masked.roundResults.length,0);
 bob.emit('round:move','scissors');assert.equal((await firstResult).round,1);
 a.child.kill('SIGKILL');await event(alice,'disconnect');
 const resumed=await connect(c,0),rejoined=event(resumed,'room:joined'),restored=event(resumed,'room:update');resumed.emit('room:join',{name:'Alice',code:room.code,playerKey:room.playerKey});await rejoined;assert.equal((await restored).roundResults.length,1);
 await nextRound;
 const finished=event(bob,'match:finished');resumed.emit('round:move','paper');bob.emit('round:move','rock');assert.equal((await finished).winnerName,'Alice');
 const balances=await db.collection('accounts').find({_id:{$in:ids.slice(0,2)}}).toArray();assert.equal(balances.find(p=>p._id.equals(ids[0])).coins,125);assert.equal(balances.find(p=>p._id.equals(ids[1])).coins,75);
 assert.equal(await db.collection('matches').countDocuments({roomCode:room.code}),1);assert.equal((await db.collection('accounts').findOne({_id:ids[0]})).wins,1);
 assert.equal((await fetch(c.url+'/api/maintenance')).status,401);
 assert.equal((await fetch(c.url+'/api/maintenance',{headers:{authorization:`Bearer ${cron}`}})).status,200);assert.equal(await db.collection('matches').countDocuments({roomCode:room.code}),1);

 const [chatAlice,chatBob]=await Promise.all([connect(c,0,'/conversation'),connect(b,1,'/conversation')]);
 const chat=await request(chatAlice,'conversation:create');const membership=await request(chatBob,'conversation:join',{code:chat.room.code});
 const message=event(chatBob,'conversation:message');await request(chatAlice,'conversation:message',{text:'Across instances'});assert.equal((await message).text,'Across instances');
 b.child.kill('SIGKILL');await event(chatBob,'disconnect');
 const chatResumed=await connect(c,1,'/conversation');assert.equal((await request(chatResumed,'conversation:join',{code:chat.room.code,memberKey:membership.memberKey})).room.members.length,2);
 const reply=event(chatAlice,'conversation:message');await request(chatResumed,'conversation:message',{text:'Reconnected'});assert.equal((await reply).text,'Reconnected');
 const noAuth=io(c.url+'/conversation',{path:'/api/realtime/socket.io',transports:['websocket'],reconnection:false,extraHeaders:{origin}});t.after(()=>noAuth.close());assert.match((await event(noAuth,'connect_error')).message,/бүртгэл/);

 const newCreated=event(resumed,'room:joined');resumed.emit('room:create',{name:'Alice',game:'rps',coinBet:10});const abandoned=await newCreated;
 const newBob=await connect(c,1),newJoined=event(newBob,'room:joined');newBob.emit('room:join',{name:'Bob',code:abandoned.code});await newJoined;
 const acceptedAgain=event(newBob,'room:update',r=>r.players.every(p=>p.accepted));newBob.emit('stake:accept',true);await acceptedAgain;const heldCountdown=event(newBob,'match:countdown');resumed.emit('room:ready',true);newBob.emit('room:ready',true);await heldCountdown;
 const cGone=event(resumed,'disconnect');c.child.kill('SIGKILL');await cGone;
 const abandonedDoc=await db.collection('handplay_rooms').findOne({_id:'game:'+abandoned.code});
 await db.collection('handplay_rooms').updateOne({_id:abandonedDoc._id},{$set:{'data.status':'playing','data.tickAt':null,'data.deadline':Date.now()-1000,'data.players':abandonedDoc.data.players.map(p=>({...p,socketId:null,lastSeenAt:Date.now()-100000,disconnectUntil:Date.now()-1000})),nextAt:Date.now()-1000}});
 const d=await start();assert.equal((await db.collection('coinpots').findOne({_id:abandonedDoc.data.potId})).state,'held');
 assert.equal((await fetch(d.url+'/api/maintenance',{headers:{authorization:`Bearer ${cron}`}})).status,200);
 assert.equal((await db.collection('coinpots').findOne({_id:abandonedDoc.data.potId})).state,'refunded');
 assert.equal((await db.collection('accounts').findOne({_id:ids[0]})).coins,125);assert.equal((await db.collection('accounts').findOne({_id:ids[1]})).coins,75);
 assert.equal((await db.collection('accounts').findOne({_id:ids[0]})).wins,1,'Refunded abandoned matches must not increment wins.');
});
