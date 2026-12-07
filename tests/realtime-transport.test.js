import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomInt} from 'node:crypto';
import mongoose from 'mongoose';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import {io} from 'socket.io-client';
import {requestGameRoom} from '../lib/game-connection.js';

test('native Vercel entrypoint supports slashless and legacy sockets, bot and code-based multiplayer', {timeout:180000},async t=>{
  const repl=await MongoMemoryReplSet.create({replSet:{count:1}});t.after(()=>repl.stop());
  const db=await mongoose.createConnection(repl.getUri()).asPromise();t.after(()=>db.close());
  const origin='https://phone-fixture.example.test';
  const start=async(uri=repl.getUri())=>{
    const port=randomInt(41000,57000),url=`http://127.0.0.1:${port}`;
    const child=spawn(process.execPath,['--input-type=module','-e',"const {default:server}=await import('./api/realtime.js');server.listen(Number(process.env.PORT),'127.0.0.1',()=>console.log('native-ready'));"],{cwd:new URL('..',import.meta.url),env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',VERCEL:'1',VERCEL_ENV:'production',APP_ORIGIN:origin,PORT:String(port),MONGODB_URI:uri},stdio:['ignore','pipe','pipe']});
    t.after(async()=>{if(child.exitCode!==null||child.signalCode)return;await new Promise(resolve=>{const timer=setTimeout(()=>{child.kill('SIGKILL');resolve();},2000);child.once('exit',()=>{clearTimeout(timer);resolve();});child.kill('SIGTERM');});});
    await new Promise((resolve,reject)=>{let logs='';const timer=setTimeout(()=>reject(Error('Native startup timeout: '+logs)),30000);child.stdout.on('data',c=>{logs+=c;if(logs.includes('native-ready')){clearTimeout(timer);resolve();}});child.stderr.on('data',c=>logs+=c);child.once('exit',()=>{clearTimeout(timer);reject(Error(logs));});});
    return url;
  };
  const event=(socket,name,predicate=()=>true,timeout=15000)=>new Promise((resolve,reject)=>{
    const handler=data=>{if(predicate(data)){clearTimeout(timer);socket.off(name,handler);resolve(data);}};
    const timer=setTimeout(()=>{socket.off(name,handler);reject(Error('Missing '+name));},timeout);socket.on(name,handler);
  });
  const connect=async(url,addTrailingSlash=false,requestOrigin=origin)=>{
    const socket=io(url,{path:'/api/realtime/socket.io',addTrailingSlash,transports:['websocket'],autoConnect:false,reconnection:false,timeout:30000,extraHeaders:{origin:requestOrigin}});t.after(()=>socket.close());
    await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);socket.connect();});
    const timer=setInterval(()=>{if(socket.connected)socket.emit('room:heartbeat');},10000);t.after(()=>clearInterval(timer));return socket;
  };
  const a=await start(),b=await start();
  // The initial socket must bootstrap the native function; no health warmup.
  let host=await connect(a);const guest=await connect(b,true);
  const health=await fetch(a+'/api/realtime/health',{headers:{origin}});assert.equal(health.status,200);assert.deepEqual(await health.json(),{ok:true,database:'connected',realtime:'shared'});
  assert.equal((await fetch(a+'/api/realtime/health',{headers:{origin:'https://foreign.example.test'}})).status,403);
  await assert.rejects(connect(a,false,'https://foreign.example.test'));
  const initial=event(host,'room:update',r=>r.players.length===1);
  const session=await requestGameRoom(host,'room:create',{name:'Phone host',game:'rps',bestOf:3});await initial;
  const both=event(host,'room:update',r=>r.players.length===2);
  await requestGameRoom(guest,'room:join',{name:'Phone guest',code:session.code});const joined=await both;
  assert.equal(joined.players[1].accepted,true,'Free code join goes straight to ready.');
  const extra=await connect(b);await assert.rejects(requestGameRoom(extra,'room:join',{name:'Third',code:session.code}),/дүүрсэн/);
  let started=event(guest,'match:started',r=>r.round===1);host.emit('room:ready',true);guest.emit('room:ready',true);await started;
  const result=event(guest,'round:result'),secondRound=event(guest,'match:started',r=>r.round===2);
  const hidden=event(guest,'room:update',r=>r.status==='playing'&&r.players.some(p=>p.hasPlayed));host.emit('round:move','rock');assert.equal((await hidden).moves,undefined);
  guest.emit('round:move','scissors');await result;host.disconnect();
  host=await connect(b);const restored=event(host,'room:update',r=>r.roundResults.length===1);
  await requestGameRoom(host,'room:join',{name:'Phone host',code:session.code,playerKey:session.playerKey});await restored;await secondRound;
  const finished=event(guest,'match:finished');host.emit('round:move','paper');guest.emit('round:move','rock');assert.equal((await finished).winnerName,'Phone host');
  assert.equal(await db.collection('matches').countDocuments({roomCode:session.code}),1);

  // Both rematch and bot creation use the same native transport, with no login.
  const botLobby=event(host,'room:update',r=>r.bot===true&&r.status==='lobby');
  await requestGameRoom(host,'room:create',{name:'Phone bot',game:'count',bestOf:3,bot:true,coinBet:0});const botRoom=await botLobby;
  assert.equal(botRoom.players.length,2);assert.equal(botRoom.players[1].isBot,true);
  started=event(host,'match:started');host.emit('room:ready',true);await started;
  let botFinished=null;const remember=data=>botFinished=data;host.on('match:finished',remember);
  for(let round=0;round<12&&!botFinished;round++){
    const advance=event(host,'room:update',r=>['finished','intermission'].includes(r.status));host.emit('round:move','count-5');const snapshot=await advance;
    // Cross-instance room broadcasts may arrive after a direct committed snapshot.
    if(snapshot.status==='finished')botFinished=snapshot.result;
    if(botFinished)break;await event(host,'match:started');
  }
  host.off('match:finished',remember);assert.ok(botFinished,'Bot best-of-three reaches a result.');

  const challenge=await requestGameRoom(host,'room:create',{name:'Challenge',game:'rps',stake:'buy coffee'});
  const challengeJoined=event(guest,'room:update',r=>r.code===challenge.code&&r.players.length===2);
  await requestGameRoom(guest,'room:join',{name:'Guest',code:challenge.code});assert.equal((await challengeJoined).players.find(p=>p.name==='Guest').accepted,false,'Challenges still require consent.');

  const huruudah=await requestGameRoom(host,'room:create',{name:'Host',game:'huruudah'});
  const three=await connect(a),four=await connect(b);
  for(const [socket,name] of [[guest,'Guest'],[three,'Third'],[four,'Fourth']])await requestGameRoom(socket,'room:join',{name,code:huruudah.code});
  const group=event(host,'room:update',r=>r.players.length===4);host.emit('room:join',{name:'Host',code:huruudah.code,playerKey:huruudah.playerKey});assert.equal((await group).maxPlayers,4);
  await assert.rejects(requestGameRoom(extra,'room:join',{name:'Fifth',code:huruudah.code}),/дүүрсэн/);
  const groupStarted=event(host,'match:started');for(const socket of [host,guest,three,four])socket.emit('room:ready',true);await groupStarted;
  const groupFinished=event(host,'match:finished');host.emit('round:move','Эрхий');for(const socket of [guest,three,four])socket.emit('round:move','Долоовор');assert.equal((await groupFinished).winnerName,'Host');
  const unavailable=await start('');const failed=await fetch(unavailable+'/api/realtime/health',{headers:{origin}});assert.equal(failed.status,503);assert.equal((await failed.json()).code,'REALTIME_UNAVAILABLE');
});
