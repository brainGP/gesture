import { randomInt,randomUUID } from 'node:crypto';
import { beats,cleanName,cleanStake,fingerNames,isCashStake,isValidGame,isValidMove } from './game-rules.js';

const presenceMs=45000,graceMs=25000;
const connected=(p,now=Date.now())=>Boolean(p.isBot||(p.socketId&&now-p.lastSeenAt<presenceMs));
const active=room=>room.players.filter(p=>!p.eliminated&&connected(p));
const capacity=r=>r.bot||r.coinBet>0||r.game!=='huruudah'?2:4;
const publicScores=r=>Object.fromEntries(r.players.map((p,index)=>[`player-${index}`,r.scores[p.key]||0]));
export function sharedPublicRoom(r){
  return {code:r.code,game:r.game,stake:r.stake,status:r.status,countdown:r.status==='countdown'?r.countdown:null,round:r.round,bestOf:r.bestOf,bot:r.bot,coinBet:r.coinBet,pot:r.coinBet*2,winnerName:r.winnerName,result:r.result||null,scores:publicScores(r),maxPlayers:capacity(r),roundResults:r.roundResults,players:r.players.map(p=>({name:p.name,isBot:Boolean(p.isBot),score:r.scores[p.key]||0,ready:p.ready,accepted:p.accepted,connected:connected(p),eliminated:p.eliminated,hasPlayed:r.status==='playing'&&Object.hasOwn(r.moves,p.key)}))};
}

export function installSharedGames({io,store,Account,Match,wallet,authenticate}){
  const notify=(socket,error)=>socket.emit('app:error',{message:error?.name==='Error'&&!error.code?error.message:'Тоглолтын хүсэлт амжилтгүй. Дахин оролдоно уу.'});
  const broadcast=(r,emit)=>{const data=sharedPublicRoom(r);r.players.forEach((p,myIndex)=>{if(p.socketId)emit(p.socketId,'room:update',{...data,myIndex});});};
  function nextAt(r){
    if(r.status==='finished'){r.nextAt=null;return;}
    const times=[r.tickAt,r.deadline,r.botAt,r.status==='lobby'?r.lastActivity+1800000:null,...r.players.filter(p=>!p.isBot&&!p.eliminated).map(p=>p.socketId?p.lastSeenAt+presenceMs:p.disconnectUntil)].filter(Number.isFinite);
    r.nextAt=times.length?Math.min(...times):null;
  }
  async function finish(r,winnerKey,reason,session,emit){
    if(r.status==='finished')return;
    if(reason==='draw')winnerKey=null;
    const winner=r.players.find(p=>p.key===winnerKey);
    if(r.potId)await wallet.settlePot(r.potId,reason==='draw'?null:winner?.accountId,session);
    const record={matchKey:r.matchId,roomCode:r.code,game:r.game,bestOf:r.bestOf,stake:r.stake,coinBet:r.coinBet,potId:r.potId,winnerName:winner?.name||(reason==='draw'?'Тэнцлээ':'Тоглолт дууслаа'),players:r.players.map(p=>({name:p.name,accountId:p.accountId,result:p.key===winnerKey?'winner':reason==='draw'?'draw':'lost'})),rounds:r.history};
    await Match.create([record],{session});
    if(!r.bot)for(const p of r.players)if(p.accountId){
      const win=p.key===winnerKey,draw=reason==='draw';
      await Account.updateOne({_id:p.accountId},[{$set:{wins:{$add:[{$ifNull:['$wins',0]},win?1:0]},losses:{$add:[{$ifNull:['$losses',0]},win||draw?0:1]},rating:{$max:[0,{$add:[{$ifNull:['$rating',1000]},win?20:draw?0:-8]}]}}}],{session});
    }
    r.status='finished';r.winnerName=record.winnerName;r.tickAt=null;r.deadline=null;r.botAt=null;r.nextAt=null;r.expiresAt=Date.now()+3600000;
    r.result={coinBet:r.coinBet,pot:r.coinBet*r.players.length,winnerName:r.winnerName,reason,stake:r.stake,game:r.game,scores:publicScores(r)};
    emit(r.code,'match:finished',r.result);broadcast(r,emit);
  }
  function countdown(r,emit,at=Date.now()){
    r.status='countdown';r.countdown=3;r.tickAt=at+1000;r.deadline=null;r.botAt=null;
    emit(r.code,'match:countdown',{count:3,round:r.round});broadcast(r,emit);
  }
  async function resolve(r,session,emit){
    const players=active(r);
    if(players.length<=1)return finish(r,players[0]?.key,players.length?'win':'draw',session,emit);
    if(players.some(p=>!Object.hasOwn(r.moves,p.key)))return;
    const moves=players.map(player=>({player,move:r.moves[player.key]}));let outcome='Тэнцээ — дахин тоглоно',winner;
    const target=r.game==='guess'?randomInt(6):null;
    if(players.length===2){
      const result=beats(r.game,moves[0].move,moves[1].move,target);
      if(result){const p=moves[result>0?0:1].player;r.scores[p.key]=(r.scores[p.key]||0)+1;outcome=`${p.name} үе авлаа`;}
      winner=players.find(p=>(r.scores[p.key]||0)>=Math.ceil(r.bestOf/2));
    }else if(new Set(moves.map(m=>m.move)).size<=2){
      const beaten=new Set();
      for(let i=0;i<moves.length;i++)for(let j=i+1;j<moves.length;j++){
        const result=beats(r.game,moves[i].move,moves[j].move);if(result===1)beaten.add(moves[j].player.key);if(result===-1)beaten.add(moves[i].player.key);
      }
      for(const p of r.players)if(beaten.has(p.key))p.eliminated=true;
      if(beaten.size)outcome=`${beaten.size} тоглогч хасагдлаа`;
    }else outcome='Гурваас олон өөр хуруу гарлаа — бүгд дахин хуруудна';
    r.history.push({moves:moves.map(({player,move})=>({player:player.name,move})),outcome});
    const result={round:r.round,moves:moves.map(({player,move})=>({name:player.name,move})),outcome,target,scores:publicScores(r),scoreboard:r.players.map(p=>({name:p.name,score:r.scores[p.key]||0}))};
    r.roundResults=[...r.roundResults.slice(-19),result];r.round++;r.moves={};r.deadline=null;r.botAt=null;emit(r.code,'round:result',result);
    const survivors=active(r);
    if(winner||survivors.length<=1)return finish(r,winner?.key||survivors[0]?.key,survivors.length?'win':'draw',session,emit);
    if(r.history.length>=200)return finish(r,null,'draw',session,emit);
    r.status='intermission';r.tickAt=Date.now()+1500;r.players.forEach(p=>p.ready=!p.eliminated);broadcast(r,emit);
  }
  async function advance(r,session,emit){
    const now=Date.now();if(r.status==='finished')return;
    for(const p of r.players)if(!p.isBot&&p.socketId&&!connected(p,now)){emit(p.socketId,'room:resume-needed',{code:r.code});p.socketId=null;p.ready=false;p.disconnectUntil=now+graceMs;}
    const disconnected=r.players.some(p=>!p.isBot&&!p.eliminated&&!p.socketId);
    if(disconnected&&r.status==='countdown'){r.status=r.round>1?'intermission':'lobby';r.tickAt=null;r.countdown=null;r.players.forEach(p=>{if(!p.isBot)p.ready=false;});broadcast(r,emit);}
    for(const p of [...r.players])if(!p.isBot&&!p.socketId&&p.disconnectUntil<=now&&!p.eliminated){
      if(r.status==='lobby'&&!r.potId){r.players=r.players.filter(entry=>entry.key!==p.key);delete r.scores[p.key];}
      else{
        p.eliminated=true;delete r.moves[p.key];
        const survivors=active(r);
        if(survivors.length<=1)return finish(r,survivors[0]?.key,r.status==='lobby'&&!r.history.length?'draw':survivors.length?'win':'draw',session,emit);
      }
    }
    if(r.status==='lobby'&&now-r.lastActivity>=1800000){if(r.potId)await wallet.settlePot(r.potId,null,session);r.remove=true;return;}
    if(r.status==='intermission'&&r.tickAt&&r.tickAt<=now){
      if(r.players.some(p=>!p.isBot&&!p.eliminated&&!connected(p)))r.tickAt=null;
      else countdown(r,emit,r.tickAt);
    }
    while(r.status==='countdown'&&r.tickAt<=now){
      r.countdown--;const at=r.tickAt;r.tickAt+=1000;
      if(r.countdown>0){emit(r.code,'match:countdown',{count:r.countdown,round:r.round});broadcast(r,emit);}
      else{r.status='playing';r.countdown=null;r.tickAt=null;r.deadline=at+20000;emit(r.code,'match:started',{game:r.game,stake:r.stake,round:r.round});broadcast(r,emit);}
    }
    if(r.status==='playing'&&r.botAt&&r.botAt<=now){
      const bot=r.players.find(p=>p.isBot);const choices=r.game==='rps'?['rock','paper','scissors']:['count','guess'].includes(r.game)?Array.from({length:6},(_,i)=>`count-${i}`):fingerNames;
      if(bot&&!Object.hasOwn(r.moves,bot.key))r.moves[bot.key]=choices[randomInt(choices.length)];r.botAt=null;await resolve(r,session,emit);
    }
    if(r.status==='playing'&&r.deadline<=now){
      for(const p of active(r))if(!Object.hasOwn(r.moves,p.key))p.eliminated=true;
      emit(r.code,'round:timeout',{seconds:20});await resolve(r,session,emit);
    }
  }
  async function leave(socket,permanent){
    const code=socket.data.roomCode,key=socket.data.key;if(!code||!key)return;
    try{await store.run('game',code,async(r,session,emit)=>{
      const p=r.players.find(p=>p.key===key&&p.socketId===socket.id);if(!p)return;
      p.socketId=null;p.ready=false;p.disconnectUntil=Date.now()+(permanent?0:graceMs);
      await advance(r,session,emit);if(r.status==='intermission')r.tickAt=null;nextAt(r);broadcast(r,emit);
    });}catch(error){if(socket.connected)notify(socket,error);}
    socket.leave(code);socket.data.roomCode=null;socket.data.key=null;
  }
  const guarded=(socket,work)=>async(...args)=>{try{await work(...args);}catch(error){notify(socket,error);}};
  io.on('connection',socket=>{
    socket.use(async([event],next)=>{
      try{
        if(!await store.rate('game-event',socket.id,30,5000))return socket.disconnect(true);
        const account=await authenticate(socket.request);socket.data.accountId=account?String(account._id):null;next();
      }catch{notify(socket,new Error('Өгөгдлийн сантай холбогдож чадсангүй.'));}
    });
    socket.on('room:create',guarded(socket,async(input={})=>{
      const {game,bestOf=1,bot=false,coinBet=0}=input||{},name=cleanName(input?.name),stake=bot?'':cleanStake(input?.stake);
      if(!name||!isValidGame(game)||![1,3,5].includes(bestOf)||typeof bot!=='boolean'||isCashStake(stake))throw new Error('Нэр, тоглоом болон мөнгөн бус сорилтоо шалгана уу.');
      if(!Number.isSafeInteger(coinBet)||coinBet<0||coinBet>10000||(coinBet>0&&(bot||!socket.data.accountId)))throw new Error('Coin bets require sign-in and a human opponent.');
      if(await store.rooms.countDocuments({kind:'game'})>=5000)throw new Error('Өрөөний сервер ачаалалтай байна.');
      await leave(socket,true);
      const key=randomUUID(),players=[{key,name,accountId:socket.data.accountId,socketId:socket.id,lastSeenAt:Date.now(),ready:false,accepted:true,eliminated:false}];
      if(bot)players.push({key:randomUUID(),name:'ARENA BOT',isBot:true,ready:true,accepted:true,eliminated:false});
      let r;for(let attempt=0;attempt<10;attempt++){
        r={code:String(randomInt(100000,1000000)),matchId:randomUUID(),game,stake,bestOf,bot,coinBet,players,scores:Object.fromEntries(players.map(p=>[p.key,0])),status:'lobby',round:1,lastActivity:Date.now(),moves:{},history:[],roundResults:[]};nextAt(r);
        try{await store.create('game',r);break;}catch(error){if(error.code!==11000||attempt===9)throw error;}
      }
      socket.data.roomCode=r.code;socket.data.key=key;await socket.join(r.code);socket.emit('room:joined',{code:r.code,playerKey:key,shared:true});
      broadcast(r,(target,event,data)=>io.to(target).emit(event,data));
    }));
    socket.on('room:join',guarded(socket,async(input={})=>{
      const code=typeof input?.code==='string'?input.code.trim():'',name=cleanName(input?.name);
      if(!/^\d{6}$/.test(code)||!name)throw new Error('Өрөөний код, нэрээ шалгана уу.');
      if(socket.data.roomCode&&socket.data.roomCode!==code)await leave(socket,true);
      await store.run('game',code,async(r,session,emit)=>{
        await advance(r,session,emit);
        let p=r.players.find(p=>p.key===input.playerKey)||(socket.data.roomCode===code?r.players.find(p=>p.key===socket.data.key):null);
        if(r.remove||(!p&&(r.status!=='lobby'||r.players.length>=capacity(r))))throw new Error('Өрөө дүүрсэн эсвэл тоглолт эхэлсэн байна.');
        if(r.coinBet>0&&(!socket.data.accountId||(p&&p.accountId!==socket.data.accountId)||r.players.some(x=>x.accountId===socket.data.accountId&&x.key!==p?.key)))throw new Error('Coin rooms need a different signed-in account for each player.');
        const previousSocketId=p?.socketId;
        if(!p){p={key:randomUUID(),name,accountId:socket.data.accountId,ready:false,accepted:!r.stake&&r.coinBet===0,eliminated:false};r.players.push(p);r.scores[p.key]=0;if(r.players.length>2)r.bestOf=1;}
        p.name=name;p.socketId=socket.id;p.lastSeenAt=Date.now();delete p.disconnectUntil;r.lastActivity=Date.now();
        if(r.status==='intermission'&&!r.tickAt)r.tickAt=Date.now()+1500;nextAt(r);
        emit(socket.id,'room:joined',{code,playerKey:p.key,shared:true});broadcast(r,emit);return {key:p.key,previousSocketId};
      },async({key,previousSocketId})=>{socket.data.roomCode=code;socket.data.key=key;await socket.join(code);if(previousSocketId&&previousSocketId!==socket.id)io.in(previousSocketId).disconnectSockets(true);});
    }));
    const command=(event,work)=>socket.on(event,guarded(socket,async value=>{
      const code=socket.data.roomCode;if(!code)return;
      await store.run('game',code,async(r,session,emit)=>{
        const p=r.players.find(p=>p.key===socket.data.key&&p.socketId===socket.id);if(!p||r.status==='finished')return;
        if(r.coinBet>0&&p.accountId!==socket.data.accountId)throw new Error('Coin тоглолтод дахин нэвтэрнэ үү.');
        p.lastSeenAt=Date.now();await advance(r,session,emit);if(r.status==='finished'||p.eliminated)return;await work(r,p,value,session,emit);nextAt(r);
      });
    }));
    command('room:heartbeat',async()=>{});
    command('stake:accept',async(r,p,value,_session,emit)=>{if(r.status==='lobby'&&typeof value==='boolean'){p.accepted=value;broadcast(r,emit);}});
    command('room:ready',async(r,p,value,session,emit)=>{
      if(r.status!=='lobby'||p.eliminated||typeof value!=='boolean')return;p.ready=value;
      const players=active(r);
      if(players.length>=2&&players.every(p=>p.ready&&p.accepted)){
        if(r.coinBet>0&&!r.potId)await wallet.reservePot(r,players,session);
        countdown(r,emit);
      }else broadcast(r,emit);
    });
    command('round:move',async(r,p,move,session,emit)=>{
      if(r.status!=='playing'||p.eliminated||!isValidMove(r.game,move)||Object.hasOwn(r.moves,p.key))return;
      r.moves[p.key]=move;if(r.bot)r.botAt=Date.now()+550;broadcast(r,emit);await resolve(r,session,emit);
    });
    socket.on('room:leave',()=>void leave(socket,true));socket.on('disconnect',()=>void leave(socket,false));
  });
  return {async tick(){
    const due=await store.rooms.find({kind:'game',nextAt:{$lte:Date.now(),$ne:null}}).sort({nextAt:1}).limit(50).project({_id:1,'data.code':1}).toArray();
    for(const doc of due)try{await store.run('game',doc.data.code,async(r,session,emit)=>{await advance(r,session,emit);nextAt(r);broadcast(r,emit);});}catch(error){if(!/Өрөө олдсонгүй/.test(error.message))throw error;}
  }};
}
