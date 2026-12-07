import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {waitForGameConnection,requestGameRoom} from '../lib/game-connection.js';
import {socketOptions} from '../lib/client-server.js';
import nextConfig from '../next.config.mjs';
class Socket extends EventEmitter{
  connected=false;active=true;sent=[];
  connect(){this.active=true;return this;}
  emit(event,...args){if(event.startsWith('room:')&&event!=='room:joined')this.sent.push([event,...args]);return super.emit(event,...args);}
  open(){this.connected=true;super.emit('connect');}
}
test('WebSocket options avoid redirecting paths and allow a cold start',()=>{
  assert.equal(socketOptions().addTrailingSlash,false);assert.deepEqual(socketOptions().transports,['websocket']);
  assert.ok(socketOptions().timeout>=30000);assert.equal(nextConfig.skipTrailingSlashRedirect,true);
});
test('room creation waits through transient failure and emits once after connection',async()=>{
  const socket=new Socket(),request=requestGameRoom(socket,'room:create',{name:'Phone',game:'rps'});
  socket.emit('connect_error',new Error('network unavailable'));assert.equal(socket.sent.length,0);
  socket.open();await Promise.resolve();assert.equal(socket.sent.length,1);
  socket.emit('room:joined',{code:'123456'});assert.equal((await request).code,'123456');
  assert.equal(socket.listenerCount('connect'),0);assert.equal(socket.listenerCount('app:error'),0);assert.equal(socket.listenerCount('disconnect'),0);
});
test('cancelled connection never creates a buffered room when networking returns',async()=>{
  const socket=new Socket(),controller=new AbortController(),request=requestGameRoom(socket,'room:create',{},{signal:controller.signal});
  const rejected=assert.rejects(request,{name:'AbortError'});controller.abort();await rejected;socket.open();assert.equal(socket.sent.length,0);
  assert.equal(socket.listenerCount('connect'),0);assert.equal(socket.listenerCount('connect_error'),0);
});
test('a room error or disconnect releases the request and does not replay it',async()=>{
  for(const event of ['app:error','disconnect']){
    const socket=new Socket();socket.connected=true;
    const request=requestGameRoom(socket,'room:join',{code:'123456'});await Promise.resolve();
    const rejected=assert.rejects(request);socket.emit(event,event==='app:error'?{message:'Room full'}:'transport close');await rejected;
    socket.open();assert.equal(socket.sent.length,1);assert.equal(socket.listenerCount('room:joined'),0);
  }
});
test('joining waits for the requested code and handles immediate receipts',async()=>{
  const socket=new Socket();socket.connected=true;
  const request=requestGameRoom(socket,'room:join',{code:'123456'});await Promise.resolve();
  socket.emit('room:joined',{code:'999999'});assert.equal(socket.listenerCount('room:joined'),1);
  socket.emit('room:joined',{code:'123456'});assert.equal((await request).code,'123456');
  const fast=new Socket();fast.connected=true;fast.on('room:create',()=>fast.emit('room:joined',{code:'654321'}));
  assert.equal((await requestGameRoom(fast,'room:create',{})).code,'654321');
});
test('connection and receipt timeouts clean up listeners',async()=>{
  const socket=new Socket();await assert.rejects(waitForGameConnection(socket,{timeout:5}),/Сервертэй/);
  assert.equal(socket.listenerCount('connect'),0);socket.connected=true;
  await assert.rejects(requestGameRoom(socket,'room:create',{}, {timeout:5}),/удааширлаа/);
  assert.equal(socket.listenerCount('room:joined'),0);assert.equal(socket.listenerCount('app:error'),0);
});
