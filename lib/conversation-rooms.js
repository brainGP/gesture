import { randomInt, randomUUID } from 'node:crypto';

// Separate namespace: no game rooms, camera frames, dictionary sharing or DB history.
export function installConversationRooms(io,authenticate,{now=()=>Date.now()}={}) {
  const namespace=io.of('/conversation'),rooms=new Map(),rates=new Map(),ttl=30*60*1000;
  const fail=(ack,message)=>{if(typeof ack==='function')ack({error:message});};
  const summary=room=>({code:room.code,members:[...room.members.values()].map(member=>member.name)});
  const leave=socket=>{
    const room=rooms.get(socket.data.conversationCode);
    if(!room)return;
    room.members.delete(socket.id);socket.leave(room.code);delete socket.data.conversationCode;
    if(!room.members.size)rooms.delete(room.code);else namespace.to(room.code).emit('conversation:room',summary(room));
  };
  namespace.use(async(socket,next)=>{
    try{const account=await authenticate(socket.request);if(!account)return next(new Error('Ярилцах өрөөнд нэвтэрсэн бүртгэл хэрэгтэй.'));socket.data.conversationAccount=account;next();}
    catch{next(new Error('Бүртгэлээ шалгаж чадсангүй. Дахин нэвтэрнэ үү.'));}
  });
  namespace.on('connection',socket=>{
    socket.use(async([event,...args],next)=>{
      try{
        const account=await authenticate(socket.request);
        if(!account){fail(args.at(-1),'Бүртгэлийн хугацаа дууссан. Дахин нэвтэрнэ үү.');socket.disconnect();return;}
        const timestamp=now(),key=String(account._id),recent=(rates.get(key)||[]).filter(t=>timestamp-t<60000);
        if(recent.length>=30){fail(args.at(-1),'Хэт олон хүсэлт илгээлээ. Түр хүлээнэ үү.');return;}
        recent.push(timestamp);rates.set(key,recent);
        socket.data.conversationAccount=account;next();
      }catch{fail(args.at(-1),'Бүртгэл шалгах холболт тасарлаа.');}
    });
    socket.on('conversation:create',(_,ack)=>{
      if(rooms.size>=500)return fail(ack,'Өрөө дүүрсэн байна. Түр хүлээгээд дахин оролдоно уу.');
      leave(socket);let code;do{code=String(randomInt(100000,1000000));}while(rooms.has(code));
      const room={code,members:new Map([[socket.id,{name:socket.data.conversationAccount.displayName}]]),updatedAt:now()};
      rooms.set(code,room);socket.data.conversationCode=code;socket.join(code);
      if(typeof ack==='function')ack({room:summary(room)});
    });
    socket.on('conversation:join',(input,ack)=>{
      const code=typeof input?.code==='string'?input.code.trim():'';
      const room=/^\d{6}$/.test(code)?rooms.get(code):null;
      if(!room||now()-room.updatedAt>=ttl)return fail(ack,'Өрөө олдсонгүй эсвэл хугацаа дууссан байна.');
      if(room.members.has(socket.id)){if(typeof ack==='function')ack({room:summary(room)});return;}
      if(room.members.size>=2)return fail(ack,'Энэ өрөөнд хоёр хүн нэгдсэн байна.');
      leave(socket);room.members.set(socket.id,{name:socket.data.conversationAccount.displayName});room.updatedAt=now();socket.data.conversationCode=code;socket.join(code);
      namespace.to(code).emit('conversation:room',summary(room));if(typeof ack==='function')ack({room:summary(room)});
    });
    socket.on('conversation:message',(input,ack)=>{
      const room=rooms.get(socket.data.conversationCode);
      const text=typeof input?.text==='string'?input.text.trim().normalize('NFC'):'';
      if(!room||!room.members.has(socket.id)||now()-room.updatedAt>=ttl)return fail(ack,'Өрөөний холболт тасарсан байна. Дахин нэгдэнэ үү.');
      if(!text||text.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text))return fail(ack,'1–2000 тэмдэгттэй текст илгээнэ үү.');
      if(room.members.size<2)return fail(ack,'Нөгөө хүн өрөөнд нэгдэхийг хүлээнэ үү.');
      const event={id:randomUUID(),text,name:socket.data.conversationAccount.displayName};room.updatedAt=now();
      socket.to(room.code).emit('conversation:message',event);if(typeof ack==='function')ack({ok:true,id:event.id});
    });
    socket.on('conversation:leave',(_,ack)=>{leave(socket);if(typeof ack==='function')ack({ok:true});});
    socket.on('disconnect',()=>leave(socket));
  });
  const timer=setInterval(()=>{
    for(const [key,times] of rates)if(now()-times.at(-1)>=60000)rates.delete(key);
    for(const [code,room] of rooms)if(now()-room.updatedAt>=ttl){namespace.to(code).emit('conversation:expired');for(const id of room.members.keys()){const socket=namespace.sockets.get(id);socket?.leave(code);if(socket)delete socket.data.conversationCode;}rooms.delete(code);}
  },30000);timer.unref();
  return {close(){clearInterval(timer);namespace.disconnectSockets();rooms.clear();rates.clear();}};
}
