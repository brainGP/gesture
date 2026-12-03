import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeSampleV3, decodeSampleV3 } from '../lib/signs/sample-v3.js';
import { encodeSampleV2, decodeSampleV2 } from '../lib/signs/sample-v2.js';
import { decodeLandmarkSample, normalizeCaptureSample, normalizeSignContribution } from '../lib/sign-contributions.js';
import { storeSample, readStoredSample } from '../lib/signs/storage.js';
import { createRecording } from '../lib/signs/recording.js';
import { buildDictionary, prepareSequence, recognizeSequence, dtwDistance, frameDistance } from '../lib/signs/recognition.js';
import { createLiveSession } from '../lib/signs/live-session.js';
import { motionFrames } from './fixtures/sign-motion.js';
const meta={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3};

test('v3 retains high-rate image/world/hand/timing details and compresses byte-exactly',async()=>{
 const frames=motionFrames({count:150,step:1000/30,hands:2,movement:'wave',noise:.001});
 frames[71].hands[0].points[8][2]=.13579;
 const sample=encodeSampleV3(frames,meta),restored=decodeSampleV3(sample);
 assert.equal(sample.schemaVersion,3);assert.equal(sample.frameCount,150);assert.equal(sample.quality.accepted,true);
 assert.equal(restored[71].hands[0].points[8][2],Math.fround(.13579));
 assert.deepEqual(restored[71].hands[1].worldPoints,frames[71].hands[1].worldPoints.map(p=>p.map(Math.fround)));
 assert.equal(restored[71].timeMs,Math.fround(frames[71].timeMs));assert.ok(sample.capture.trackedHz>=29);
 assert.deepEqual(decodeLandmarkSample(sample),restored);
 const packed=await storeSample(sample);assert.ok(packed.originalBytes>64000);assert.deepEqual(await readStoredSample(packed),sample);
 assert.equal(normalizeCaptureSample(sample).data,sample.data);
});

test('v3 limits remain explicit and v2 retains its original bounds/encoding',()=>{
 const high=motionFrames({count:150,step:1000/30}),sample=encodeSampleV3(high,meta);
 assert.throws(()=>encodeSampleV2(high,meta));assert.throws(()=>decodeSampleV2(sample));
 assert.throws(()=>encodeSampleV3(motionFrames({count:181,step:30}),meta));
 assert.throws(()=>decodeSampleV3({...sample,schemaVersion:2}));assert.throws(()=>decodeSampleV3({...sample,data:sample.data+'AAAA'}));
 const old=encodeSampleV2(motionFrames(),meta);assert.equal(decodeSampleV2(old).length,50);
 assert.equal(normalizeSignContribution({meaning:'High rate',samples:Array(5).fill(sample)}).error,undefined);
 assert.ok(normalizeSignContribution({meaning:'Mixed',samples:[old,sample,sample,sample,sample]}).error);
 const missing=encodeSampleV3(high.map((f,i)=>i>30&&i<80?{...f,hands:[]}:f),meta);assert.equal(missing.quality.accepted,false);
 const slow=encodeSampleV3(motionFrames({count:30,step:165}),meta);assert.equal(slow.quality.accepted,false);
});

test('detection-driven recording retains distinct detections and records gaps without stale poses',()=>{
 const recording=createRecording({...meta,highRate:true},0),frames=motionFrames({count:150,step:1000/30});
 for(const [i,frame] of frames.entries()){
  const latest={hands:frame.hands,detectedAt:frame.timeMs,videoTime:i};recording.observe(frame.timeMs,latest);recording.observe(frame.timeMs+1,latest);
 }
 const sample=recording.finish(5000);assert.equal(sample.frameCount,150);assert.equal(sample.quality.accepted,true);
 const missing=createRecording({...meta,highRate:true},0);missing.observe(0,{hands:frames[0].hands,detectedAt:0,videoTime:0});
 for(let i=200;i<=5000;i+=100)missing.gap(i);
 const failed=missing.finish(5000);assert.equal(failed.quality.accepted,false);assert.equal(decodeSampleV3(failed).filter(f=>f.hands.length).length,1);
 const invalid=createRecording({...meta,highRate:true},0);
 invalid.observe(100,{detectedAt:200,videoTime:1,hands:frames[0].hands});
 invalid.observe(300,{detectedAt:100,videoTime:1,hands:frames[0].hands});
 invalid.observe(300,{detectedAt:300,videoTime:NaN,hands:frames[0].hands});
 assert.equal(invalid.count,0);
 const delayed=createRecording({...meta,highRate:true},0);
 for(const [i,frame] of frames.entries())delayed.observe(frame.timeMs+25,{capturedAt:frame.timeMs,detectedAt:frame.timeMs+25,videoTime:i,hands:frame.hands});
 assert.equal(decodeSampleV3(delayed.finish(5000))[20].timeMs,Math.fround(frames[20].timeMs));
});

test('slow accumulated motion does not finish early at 30Hz; quiet hold completes at both frame rates',()=>{
 const session=createLiveSession(),frames=motionFrames({count:100,step:1000/30,movement:'right'});
 assert.ok(frames.map(f=>session.observe(f)).every(result=>result.state!=='completed'));
 let done;
 for(let i=1;i<=30;i++){const result=session.observe({...frames.at(-1),timeMs:frames.at(-1).timeMs+i*1000/30});if(result.state==='completed')done=result;}
 assert.ok(done?.frames.length>60);
 for(const step of [100,1000/30]){
  const live=createLiveSession(),results=motionFrames({count:Math.floor(2500/step),step}).map(f=>live.observe(f));
  assert.equal(results.filter(r=>r.state==='completed').length,1);
 }
});

test('feature-path sampling retains a brief articulation inside long quiet padding',()=>{
 const frames=motionFrames({count:150,step:1000/30});
 for(const i of [72,73,74])for(const point of [4,8,12,16,20])frames[i].hands[0].points[point][1]-=.16;
 const still=prepareSequence(motionFrames({count:150,step:1000/30})),active=prepareSequence(frames);
 assert.ok(active.frames.some(f=>frameDistance(f,still.frames[0])>.05));
 const sign={_id:'brief',meaning:'Богино',gloss:'Brief',samples:[encodeSampleV3(frames,meta)]};
 assert.equal(recognizeSequence(frames,buildDictionary([sign])).candidate?.id,'brief');
});

test('DTW early abandonment preserves every qualifying exact distance and competitor margin',()=>{
 for(const shape of [0,.2,1,3]){
  const a=prepareSequence(motionFrames({movement:'wave'})),b=prepareSequence(motionFrames({movement:'wave',shape}));
  const exact=dtwDistance(a,b),bounded=dtwDistance(a,b,.355);
  if(exact<=.355)assert.equal(bounded,exact);else assert.ok(bounded===Infinity||bounded===exact);
 }
});

test('high-rate samples match new takes at lower FPS and a different execution speed',()=>{
 const recorded=motionFrames({count:150,step:1000/30,movement:'wave',shape:.7});
 const dictionary=buildDictionary([{_id:'wave',meaning:'Долгион',gloss:'Wave',samples:[encodeSampleV3(recorded,meta)]}]);
 const result=recognizeSequence(motionFrames({count:50,step:85,movement:'wave',shape:.7,noise:.001}),dictionary);
 assert.equal(result.candidate?.id,'wave');assert.equal(result.requiresConfirmation,false);
 const uncertain=encodeSampleV3(recorded.map(f=>({...f,hands:f.hands.map(h=>({...h,handednessScore:.1}))})),meta);
 assert.equal(uncertain.quality.accepted,false);
});

test('high-rate quality measures lost time, not an inflated count of dense good frames',()=>{
 const frames=motionFrames({count:150,step:1000/30}).flatMap((f,i)=>{
  const phase=f.timeMs%1000;
  if(phase>=500&&phase<900)return i%3===0?[{...f,hands:[]}]:[];
  return [f];
 });
 const sample=encodeSampleV3(frames,meta);
 assert.ok(sample.quality.usableFrames/frames.length>.8);
 assert.ok(sample.quality.temporalCoverage<.8);assert.equal(sample.quality.accepted,false);
});

test('real world-shape data separates identical image projections; missing world data stays uncertain',()=>{
 const a=motionFrames({count:150,step:1000/30}),b=structuredClone(a);
 for(const frame of b)for(const j of [4,8,12,16,20])frame.hands[0].worldPoints[j][1]-=.03;
 const dictionary=buildDictionary([{_id:'a',meaning:'Эхний',gloss:'First',samples:[encodeSampleV3(a,meta)]},{_id:'b',meaning:'Дараагийн',gloss:'Second',samples:[encodeSampleV3(b,meta)]}]);
 assert.equal(recognizeSequence(b,dictionary).candidate?.id,'b');
 assert.equal(recognizeSequence(a,dictionary).candidate?.id,'a');
 const imageOnly=a.map(frame=>({...frame,hands:frame.hands.map(h=>({...h,worldPoints:null}))}));
 assert.equal(recognizeSequence(imageOnly,dictionary).status,'uncertain');
});
