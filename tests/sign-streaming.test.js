import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDictionary,prepareSequence,recognizeSequence,dtwDistance,completeMotion} from '../lib/signs/recognition.js';
import {createLiveRecognizer} from '../lib/signs/live-recognizer.js';
import {startVideoFrameLoop} from '../lib/signs/video-loop.js';
import {encodeSampleV3} from '../lib/signs/sample-v3.js';
import {motionFrames,repeatedMotionFrames} from './fixtures/sign-motion.js';
const metadata={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-08T00:00:00Z',aspectRatio:4/3};
const sign=(id,frames)=>({_id:id,meaning:id,gloss:id,samples:[encodeSampleV3(frames,metadata)]});

test('a provisional full-pattern word precedes stable text; a held pose still commits once',()=>{
  const frames=motionFrames({count:150,step:1000/30}),engine=createLiveRecognizer(buildDictionary([sign('hello',frames)]));
  const updates=frames.map(frame=>({at:frame.timeMs,...engine.observe(frame,4/3)}));
  const preview=updates.find(u=>u.preview),commits=updates.filter(u=>u.result?.candidate);
  assert.equal(preview.preview.candidate.id,'hello');assert.ok(preview.at>=240&&preview.at<350);assert.ok(!preview.result);
  assert.equal(commits.length,1);assert.equal(commits[0].result.candidate.id,'hello');
  assert.ok(commits[0].at-preview.at>=80);assert.ok(commits[0].at<450);
  assert.ok(updates.slice(updates.indexOf(commits[0])+1).every(u=>!u.preview&&!u.result));
});
test('tracking loss invalidates a provisional word before it can commit',()=>{
  const frames=motionFrames({count:150,step:1000/30}),engine=createLiveRecognizer(buildDictionary([sign('hello',frames)]));
  const initial=frames.slice(0,9).map(frame=>engine.observe(frame,4/3));assert.ok(initial.some(u=>u.preview));assert.ok(initial.every(u=>!u.result));
  const missing=engine.observe({timeMs:300,hands:[]},4/3);assert.equal(missing.previewChecked,true);assert.ok(!missing.preview&&!missing.result);
  for(let timeMs=340;timeMs<=700;timeMs+=40)assert.ok(!engine.observe({timeMs,hands:[]},4/3).result);
  engine.reset();assert.deepEqual(engine.finish(),{state:'ready'});
});
test('movement resuming after an interim endpoint cancels provisional evidence immediately',()=>{
  const frames=motionFrames({count:150,step:1000/30}),engine=createLiveRecognizer(buildDictionary([sign('hello',frames)]));
  assert.ok(frames.slice(0,9).map(frame=>engine.observe(frame,4/3)).some(u=>u.preview));
  const changed=motionFrames({count:2,shape:2})[0];
  const update=engine.observe({...changed,timeMs:300},4/3);
  assert.equal(update.previewChecked,true);assert.ok(!update.preview&&!update.result);
});
test('slow camera rates still require ten observed frames and never double-commit a held word',()=>{
  const recorded=motionFrames({count:150,step:1000/30});
  for(const step of [100,1000/15,1000/30]){
    const engine=createLiveRecognizer(buildDictionary([sign('hello',recorded)]));
    const updates=motionFrames({count:50,step}).map((frame,index)=>({index,...engine.observe(frame,4/3)}));
    const commits=updates.filter(u=>u.result?.candidate);assert.equal(commits.length,1);assert.ok(commits[0].index>=9);
  }
});
test('ambiguous labels, unknowns and shared prefixes cannot show provisional guesses',()=>{
  const frames=motionFrames({count:150,step:1000/30});
  for(const signs of [[sign('a',frames),sign('b',frames)],[sign('different',motionFrames({count:150,step:1000/30,shape:4}))],[sign('static',frames),sign('later',motionFrames({count:150,step:1000/30,movement:'right'}))]]){
    const engine=createLiveRecognizer(buildDictionary(signs));
    for(const frame of frames.slice(0,25)){const update=engine.observe(frame,4/3);assert.ok(!update.preview&&!update.result?.candidate);}
  }
});
test('a complete repeated motion commits faster, while a partial sweep cannot preview',()=>{
  const dictionary=buildDictionary([sign('wave',repeatedMotionFrames())]);
  const frames=repeatedMotionFrames(1),last=frames.at(-1);
  frames.push(...Array.from({length:20},(_,i)=>({...last,timeMs:last.timeMs+(i+1)*40})));
  const engine=createLiveRecognizer(dictionary),updates=frames.map(frame=>({at:frame.timeMs,...engine.observe(frame,4/3)}));
  const preview=updates.find(u=>u.preview),commit=updates.find(u=>u.result?.candidate);
  assert.ok(commit);if(preview)assert.ok(preview.at<commit.at);assert.ok(commit.at<=1240);assert.ok(commit.at>=900);
  if(!preview)assert.equal(commit.result.continuous,true);
  const sweep=motionFrames({count:150,step:1000/30,movement:'right'}),partial=createLiveRecognizer(buildDictionary([sign('sweep',sweep)]));
  for(const frame of sweep.slice(0,60))assert.ok(!partial.observe(frame,4/3).preview);
});
test('same-label DTW upper bounds preserve exhaustive candidate distances and margins',()=>{
  const dictionary=buildDictionary(Array.from({length:8},(_,i)=>{
    const entry=sign(`label-${i}`,motionFrames({count:90,step:1000/30,movement:i%2?'wave':'still',shape:i*.4}));
    entry.samples.push(...[.001,.004].map(noise=>encodeSampleV3(motionFrames({count:90,step:1000/30,movement:i%2?'wave':'still',shape:i*.4,noise}),metadata)));
    return entry;
  }));
  for(const early of [false,true])for(const shape of [0,.4,1.2,2.8,5]){
    const frames=motionFrames({count:40,step:1000/30,movement:shape>.2?'wave':'still',shape,noise:.002}),query=prepareSequence(frames),perLabel=new Map();
    for(const template of dictionary.templates){
      if(early&&!completeMotion(query,template.sequence))continue;
      const distance=dtwDistance(query,template.sequence);
      if(Number.isFinite(distance)&&distance<=.355&&distance<(perLabel.get(template.id)?.distance??Infinity))perLabel.set(template.id,{id:template.id,distance});
    }
    const ranked=[...perLabel.values()].sort((a,b)=>a.distance-b.distance),best=ranked[0],actual=recognizeSequence(frames,dictionary,4/3,()=>0,early);
    if(actual.candidate){assert.equal(actual.candidate.id,best.id);assert.ok(Math.abs(actual.candidate.distance-best.distance)<1e-12);assert.equal(actual.margin,ranked[1]?ranked[1].distance-best.distance:Infinity);}
    else if(actual.status==='uncertain'&&actual.alternatives)assert.deepEqual(actual.alternatives.map(a=>a.distance),ranked.slice(0,2).map(a=>a.distance));
    else if(actual.status==='unknown')assert.ok(!best||best.distance>(early?.22:.3));
  }
});
test('native video loop handles exactly scheduled frames and cancels on stop',()=>{
  let next,cancelled,number=0;const observed=[];
  const video={requestVideoFrameCallback(callback){next=callback;return ++number;},cancelVideoFrameCallback(id){cancelled=id;}};
  const stop=startVideoFrameLoop(video,(now,meta)=>observed.push([now,meta.mediaTime]));
  next(10,{mediaTime:1});next(50,{mediaTime:1.033});assert.deepEqual(observed,[[10,1],[50,1.033]]);
  const old=next;stop();assert.equal(cancelled,3);old(80,{mediaTime:1.066});assert.equal(observed.length,2);
});
test('fallback video loop cancels animation callbacks and stop inside a frame cannot reschedule',()=>{
  let next,number=0,cancelled;const video={currentTime:2};
  const options={requestFrame(callback){next=callback;return ++number;},cancelFrame(id){cancelled=id;}};
  let stop;stop=startVideoFrameLoop(video,()=>{stop();},options);next(10);assert.equal(number,1);assert.equal(cancelled,1);
  startVideoFrameLoop(video,()=>false,options);next(30);assert.equal(number,2);
});
