import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {motionFrames,repeatedMotionFrames} from '../tests/fixtures/sign-motion.js';
import {encodeSampleV3} from '../lib/signs/sample-v3.js';
import {buildDictionary} from '../lib/signs/recognition.js';
const prior=process.argv.find(a=>a.startsWith('--engine='))?.slice(9);
const {createLiveRecognizer}=await import(prior?pathToFileURL(prior):new URL('../lib/signs/live-recognizer.js',import.meta.url));
const metadata={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-08T00:00:00Z',aspectRatio:4/3};
const sign=(id,frames)=>({_id:id,meaning:id,gloss:id,samples:[encodeSampleV3(frames,metadata)]});
const a=motionFrames({count:31,step:1000/30,movement:'wave',shape:.5}),b=motionFrames({count:31,step:1000/30,movement:'wave',shape:2});
const stream=[...a,...b.map(f=>({...f,timeMs:f.timeMs+1033.3333333333333}))];
console.log(JSON.stringify({node:process.version,cpu:os.cpus()[0]?.model,engine:prior?'v4-baseline':'continuous',source:'Deterministic landmark streams; not physical-camera accuracy or phone latency'}));
for(const count of [2,10,25,50]){
  const signs=[sign('first',repeatedMotionFrames()),sign('next',motionFrames({count:150,step:1000/30,movement:'wave',shape:2}))];
  for(let i=2;i<count;i++)signs.push(sign(`near-${i}`,motionFrames({count:150,step:1000/30,movement:'wave',shape:.5+(i-1)/(count-1)*1.5})));
  const dictionary=buildDictionary(signs),engine=createLiveRecognizer(dictionary),timings=[],words=[];
  for(const frame of stream){const started=performance.now(),u=engine.observe(frame,4/3);timings.push(performance.now()-started);if(u.result?.candidate)words.push({id:u.result.candidate.id,atMs:frame.timeMs,continuous:Boolean(u.result.continuous)});}
  timings.sort((a,b)=>a-b);
  console.log(JSON.stringify({labels:count,templates:dictionary.templates.length,frames:stream.length,words,p50ObserveMs:timings[Math.floor(timings.length*.5)],p95ObserveMs:timings[Math.floor(timings.length*.95)],maxObserveMs:timings.at(-1),totalObserveMs:timings.reduce((a,b)=>a+b,0),note:count>2?'Near-duplicate labels deliberately stress ambiguity rejection.':undefined}));
}
