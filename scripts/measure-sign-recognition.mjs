import os from 'node:os';
import { motionFrames } from '../tests/fixtures/sign-motion.js';
import { encodeSampleV2 } from '../lib/signs/sample-v2.js';
import { encodeSampleV3 } from '../lib/signs/sample-v3.js';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const argument=process.argv.slice(2).find(value=>!value.startsWith('--')),highRate=process.argv.includes('--high-rate');
const implementation=argument?pathToFileURL(resolve(argument)):new URL('../lib/signs/recognition.js',import.meta.url);
const capture=highRate?{count:150,step:1000/30}:{};
const {buildDictionary,recognizeSequence,RECOGNITION_VERSION}=await import(implementation.href);
console.log(JSON.stringify({node:process.version,platform:process.platform,cpu:os.cpus()[0]?.model,source:'synthetic fixtures, not held-out webcam accuracy/FPS',recognitionVersion:RECOGNITION_VERSION,captureHz:highRate?30:10,hands:1}));
for(const count of [10,25,50]){
 const signs=Array.from({length:count},(_,i)=>{const frames=motionFrames({shape:i/count,movement:'wave',noise:.001,...capture});const sample=(highRate?encodeSampleV3:encodeSampleV2)(frames,{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3});return {_id:String(i),meaning:String(i),gloss:String(i),samples:Array(5).fill(sample)};});
 const start=performance.now(),dictionary=buildDictionary(signs),prepareMs=performance.now()-start;
 if(dictionary.signCount!==count)throw new Error('The selected recognizer does not support these samples.');
 const durations=[];for(let i=0;i<15;i++){const result=recognizeSequence(motionFrames({movement:'wave',shape:.5,noise:.002,...capture}),dictionary);if(i>=5)durations.push(result.latencyMs);}
 durations.sort((a,b)=>a-b);console.log(JSON.stringify({signs:count,templates:dictionary.templates.length,prepareMs,p50Ms:durations[4],p95Ms:durations[9]}));
}
