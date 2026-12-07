// Explicit live game diagnostic. Guest-only, no coin stakes or account data.
import {io} from 'socket.io-client';
import WebSocket from 'ws';
import {socketOptions} from '../lib/client-server.js';
import {requestGameRoom,waitForGameConnection} from '../lib/game-connection.js';
const base=process.argv[2];if(!base||new URL(base).protocol!=='https:')throw Error('Pass the HTTPS deployment URL.');
const origin=new URL(base).origin;
for(const path of ['/api/auth/me','/api/realtime/health','/api/realtime/socket.io/?EIO=4&transport=polling']){
 const response=await fetch(origin+path,{headers:{origin},signal:AbortSignal.timeout(20000)});
 console.log(JSON.stringify({http:path,status:response.status,type:response.headers.get('content-type'),body:(await response.text()).slice(0,350)}));
}
for(const socketPath of ['/api/realtime/socket.io/','/api/realtime/socket.io'])await new Promise(resolve=>{
 const ws=new WebSocket(origin.replace('https:','wss:')+socketPath+'?EIO=4&transport=websocket',{headers:{origin},handshakeTimeout:20000});
 ws.on('message',data=>{console.log(JSON.stringify({websocket:'opened',packet:String(data).slice(0,180)}));ws.close();resolve();});
 ws.on('unexpected-response',(_,res)=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>{console.log(JSON.stringify({websocket:'rejected',path:socketPath,status:res.statusCode,location:res.headers.location,body:body.slice(0,600)}));ws.terminate();resolve();});});
 ws.on('error',e=>{console.log(JSON.stringify({websocket:'error',message:e.message}));resolve();});
});
const socket=io(origin,{...socketOptions(),path:'/api/realtime/socket.io',extraHeaders:{origin},reconnection:false,autoConnect:false});
await new Promise(resolve=>{socket.on('connect',()=>{console.log(JSON.stringify({socketIO:'connected'}));socket.close();resolve();});socket.on('connect_error',error=>{console.log(JSON.stringify({socketIO:'error',message:error.message,description:error.description?.message}));socket.close();process.exitCode=1;resolve();});socket.connect();});
if(process.argv.includes('--play')&&!process.exitCode){
 const clients=[],latest=new Map();
 const connect=async()=>{
  const s=io(origin,{...socketOptions(),path:'/api/realtime/socket.io',extraHeaders:{origin},autoConnect:false});clients.push(s);
  s.on('room:update',room=>latest.set(s,room));await waitForGameConnection(s);return s;
 };
 const state=(s,predicate,timeout=20000)=>new Promise((resolve,reject)=>{
  if(predicate(latest.get(s)))return resolve(latest.get(s));
  const handler=r=>{if(predicate(r)){clearTimeout(timer);s.off('room:update',handler);resolve(r);}};
  const timer=setTimeout(()=>{s.off('room:update',handler);reject(Error('Live room state timed out.'));},timeout);s.on('room:update',handler);
 });
 const timer=setInterval(()=>clients.forEach(s=>{if(s.connected)s.emit('room:heartbeat');}),10000);
 try{
  const a=await connect(),b=await connect();
  const bot=await requestGameRoom(a,'room:create',{name:'Connection check',game:'count',bot:true,bestOf:1,coinBet:0});
  await state(a,r=>r?.code===bot.code&&r.status==='lobby');a.emit('room:ready',true);
  for(let round=0;round<12;round++){
   const playing=await state(a,r=>r?.code===bot.code&&['playing','finished'].includes(r.status));if(playing.status==='finished')break;
   a.emit('round:move','count-5');const end=await state(a,r=>r?.code===bot.code&&['intermission','finished'].includes(r.status));if(end.status==='finished')break;
  }
  if(latest.get(a)?.status!=='finished')throw Error('Live bot match did not finish.');
  console.log(JSON.stringify({live:'bot match passed',coinBet:0}));
  const room=await requestGameRoom(a,'room:create',{name:'Connection host',game:'rps',bestOf:1,coinBet:0});
  await requestGameRoom(b,'room:join',{name:'Connection guest',code:room.code});
  const joined=await state(b,r=>r?.code===room.code&&r.players.length===2);if(!joined.players.every(p=>p.accepted))throw Error('Free room needs an unexpected challenge acceptance.');
  a.emit('room:ready',true);b.emit('room:ready',true);
  await Promise.all([state(a,r=>r?.code===room.code&&r.status==='playing'),state(b,r=>r?.code===room.code&&r.status==='playing')]);
  a.emit('round:move','rock');b.emit('round:move','scissors');
  const result=await state(b,r=>r?.code===room.code&&r.status==='finished');if(result.winnerName!=='Connection host')throw Error('Unexpected live match result.');
  console.log(JSON.stringify({live:'two independent clients joined by code and completed a match',coinBet:0}));
 }catch(error){console.error('Live play failed:',error.message);process.exitCode=1;}
 finally{clearInterval(timer);for(const s of clients){if(s.connected)s.emit('room:leave');s.close();}}
}
