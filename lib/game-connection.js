const aborted=()=>Object.assign(new Error('Хүсэлт цуцлагдлаа.'),{name:'AbortError'});

// Wait through transient reconnect attempts without buffering/replaying a create.
export function waitForGameConnection(socket,{timeout=30000,signal}={}){
  if(signal?.aborted)return Promise.reject(aborted());
  if(!socket)return Promise.reject(new Error('Тоглоомын холболт бэлэн биш байна. Дахин оролдоно уу.'));
  if(socket.connected)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off('connect',connected);socket.off('connect_error',failed);signal?.removeEventListener('abort',cancel);};
    const connected=()=>{cleanup();resolve();};
    const failed=error=>{if(socket.active===false){cleanup();reject(error);}};
    const cancel=()=>{cleanup();reject(aborted());};
    const timer=setTimeout(()=>{cleanup();reject(new Error('Сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.'));},timeout);
    socket.on('connect',connected);socket.on('connect_error',failed);signal?.addEventListener('abort',cancel,{once:true});
    socket.connect();
  });
}

export async function requestGameRoom(socket,event,data,{timeout=20000,signal}={}){
  await waitForGameConnection(socket,{signal});
  if(signal?.aborted)throw aborted();
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);socket.off('room:joined',joined);socket.off('app:error',failed);socket.off('disconnect',disconnected);signal?.removeEventListener('abort',cancel);};
    const joined=result=>{if(event==='room:join'&&result.code!==data.code)return;cleanup();resolve(result);};
    const failed=error=>{cleanup();reject(new Error(error?.message||'Өрөөний хүсэлт амжилтгүй. Дахин оролдоно уу.'));};
    const disconnected=()=>failed({message:'Холболт тасарлаа. Сервертэй дахин холбогдоод өрөөний төлөвөө шалгана уу.'});
    const cancel=()=>{cleanup();reject(aborted());};
    const timer=setTimeout(()=>failed({message:'Өрөөний хариу удааширлаа. Дахин оролдоно уу.'}),timeout);
    socket.on('room:joined',joined);socket.on('app:error',failed);socket.on('disconnect',disconnected);signal?.addEventListener('abort',cancel,{once:true});
    // Install receipt handlers before emit: a warm local server may reply at once.
    socket.emit(event,data);
  });
}
