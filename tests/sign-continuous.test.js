import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDictionary,prepareSequence} from '../lib/signs/recognition.js';
import {createLiveRecognizer} from '../lib/signs/live-recognizer.js';
import {encodeSampleV3} from '../lib/signs/sample-v3.js';
import {motionFrames,repeatedMotionFrames} from './fixtures/sign-motion.js';
const meta={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-08T00:00:00Z',aspectRatio:4/3};
const sign=(id,frames)=>({_id:id,meaning:id,gloss:id,samples:[encodeSampleV3(frames,meta)]});
const join=(...clips)=>{let at=0;return clips.flatMap(clip=>{const result=clip.map(f=>({...f,timeMs:f.timeMs+at}));at=result.at(-1).timeMs+1000/30;return result;});};
const outputs=(engine,frames)=>frames.flatMap(frame=>{const update=engine.observe(frame,4/3);return update.result?.candidate?[{id:update.result.candidate.id,at:frame.timeMs,...update.result}]:[];});
const wave=(shape=.5,hands=1)=>motionFrames({count:31,step:1000/30,movement:'wave',shape,hands});

test('two distinct signs performed once back-to-back produce both words without any hold or release',()=>{
  const a=wave(.5),b=wave(2),dictionary=buildDictionary([sign('hello',repeatedMotionFrames()),sign('thanks',motionFrames({count:150,step:1000/30,movement:'wave',shape:2}))]);
  const result=outputs(createLiveRecognizer(dictionary),join(a,b));
  assert.deepEqual(result.map(r=>r.id),['hello','thanks']);
  assert.ok(result[0].at<=1100,'The first word must appear while the next gesture is already starting.');
});
test('two consecutive cycles of the same dynamic sign produce two words without taking hands away',()=>{
  const result=outputs(createLiveRecognizer(buildDictionary([sign('again',repeatedMotionFrames())])),repeatedMotionFrames(2));
  assert.deepEqual(result.map(r=>r.id),['again','again']);
});
test('two-handed signs and natural execution-speed differences preserve word order',()=>{
  for(const [hands,count] of [[2,31],[1,21],[1,61]]){
    const dictionary=buildDictionary([sign('first',repeatedMotionFrames(5,hands)),sign('next',motionFrames({count:150,step:1000/30,movement:'wave',shape:2,hands}))]);
    const a=motionFrames({count,step:1000/30,movement:'wave',shape:.5,hands}),b=motionFrames({count,step:1000/30,movement:'wave',shape:2,hands});
    assert.deepEqual(outputs(createLiveRecognizer(dictionary),join(a,b)).map(r=>r.id),['first','next'],JSON.stringify({hands,count}));
  }
});
test('inter-sign travel and unrelated circular movement do not become extra words',()=>{
  const a=wave(),b=wave(2),dictionary=buildDictionary([sign('first',repeatedMotionFrames()),sign('next',motionFrames({count:150,step:1000/30,movement:'wave',shape:2}))]);
  const circle=motionFrames({count:31,step:1000/30,movement:'wave',shape:4}).map((frame,i)=>({...frame,hands:frame.hands.map(hand=>({...hand,points:hand.points.map(p=>[p[0],p[1]+Math.sin(i/30*Math.PI*2)*.1,p[2]])}))}));
  assert.deepEqual(outputs(createLiveRecognizer(dictionary),join(a,circle,b)).map(r=>r.id),['first','next']);
});
test('held words and identical competing dictionaries do not produce duplicate or guessed words',()=>{
  const dictionary=buildDictionary([sign('hello',motionFrames({count:150,step:1000/30}))]);
  assert.deepEqual(outputs(createLiveRecognizer(dictionary),motionFrames({count:150,step:1000/30})).map(r=>r.id),['hello']);
  const same=repeatedMotionFrames(),ambiguous=buildDictionary([sign('one',same),sign('two',same)]);
  assert.deepEqual(outputs(createLiveRecognizer(ambiguous),repeatedMotionFrames(2)),[]);
});
test('a tracking gap cannot join two incomplete halves into a word',()=>{
  const cycle=wave(),dictionary=buildDictionary([sign('wave',repeatedMotionFrames())]);
  const gap=Array.from({length:12},(_,i)=>({timeMs:i*1000/30,hands:[]}));
  const result=outputs(createLiveRecognizer(dictionary),join(cycle.slice(0,15),gap,cycle.slice(16).map((f,i)=>({...f,timeMs:i*1000/30}))));
  assert.deepEqual(result,[]);
});
test('an unfinished movement does not become a word just because the user later holds still',()=>{
  const cycle=wave(),frames=cycle.slice(0,15),last=frames.at(-1);
  frames.push(...Array.from({length:55},(_,i)=>({...last,timeMs:last.timeMs+(i+1)*1000/30})));
  assert.deepEqual(outputs(createLiveRecognizer(buildDictionary([sign('wave',repeatedMotionFrames())])),frames),[]);
});
test('overlapping feature caches preserve exact preprocessing and never mutate recordings',()=>{
  const frames=wave(.5,2),before=JSON.stringify(frames),cache=new WeakMap();
  assert.deepEqual(prepareSequence(frames,4/3,cache),prepareSequence(frames));
  assert.deepEqual(prepareSequence(frames.slice(3),4/3,cache),prepareSequence(frames.slice(3)));
  assert.deepEqual(prepareSequence(frames,1,cache),prepareSequence(frames,1));
  assert.deepEqual(prepareSequence(frames,4/3,cache),prepareSequence(frames));
  assert.equal(JSON.stringify(frames),before);
});
test('three static poses can be shown once each in succession without taking hands off-camera',()=>{
  const a=motionFrames({count:14,step:1000/30}),b=motionFrames({count:14,step:1000/30,shape:2}),c=motionFrames({count:14,step:1000/30,shape:4});
  const dictionary=buildDictionary([sign('one',motionFrames()),sign('two',motionFrames({shape:2})),sign('three',motionFrames({shape:4}))]);
  assert.deepEqual(outputs(createLiveRecognizer(dictionary),join(a,b,c)).map(r=>r.id),['one','two','three']);
});
test('leaving a long held pose starts the next word without retrospectively duplicating the hold',()=>{
  const a=motionFrames({count:100,step:1000/30}),b=motionFrames({count:40,step:1000/30,shape:2});
  const dictionary=buildDictionary([sign('one',motionFrames()),sign('two',motionFrames({shape:2}))]);
  assert.deepEqual(outputs(createLiveRecognizer(dictionary),join(a,b)).map(r=>r.id),['one','two']);
});
