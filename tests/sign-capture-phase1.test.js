import test from 'node:test';
import assert from 'node:assert/strict';
import { handFeatures, associateHands } from '../lib/signs/features.js';
import { frameQuality, assessSample, sampleFeedback } from '../lib/signs/quality.js';
import { encodeSampleV2, decodeSampleV2, normalizeSampleV2 } from '../lib/signs/sample-v2.js';
import { createRecording } from '../lib/signs/recording.js';
import { emptyRepetitions, updateRepetition } from '../lib/signs/repetitions.js';
import { createCaptureMetrics } from '../lib/signs/performance.js';
import { encodeLandmarkSample, decodeLandmarkSample, normalizeSignContribution } from '../lib/sign-contributions.js';
const one={requiredHands:1,hand:'either'}, two={requiredHands:2,hand:'either'};
export function hand(handedness='Left') {
  const points=Array.from({length:21},(_,i)=>[.3+(i%4)*.025,.65-Math.floor(i/4)*.03,.01]);
  points[0]=[.3,.7,0];points[9]=[.32,.5,.01];points[5]=[.25,.53,0];points[17]=[.4,.54,.02];
  return {handedness,handednessScore:.98,points,worldPoints:points.map(p=>p.map(v=>v*.1))};
}
const frames=(hands=[hand()])=>Array.from({length:30},(_,i)=>({timeMs:i*100,hands:structuredClone(hands)}));
const meta=(configuration=one)=>({configuration,durationMs:3000,completed:true,variation:'front',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3,reviewed:true});
const report=f=>assessSample(f,one,meta());

test('hand configuration distinguishes missing, second hand, wrong count and left/right',()=>{
 assert.equal(frameQuality({hands:[]},one).code,'missing');
 assert.equal(frameQuality({hands:[hand()]},two).code,'hand-count');
 assert.equal(frameQuality({hands:[hand(),hand('Right')]},one).code,'hand-count');
 assert.match(frameQuality({hands:[hand()]},{requiredHands:1,hand:'Right'}).message,/right hand/);
 assert.equal(frameQuality({hands:[hand()]},one).usable,true);
 assert.equal(frameQuality({hands:[hand(),hand('Right')]},two).usable,true);
});
test('rejects partial, malformed, distant and ambiguous hands; stable holds are valid',()=>{
 for(const mutation of [h=>h.points[3][0]=1.1,h=>h.points.pop(),h=>h.handedness='Unknown',h=>h.handednessScore=.2,h=>h.points=h.points.map(()=>[.5,.5,0])]){
  const h=hand();mutation(h);assert.equal(frameQuality({hands:[h]},one).usable,false);
 }
 assert.equal(report(frames()).accepted,true);
 assert.equal(assessSample(frames([hand(),hand('Right')]),two,meta(two)).accepted,true);
});
test('retains interruptions and rejects long gaps, poor coverage and incomplete timing',()=>{
 const gap=frames();for(let i=10;i<17;i++)gap[i].hands=[];
 assert.equal(report(gap).accepted,false);assert.ok(report(gap).longestGapMs>400);
 const low=frames();for(let i=0;i<30;i+=2)low[i].hands=[];
 assert.equal(report(low).accepted,false);
 const swapped=frames();for(let i=15;i<30;i++)swapped[i].hands[0].handedness='Right';assert.equal(report(swapped).accepted,false);
 assert.equal(report(frames().slice(0,8)).accepted,false);
 assert.equal(assessSample(frames(),one,{...meta(),completed:false}).accepted,false);
 assert.equal(assessSample(frames(),one,{...meta(),durationMs:1000}).accepted,false);
 const badTime=frames();badTime[3].timeMs=badTime[2].timeMs;assert.equal(report(badTime).accepted,false);
});
test('detects implausible jumps without demanding movement from a static sign',()=>{
 const prior={timeMs:100,hands:[hand()]}, current=structuredClone(prior);current.timeMs=101;
 current.hands[0].points=current.hands[0].points.map(([x,y,z])=>[x+.2,y,z]);
 assert.equal(frameQuality(current,one,prior).code,'unstable');
});
test('shape preserves rotation/scale invariance while orientation and two-hand displacement survive',()=>{
 const original=hand(), a=handFeatures(original);
 const rotated=structuredClone(original);rotated.worldPoints=original.worldPoints.map(([x,y,z])=>[-2*y+1,2*x+1,2*z]);
 const b=handFeatures(rotated);
 for(let i=0;i<21;i++)for(let j=0;j<3;j++)assert.ok(Math.abs(a.localShape[i][j]-b.localShape[i][j])<1e-8);
 assert.notDeepEqual(a.orientation,b.orientation);
 const shifted=hand('Right');shifted.points=shifted.points.map(([x,y,z])=>[x+.15,y,z]);
 assert.notDeepEqual(handFeatures(shifted).imageWrist,a.imageWrist);
 assert.deepEqual(associateHands([shifted,original]).map(h=>h.handedness),['Left','Right']);
});
test('v2 float serialization preserves world/image data, gaps and metadata; rejects versions and forgery',()=>{
 const f=frames();f[8].hands=[];
 const sample=encodeSampleV2(f,meta());
 assert.equal(sample.schemaVersion,2);assert.equal(sample.frameCount,30);assert.equal(sample.durationMs,3000);
 const decoded=decodeSampleV2(JSON.parse(JSON.stringify(sample)));
 assert.equal(decoded[8].hands.length,0);
 assert.ok(Math.abs(decoded[0].hands[0].worldPoints[9][1]-f[0].hands[0].worldPoints[9][1])<1e-6);
 assert.deepEqual(decodeLandmarkSample(sample),decoded);
 assert.throws(()=>decodeSampleV2({...sample,schemaVersion:3}),/unsupported/);
 assert.throws(()=>decodeSampleV2({...sample,data:sample.data.slice(0,-4)}),/unsupported/);
 assert.throws(()=>normalizeSampleV2({...sample,preprocessingVersion:'future'}),/unsupported/);
 const bad=encodeSampleV2(frames().map(f=>({...f,hands:[]})),meta());
 assert.equal(normalizeSampleV2({...bad,quality:{accepted:true,score:100}}).quality.accepted,false);
 const valid=encodeSampleV2(frames(),meta());
 assert.equal(normalizeSignContribution({meaning:'Test',samples:Array(5).fill(valid)}).error,undefined);
 assert.match(normalizeSignContribution({meaning:'Test',samples:Array(5).fill({...valid,reviewed:false})}).error,/Review/);
});
test('legacy v1 samples decode and submit unchanged without a fabricated v2 migration',()=>{
 const original=encodeLandmarkSample(frames().map(f=>({...f,hands:f.hands.map(h=>({handedness:h.handedness,points:h.points}))})));
 const copy=JSON.stringify(original), decoded=decodeLandmarkSample(original);
 assert.equal(decoded.length,30);assert.equal(JSON.stringify(original),copy);
 const validated=normalizeSignContribution({meaning:'Legacy',samples:Array(5).fill(original)});
 assert.equal(validated.error,undefined);assert.equal(validated.value.samples[0].schemaVersion,undefined);
});
test('retry and deletion affect only the selected repetition and preserve slot numbering',()=>{
 let slots=emptyRepetitions();const a={id:'old'},b={id:'other'},c={id:'retry'};
 slots=updateRepetition(slots,0,a);slots=updateRepetition(slots,3,b);
 const retry=updateRepetition(slots,0,c);assert.equal(retry[0],c);assert.equal(retry[3],b);assert.equal(slots[0],a);
 const removed=updateRepetition(retry,0,null);assert.equal(removed.length,5);assert.equal(removed[3],b);assert.equal(removed[0],null);
 assert.throws(()=>updateRepetition(slots,5,c));
});
test('recording observes stale/missing tracking rather than repeating previous landmarks',()=>{
 const r=createRecording({...meta(),durationMs:3000},0);
 for(let i=1;i<=30;i++)r.observe(i*100,{videoTime:i,detectedAt:i*100,hands:[hand()]});
 const sample=r.finish(3000);assert.equal(sample.quality.accepted,true);assert.equal(sample.reviewed,false);
 const missing=createRecording({...meta(),durationMs:3000},0);
 for(let i=1;i<=30;i++)missing.observe(i*100,{videoTime:1,detectedAt:100,hands:[hand()]});
 assert.equal(missing.finish(3000).quality.accepted,false);
 assert.equal(r.finish(3000,false).quality.accepted,false);
});
test('performance metrics measure elapsed detection FPS and bounded local timing summaries',()=>{
 let now=100;const m=createCaptureMetrics(()=>now);
 m.record('detection',10);m.record('detection',20);m.record('processing',2);m.record('preprocessing',3);m.record('recording',4);m.record('detection',NaN);
 now=1100;let s=m.summary();assert.equal(s.detectionFps,2);assert.equal(s.meanDetectionMs,15);assert.equal(s.processingMs,2);assert.equal(s.preprocessingMs,3);assert.equal(s.recordingMs,4);assert.equal(s.jsHeapBytes,null);assert.equal(s.droppedVideoFrames,null);
 m.videoQuality({droppedVideoFrames:2,totalVideoFrames:50});s=m.summary({usedJSHeapSize:1024});assert.equal(s.jsHeapBytes,1024);assert.equal(s.droppedVideoFrames,2);
 for(let i=0;i<200;i++)m.record('processing',1);assert.equal(m.summary().recent.processing.count,120);
});

const automatic={requiredHands:'auto',hand:'either'};
test('automatic recording follows one and two hands without a selector or fixed identity',()=>{
 const f=frames();for(let i=10;i<20;i++)f[i].hands.push(hand('Right'));
 for(let i=20;i<30;i++)f[i].hands=[hand('Right')];
 assert.equal(assessSample(f,automatic,meta(automatic)).accepted,true);
 const edge=hand();edge.points[3][0]=-.01;assert.equal(frameQuality({hands:[edge]},automatic).usable,true);
});
test('automatic recording tolerates short gaps but refuses empty footage with one clear explanation',()=>{
 const f=frames();for(let i=10;i<14;i++)f[i].hands=[];
 assert.equal(assessSample(f,automatic,meta(automatic)).accepted,true);
 const report=assessSample(f.map(frame=>({...frame,hands:[]})),automatic,meta(automatic));
 assert.equal(report.accepted,false);assert.match(sampleFeedback(report),/could not see your hands/);assert.ok(!sampleFeedback(report).includes('usable frames'));
});
