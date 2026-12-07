// Same-origin in production. A separate local Node server remains available.
const configured=process.env.NEXT_PUBLIC_GAME_SERVER_URL?.trim();
export const serverUrl=configured||(process.env.NODE_ENV==='development'?'http://localhost:3031':'');
export const socketOptions=()=>({path:serverUrl?'/socket.io':'/api/realtime/socket.io',addTrailingSlash:false,transports:['websocket'],withCredentials:true,reconnection:true,reconnectionAttempts:Infinity,reconnectionDelay:500,reconnectionDelayMax:8000,timeout:30000});

export async function fetchSignPages(path,key,max=50,{ownerId,isCurrent=()=>true}={}){
  const items=[],seen=new Set();let cursor='';
  do{
    if(!isCurrent())throw new Error('Loading cancelled.');
    const response=await fetch(`${serverUrl}${path}${cursor?`?cursor=${encodeURIComponent(cursor)}`:''}`,{credentials:'include',cache:'no-store'});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Could not load saved gestures.');
    if(ownerId&&data.ownerId!==ownerId)throw new Error('Account changed. Reload your gestures.');
    if(!Array.isArray(data[key]))throw new Error('Saved gesture response is invalid.');
    items.push(...data[key].slice(0,max-items.length));
    cursor=data.nextCursor||'';
    if(cursor&&(!/^[a-f\d]{24}$/i.test(cursor)||seen.has(cursor)||!data[key].length))throw new Error('Saved gesture pagination is invalid.');
    seen.add(cursor);
  }while(cursor&&items.length<max);
  return {[key]:key==='lessons'?items.sort((a,b)=>a.meaning.localeCompare(b.meaning)):items};
}
