// Synthetic module timings only. Does not measure a webcam or MediaPipe inference.
import { performance } from 'node:perf_hooks';
import { cpus } from 'node:os';
import { handFeatures } from '../lib/signs/features.js';
import { assessSample } from '../lib/signs/quality.js';
import { encodeSampleV2 } from '../lib/signs/sample-v2.js';
const points=Array.from({length:21},(_,i)=>[.3+(i%4)*.025,.65-Math.floor(i/4)*.03,.01]);points[0]=[.3,.7,0];points[9]=[.32,.5,.01];points[5]=[.25,.53,0];points[17]=[.4,.54,.02];
const hands=['Left','Right'].map(handedness=>({handedness,handednessScore:.98,points,worldPoints:points.map(p=>p.map(v=>v*.1))}));
const frames=Array.from({length:50},(_,i)=>({timeMs:i*100,hands}));
const metadata={configuration:{requiredHands:2,hand:'either'},durationMs:5000,completed:true,variation:'front',createdAt:new Date().toISOString(),aspectRatio:4/3,reviewed:true};
function measure(work){const times=[];for(let i=0;i<20;i++)work();for(let i=0;i<100;i++){const start=performance.now();work();times.push(performance.now()-start);}times.sort((a,b)=>a-b);return {p50Ms:+times[49].toFixed(3),p95Ms:+times[94].toFixed(3)};}
console.log(JSON.stringify({environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:cpus()[0].model},fixture:{hands:2,frames:50,durationMs:5000},featurePerHand:measure(()=>handFeatures(hands[0])),qualityPerClip:measure(()=>assessSample(frames,metadata.configuration,metadata)),encodeAndValidatePerClip:measure(()=>encodeSampleV2(frames,metadata)),binaryBytes:atob(encodeSampleV2(frames,metadata).data).length,limitations:'Synthetic Node module timings; no actual camera FPS, MediaPipe latency, browser memory or accuracy measured.'},null,2));
