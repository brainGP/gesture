import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDictionary,repeatedCycle,recognizeSequence } from '../lib/signs/recognition.js';
import { createLiveRecognizer } from '../lib/signs/live-recognizer.js';
import { createRecognitionClient } from '../lib/signs/recognition-client.js';
import { encodeSampleV3 } from '../lib/signs/sample-v3.js';
import { motionFrames,repeatedMotionFrames as cycles } from './fixtures/sign-motion.js';
const metadata={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-04T00:00:00Z',aspectRatio:4/3};
const sign=(id,frames)=>({_id:id,meaning:id,gloss:id,samples:[encodeSampleV3(frames,metadata)]});
function emissions(engine,frames){return frames.flatMap(frame=>{const update=engine.observe(frame,4/3);return update.result?[{at:frame.timeMs,...update.result}]:[];});}
function hold(frames,duration=800){const last=frames.at(-1);return [...frames,...Array.from({length:Math.ceil(duration/40)},(_,i)=>({...last,timeMs:last.timeMs+(i+1)*40}))];}

test('periodic Learn clips yield one verified observed cycle without altering saved data',()=>{
 for(const hands of [1,2]){
  const frames=cycles(5,hands),snapshot=JSON.stringify(frames),cycle=repeatedCycle(frames);
  assert.ok(cycle);assert.ok(cycle.sequence.durationMs>=900&&cycle.sequence.durationMs<=1100);assert.ok(cycle.repetitions>=4);
  const dictionary=buildDictionary([sign('wave',frames)]);
  assert.equal(dictionary.templates.length,2);assert.equal(dictionary.templates[1].source,'cycle');
  assert.equal(JSON.stringify(frames),snapshot);
  assert.equal(recognizeSequence(cycles(1,hands),dictionary).candidate?.id,'wave');
 }
 assert.equal(repeatedCycle(motionFrames({count:150,step:1000/30})),null);
 assert.equal(repeatedCycle(motionFrames({count:150,step:1000/30,movement:'right'})),null);
 assert.equal(repeatedCycle(motionFrames({count:150,step:1000/30,movement:'wave'})),null);
});

test('static text emits before the old 1200ms minimum and a held pose emits once',()=>{
 const engine=createLiveRecognizer(buildDictionary([sign('still',motionFrames({count:150,step:1000/30}))]));
 const results=emissions(engine,motionFrames({count:150,step:1000/30}));
 assert.equal(results.length,1);assert.equal(results[0].candidate?.id,'still');assert.equal(results[0].early,true);
 assert.ok(results[0].at>=450&&results[0].at<800,JSON.stringify(results));
});

test('one full motion matches a repeated recording promptly; incomplete trajectory cannot insert early',()=>{
 const dictionary=buildDictionary([sign('wave',cycles())]);
 const results=emissions(createLiveRecognizer(dictionary),hold(cycles(1)));
 assert.equal(results[0]?.candidate?.id,'wave');assert.ok(results[0].at<1600,JSON.stringify(results));
 const sweep=motionFrames({count:150,step:1000/30,movement:'right'}),sweeps=buildDictionary([sign('sweep',sweep)]);
 const half=sweep.slice(0,65).map(f=>({...f,timeMs:f.timeMs*.35}));
 assert.notEqual(recognizeSequence(half,sweeps,4/3,()=>0,true).status,'candidate');
});

test('unknowns, competing labels, a missing second hand and shared prefixes do not produce early words',()=>{
 const still=motionFrames({count:150,step:1000/30});
 for(const dictionary of [buildDictionary([sign('a',still),sign('b',still)]),buildDictionary([sign('two',motionFrames({count:150,step:1000/30,hands:2}))]),buildDictionary([sign('unknown',motionFrames({count:150,step:1000/30,shape:4}))])]){
  assert.ok(emissions(createLiveRecognizer(dictionary),still).every(r=>!r.candidate));
 }
 const prefix=buildDictionary([sign('static',still),sign('later',motionFrames({count:150,step:1000/30,movement:'right'}))]);
 assert.notEqual(recognizeSequence(still.slice(0,20),prefix,4/3,()=>0,true).status,'candidate');
});

test('tracking loss and reset discard evidence; next visible sign remains usable',()=>{
 const dictionary=buildDictionary([sign('still',motionFrames({count:150,step:1000/30}))]),engine=createLiveRecognizer(dictionary);
 const start=motionFrames({count:12,step:1000/30});assert.equal(emissions(engine,start).length,0);
 for(let timeMs=400;timeMs<=800;timeMs+=40)assert.ok(!engine.observe({timeMs,hands:[]}).result);
 engine.reset();assert.equal(emissions(engine,motionFrames({count:40,step:1000/30})).filter(r=>r.candidate).length,1);
 engine.reset();assert.deepEqual(engine.finish(4/3),{state:'ready'});
});

test('worker bridge bounds backlog, ignores old camera results and closes private work',async()=>{
 const messages=[],updates=[];let terminated=0;
 const worker={postMessage:m=>messages.push(m),terminate:()=>terminated++};
 const client=createRecognitionClient(update=>updates.push(update),{workerFactory:()=>worker});
 const loading=client.load([]),load=messages.at(-1);
 worker.onmessage({data:{type:'loaded',generation:load.generation,profile:{signCount:0}}});await loading;
 for(let i=0;i<10;i++)client.observe({timeMs:i,hands:[]},4/3);
 assert.equal(messages.filter(m=>m.type==='frame').length,1);
 const first=messages.at(-1);worker.onmessage({data:{type:'update',generation:first.generation,requestId:first.requestId,update:{state:'ready'}}});
 assert.equal(messages.at(-1).frame.timeMs,9);assert.equal(updates.length,1);
 const old=messages.at(-1);client.reset();worker.onmessage({data:{type:'update',generation:old.generation,requestId:old.requestId,update:{result:{candidate:{id:'stale'}}}}});assert.equal(updates.length,1);
 client.close();assert.equal(terminated,1);client.observe({timeMs:50,hands:[]},4/3);assert.equal(messages.at(-1).type,'reset');
});

test('worker-unavailable fallback preserves matching and cancellation behavior',async()=>{
 const updates=[],client=createRecognitionClient(u=>updates.push(u),{workerFactory:()=>{throw new Error('Unavailable');}});
 const profile=await client.load([sign('fallback',motionFrames({count:150,step:1000/30}))]);assert.equal(profile.processingMode,'main-thread');
 client.observe(motionFrames()[0],4/3);client.reset();await new Promise(resolve=>setTimeout(resolve,5));assert.equal(updates.length,0);client.close();
});


test('incomplete finger articulation is rejected even without wrist displacement',()=>{
 const frames=motionFrames({count:150,step:1000/30});
 for(let i=0;i<frames.length;i++)for(const j of [4,8,12,16,20]){
  const amount=i/(frames.length-1)*.4;
  frames[i].hands[0].points[j][1]-=amount;frames[i].hands[0].worldPoints[j][1]-=amount*.1;
 }
 const dictionary=buildDictionary([sign('articulation',frames)]);
 const half=frames.slice(0,60).map(f=>({...f,timeMs:f.timeMs*.4}));
 assert.notEqual(recognizeSequence(half,dictionary,4/3,()=>0,true).status,'candidate');
});

test('manual finish includes the newest queued frame before ending the take',async()=>{
 const messages=[],worker={postMessage:m=>messages.push(m),terminate(){}};
 const client=createRecognitionClient(()=>{}, {workerFactory:()=>worker});
 const loading=client.load([]),load=messages.at(-1);
 worker.onmessage({data:{type:'loaded',generation:load.generation,profile:{}}});await loading;
 client.observe({timeMs:0,hands:[]},4/3);client.observe({timeMs:40,hands:[]},4/3);client.finish(4/3);
 const ack=()=>{const m=messages.at(-1);worker.onmessage({data:{type:'update',generation:m.generation,requestId:m.requestId,update:{state:'ready'}}});};
 ack();assert.equal(messages.at(-1).type,'frame');assert.equal(messages.at(-1).frame.timeMs,40);
 ack();assert.equal(messages.at(-1).type,'finish');client.close();
});
