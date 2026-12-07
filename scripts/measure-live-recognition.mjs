import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { motionFrames,repeatedMotionFrames } from '../tests/fixtures/sign-motion.js';
import { encodeSampleV3 } from '../lib/signs/sample-v3.js';
import { buildDictionary } from '../lib/signs/recognition.js';
import { createLiveRecognizer } from '../lib/signs/live-recognizer.js';
const baseline=process.argv.find(s=>s.startsWith('--baseline='))?.slice(11);
const prior=baseline?await import(pathToFileURL(baseline)):null;
const oldSession=baseline?await import(pathToFileURL(process.argv.find(s=>s.startsWith('--session='))?.slice(10))):null;
const meta={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-04T00:00:00Z',aspectRatio:4/3};
console.log(JSON.stringify({node:process.version,cpu:os.cpus()[0]?.model,mode:baseline?'baseline':'live',source:'Synthetic fixtures; sensor timestamps, NOT webcam accuracy, inference FPS or phone latency'}));
const stationary=motionFrames({count:150,step:1000/30}),wave=motionFrames({count:150,step:1000/30,movement:'wave',shape:.5});
const hold=frames=>[...frames,...Array.from({length:30},(_,i)=>({...frames.at(-1),timeMs:frames.at(-1).timeMs+(i+1)*40}))];
for(const [name,recorded,demonstrated] of [['static',stationary,stationary],['single-movement',wave,hold(motionFrames({count:31,step:1000/30,movement:'wave',shape:.5}))],['repeated-learn',repeatedMotionFrames(),hold(repeatedMotionFrames(1))]]){
 const sign={_id:name,meaning:name,gloss:name,samples:[encodeSampleV3(recorded,meta)]};
 const started=performance.now(),dictionary=(prior?.buildDictionary||buildDictionary)([sign]),prepareMs=performance.now()-started;
 const session=oldSession?.createLiveSession(),engine=baseline?{observe(frame){const u=session.observe(frame);return {...u,result:u.frames?prior.recognizeSequence(u.frames,dictionary):null};}}:createLiveRecognizer(dictionary);
 const outputs=[],previews=[];
 for(const frame of demonstrated){const u=engine.observe(frame,4/3);if(u.preview)previews.push({atMs:frame.timeMs,id:u.preview.candidate?.id});if(u.result)outputs.push({atMs:frame.timeMs,status:u.result.status,id:u.result.candidate?.id,matchingMs:u.result.latencyMs});}
 console.log(JSON.stringify({case:name,templates:dictionary.templates.length,prepareMs,previewAtMs:previews[0]?.atMs??null,firstResult:outputs[0],candidateAtMs:outputs.find(o=>o.id)?.atMs??null,outputs:outputs.length}));
}
