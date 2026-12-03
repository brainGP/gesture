'use client';
import {serverUrl,socketOptions} from '@/lib/client-server';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
const apiUrl=serverUrl;
const request=(socket,event,data)=>new Promise((resolve,reject)=>socket.timeout(7000).emit(event,data,(error,result)=>error?reject(new Error('Холболт удааширлаа. Өрөөний төлөвөө шалгана уу.')):result?.error?reject(new Error(result.error)):resolve(result)));
export function useConversationRoom(onMessage){
  const socketRef=useRef(null),callback=useRef(onMessage),generation=useRef(0),working=useRef(false),resume=useRef(null);
  callback.current=onMessage;
  const [room,setRoom]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const leave=useCallback(()=>{
    generation.current++;working.current=false;resume.current=null;
    socketRef.current?.removeAllListeners();socketRef.current?.disconnect();socketRef.current=null;setRoom(null);setBusy(false);setError('');
  },[]);
  useEffect(()=>{const timer=setInterval(()=>{if(socketRef.current?.connected&&resume.current?.memberKey)request(socketRef.current,'conversation:heartbeat',{}).catch(()=>{});},10000);return ()=>{clearInterval(timer);leave();};},[leave]);
  const enter=useCallback(async(code)=>{
    if(working.current)return;
    leave();const attempt=generation.current;working.current=true;setBusy(true);setError('');
    const socket=io(`${apiUrl}/conversation`,{...socketOptions(),autoConnect:false});socketRef.current=socket;
    socket.on('conversation:room',data=>setRoom(data));
    socket.on('conversation:message',data=>callback.current(data));
    socket.on('conversation:expired',()=>{setRoom(null);setError('Өрөө 30 минут идэвхгүй байсан тул хаагдлаа.');});
    socket.on('disconnect',reason=>{if(reason==='io server disconnect'){resume.current=null;setRoom(null);setBusy(false);setError('Онлайн холболт хаагдлаа. Дахин нэвтрэх эсвэл өрөөнд дахин нэгдэнэ үү.');}else{setBusy(Boolean(resume.current));setError('Холболт тасарлаа. Өрөөнд дахин холбогдож байна…');}});
    socket.on('connect',async()=>{
      if(!resume.current)return;
      setBusy(true);
      try{const result=await request(socket,'conversation:join',resume.current);if(attempt!==generation.current)return;resume.current={code:result.room.code,memberKey:result.memberKey};setRoom(result.room);setError('');}
      catch(cause){if(attempt===generation.current){resume.current=null;setRoom(null);setError(cause.message);}}
      finally{if(attempt===generation.current)setBusy(false);}
    });
    try{
      await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);socket.connect();});
      if(attempt!==generation.current)return;
      const result=await request(socket,code?'conversation:join':'conversation:create',code?{code}:{});
      if(attempt===generation.current){resume.current={code:result.room.code,memberKey:result.memberKey};setRoom(result.room);}
    }catch(cause){if(attempt===generation.current){socket.removeAllListeners();socket.disconnect();socketRef.current=null;setError(cause.message||'Өрөө нээгдсэнгүй.');}}
    finally{if(attempt===generation.current){working.current=false;setBusy(false);}}
  },[leave]);
  const send=useCallback(async text=>{
    if(!socketRef.current?.connected)throw new Error('Эхлээд онлайн өрөөнд нэгдэнэ үү.');
    await request(socketRef.current,'conversation:message',{text});
  },[]);
  return {room,busy,error,enter,send,leave};
}
