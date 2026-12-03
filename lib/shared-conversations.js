import { randomInt,randomUUID } from 'node:crypto';
const ttl=1800000,presence=45000;
const alive=p=>Boolean(p.socketId&&Date.now()-p.lastSeenAt<presence);
const summary=r=>({code:r.code,members:r.members.filter(alive).map(p=>p.name)});

export function installSharedConversations({io,store,authenticate}){
  const namespace=io.of('/conversation');
  const broadcast=(r,emit)=>emit(r.code,'conversation:room',summary(r),'/conversation');
  async function leave(socket,permanent){
    const code=socket.data.conversationCode,key=socket.data.memberKey;if(!code)return;
    try{await store.run('conversation',code,async(r,_session,emit)=>{
      const p=r.members.find(p=>p.key===key&&p.socketId===socket.id);if(!p)return;
      if(permanent)r.members=r.members.filter(p=>p.key!==key);else{p.socketId=null;p.lastSeenAt=Date.now();}
      if(!r.members.length)r.remove=true;broadcast(r,emit);
    });}catch{/* Expired rooms are already gone; leave is idempotent. */}
    socket.leave(code);socket.data.conversationCode=null;socket.data.memberKey=null;
  }
  namespace.use(async(socket,next)=>{try{const account=await authenticate(socket.request);if(!account)return next(new Error('Ярилцах өрөөнд нэвтэрсэн бүртгэл хэрэгтэй.'));socket.data.accountId=String(account._id);socket.data.accountName=account.displayName;next();}catch{next(new Error('Бүртгэлээ шалгаж чадсангүй.'));}});
  namespace.on('connection',socket=>{
    socket.use(async([event,...args],next)=>{
      try{
        const account=await authenticate(socket.request);
        if(!account){if(typeof args.at(-1)==='function')args.at(-1)({error:'Дахин нэвтэрнэ үү.'});socket.disconnect();return;}
        socket.data.accountId=String(account._id);socket.data.accountName=account.displayName;
        if(!await store.rate('conversation-packet',socket.id,30,5000)||(event!=='conversation:heartbeat'&&!await store.rate('conversation-user',socket.data.accountId,30,60000))){if(typeof args.at(-1)==='function')args.at(-1)({error:'Хэт олон хүсэлт. Түр хүлээнэ үү.'});return;}
        next();
      }catch{if(typeof args.at(-1)==='function')args.at(-1)({error:'Бүртгэл шалгах холболт тасарлаа.'});}
    });
    const action=(event,work)=>socket.on(event,async(input,ack)=>{try{const result=await work(input||{});if(typeof ack==='function')ack(result);}catch(error){if(typeof ack==='function')ack({error:error.name==='Error'&&!error.code?error.message:'Серверийн холболт тасарлаа. Дахин оролдоно уу.'});}});
    action('conversation:create',async()=>{
      if(await store.rooms.countDocuments({kind:'conversation'})>=500)throw new Error('Өрөө дүүрсэн байна.');
      await leave(socket,true);const key=randomUUID();let r;
      for(let attempt=0;attempt<10;attempt++){
        r={code:String(randomInt(100000,1000000)),updatedAt:Date.now(),expiresAt:Date.now()+ttl,members:[{key,accountId:socket.data.accountId,name:socket.data.accountName,socketId:socket.id,lastSeenAt:Date.now()}]};
        try{await store.create('conversation',r);break;}catch(error){if(error.code!==11000||attempt===9)throw error;}
      }
      socket.data.conversationCode=r.code;socket.data.memberKey=key;await socket.join(r.code);return {room:summary(r),memberKey:key};
    });
    action('conversation:join',async input=>{
      const code=typeof input.code==='string'?input.code.trim():'';if(!/^\d{6}$/.test(code))throw new Error('Өрөөний кодоо шалгана уу.');
      if(socket.data.conversationCode&&socket.data.conversationCode!==code)await leave(socket,true);
      let previousSocketId;
      return store.run('conversation',code,async(r,_session,emit)=>{
        if(r.expiresAt<=Date.now())throw new Error('Өрөөний хугацаа дууссан байна.');
        let p=r.members.find(p=>p.key===input.memberKey&&p.accountId===socket.data.accountId)||(socket.data.conversationCode===code?r.members.find(p=>p.key===socket.data.memberKey&&p.accountId===socket.data.accountId):null);
        if(!p){r.members=r.members.filter(alive);if(r.members.length>=2)throw new Error('Энэ өрөөнд хоёр хүн нэгдсэн байна.');p={key:randomUUID(),accountId:socket.data.accountId,name:socket.data.accountName};r.members.push(p);}
        previousSocketId=p.socketId;p.socketId=socket.id;p.lastSeenAt=Date.now();p.name=socket.data.accountName;r.updatedAt=Date.now();r.expiresAt=r.updatedAt+ttl;broadcast(r,emit);return {room:summary(r),memberKey:p.key};
      },async result=>{socket.data.conversationCode=code;socket.data.memberKey=result.memberKey;await socket.join(code);if(previousSocketId&&previousSocketId!==socket.id)namespace.in(previousSocketId).disconnectSockets(true);});
    });
    action('conversation:message',async input=>{
      const text=typeof input.text==='string'?input.text.trim().normalize('NFC'):'';
      if(!text||text.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw new Error('1–2000 тэмдэгттэй текст илгээнэ үү.');
      return store.run('conversation',socket.data.conversationCode,async(r,_session,emit)=>{
        const p=r.members.find(p=>p.key===socket.data.memberKey&&p.socketId===socket.id&&p.accountId===socket.data.accountId);
        if(!p||r.expiresAt<=Date.now())throw new Error('Өрөөнд дахин нэгдэнэ үү.');
        p.lastSeenAt=Date.now();const peer=r.members.find(other=>other.key!==p.key&&alive(other));if(!peer)throw new Error('Нөгөө хүн өрөөнд нэгдэхийг хүлээнэ үү.');
        const event={id:randomUUID(),text,name:p.name};r.updatedAt=Date.now();r.expiresAt=r.updatedAt+ttl;
        emit(peer.socketId,'conversation:message',event,'/conversation');return {ok:true,id:event.id};
      });
    });
    action('conversation:heartbeat',async()=>{
      if(!socket.data.conversationCode)return {ok:true};
      try{return await store.run('conversation',socket.data.conversationCode,async r=>{const p=r.members.find(p=>p.key===socket.data.memberKey&&p.socketId===socket.id&&p.accountId===socket.data.accountId);if(!p||r.expiresAt<=Date.now())throw new Error('Expired');p.lastSeenAt=Date.now();return {ok:true};});}
      catch{socket.emit('conversation:expired');return {error:'Өрөөний хугацаа дууссан байна.'};}
    });
    action('conversation:leave',async()=>{await leave(socket,true);return {ok:true};});socket.on('disconnect',()=>void leave(socket,false));
  });
}
