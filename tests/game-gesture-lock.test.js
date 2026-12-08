import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameGestureLock,readGameGesture} from '../lib/game-gesture-lock.js';
import {gameHandResult} from './fixtures/game-hand.js';
const move=(id='rock',confidence=100)=>({id,confidence});
const observe=(engine,at,value=move(),extra={})=>engine.observe({at,move:value,game:'rps',key:'room-1:1:playing',active:true,...extra});
const stream=(engine,make,end=1500,step=1000/30,extra={})=>Array.from({length:Math.floor(end/step)+1},(_,i)=>({at:i*step,...observe(engine,i*step,make(i),extra)}));

test('a clear gesture locks once around 333ms rather than 1100ms',()=>{
  const results=stream(createGameGestureLock(),()=>move()),locks=results.filter(r=>r.lock);
  assert.equal(locks.length,1);assert.ok(locks[0].at>=320&&locks[0].at<=367);assert.equal(locks[0].progress,100);
});
test('moderate confidence needs more evidence and low confidence never locks',()=>{
  const locks=stream(createGameGestureLock(),()=>move('paper',65)).filter(r=>r.lock);
  assert.equal(locks.length,1);assert.ok(locks[0].at>=500&&locks[0].at<600);
  assert.ok(stream(createGameGestureLock(),()=>move('rock',40)).every(r=>!r.lock));
});
test('a long camera gap cannot release the once-per-active-round lock',()=>{
  const engine=createGameGestureLock();assert.equal(stream(engine,()=>move()).filter(r=>r.lock).length,1);
  for(let at=3000;at<4000;at+=33)assert.ok(!observe(engine,at).lock);
});
test('brief missing or misclassified frames preserve useful evidence but cannot lock a wrong current pose',()=>{
  for(const bad of [null,move('paper')]){
    const results=stream(createGameGestureLock(),i=>i===7?bad:move());
    assert.ok(!results[7].lock);const locks=results.filter(r=>r.lock);
    assert.equal(locks.length,1);assert.equal(locks[0].move.id,'rock');assert.ok(locks[0].at<650);
  }
});
test('changing the real choice resets evidence before locking the new gesture',()=>{
  const results=stream(createGameGestureLock(),i=>move(i<8?'rock':'scissors'));
  const locks=results.filter(r=>r.lock);assert.equal(locks.length,1);assert.equal(locks[0].move.id,'scissors');assert.ok(locks[0].at>=560);
});
test('alternating classes, missing hands, stale timestamps and a long interruption do not lock',()=>{
  assert.ok(stream(createGameGestureLock(),i=>move(i%2?'rock':'paper')).every(r=>!r.lock));
  assert.ok(stream(createGameGestureLock(),()=>null).every(r=>!r.lock));
  const engine=createGameGestureLock();for(let i=0;i<20;i++)assert.ok(!observe(engine,0).lock);
  for(const at of [33,66,100,133,166,200,233])observe(engine,at);
  assert.ok(!observe(engine,900).lock);assert.ok(!observe(engine,933).lock);
});
test('a lobby/countdown/round/room/game switch starts fresh evidence; disabled play never locks',()=>{
  const engine=createGameGestureLock();stream(engine,()=>move(),2000,1000/30,{active:false});
  assert.ok(!observe(engine,2100).lock);
  for(const key of ['room-1:1:countdown','room-1:2:playing','room-2:2:playing']){
    for(let i=0;i<7;i++)assert.ok(!observe(engine,2200+i*33,move(),{key}).lock);
  }
  engine.reset();assert.ok(!observe(engine,3000).lock);
});
test('lower camera FPS requires actual observations instead of a timer-only instant lock',()=>{
  for(const step of [1000/15,100,200]){
    const locks=stream(createGameGestureLock(),()=>move(),2500,step).filter(r=>r.lock);
    assert.equal(locks.length,1);assert.ok(locks[0].at>=step*5);
  }
});
test('every supported game accepts only its own moves',()=>{
  for(const [game,id] of [['rps','paper'],['huruudah','Долоовор'],['count','count-3'],['guess','count-2']]){
    const result=stream(createGameGestureLock(),()=>move(id),700,1000/30,{game}).filter(r=>r.lock);
    assert.equal(result.length,1);assert.equal(result[0].move.id,id);
    assert.ok(stream(createGameGestureLock(),()=>move('injected'),700,1000/30,{game}).every(r=>!r.lock));
  }
});
test('camera quality rejects missing, clipped, tiny, nonfinite and unreliable hands',()=>{
  assert.equal(readGameGesture({},'rps'),null);
  const points=Array.from({length:21},()=>({x:.5,y:.5,z:0}));points[9]={x:.5,y:.7,z:0};
  assert.equal(readGameGesture({landmarks:[[...points.slice(0,20),{x:2,y:0}]]},'rps'),null);
  assert.equal(readGameGesture({landmarks:[points],handedness:[[{score:.2}]]},'rps'),null);
  assert.equal(readGameGesture({landmarks:[points.map(p=>({...p,y:.5}))]},'rps'),null);
  assert.equal(readGameGesture({landmarks:[points.map((p,i)=>i===8?{...p,x:NaN}:p)]},'rps'),null);
});
test('real geometric classifications for RPS and every finger can pass the temporal gate',()=>{
  for(const [game,raised,id] of [['rps',[],'rock'],['rps',[0,1,2,3,4],'paper'],['rps',[1,2],'scissors'],...['Эрхий','Долоовор','Дунд','Ядам','Чигчий'].map((name,i)=>['huruudah',[i],name])]){
    const observation=readGameGesture(gameHandResult(raised),game);assert.equal(observation?.id,id);
    const locks=stream(createGameGestureLock(),()=>observation,900,1000/30,{game}).filter(r=>r.lock);assert.equal(locks.length,1);assert.equal(locks[0].move.id,id);
  }
});
