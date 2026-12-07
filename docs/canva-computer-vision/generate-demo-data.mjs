// Synthetic teaching media, not webcam measurements. Uses actual project code.
import {writeFile} from 'node:fs/promises';
import {classifyHand} from '../../lib/hand-recognition.js';
import {encodeSampleV3} from '../../lib/signs/sample-v3.js';
import {buildDictionary} from '../../lib/signs/recognition.js';
import {createLiveRecognizer} from '../../lib/signs/live-recognizer.js';
// Same geometric construction as tests/hand-recognition.test.js; synthetic.
const point=(x,y,z=0)=>({x,y,z});
function hand(extended=[]){
 const p=Array.from({length:21},()=>point(0,0));
 const thumb=extended.includes(0)?[[-.18,.18],[-.32,.22],[-.46,.32],[-.6,.42]]:[[-.18,.18],[-.22,.25],[-.12,.32],[-.04,.3]];
 thumb.forEach(([x,y],i)=>p[i+1]=point(x,y));
 [-.12,-.04,.04,.12].forEach((x,i)=>{
  const [a,b,c,d]=[[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]][i];
  p[a]=point(x,.38);p[b]=point(x,.55);p[c]=point(x,extended.includes(i+1)?.72:.44);p[d]=point(x,extended.includes(i+1)?.89:.37);
 });return p;
}
const rps=[['Даавуу','paper',[0,1,2,3,4]],['Хайч','scissors',[1,2]],['Чулуу','rock',[]]].map(([label,id,extended])=>{const points=hand(extended),result=classifyHand(points,'rps');if(result.id!==id)throw Error('fixture mismatch');return {label,id,points,result,bits:Array.from({length:5},(_,i)=>Number(extended.includes(i))).join('')};});
const waveFrames=count=>Array.from({length:count},(_,i)=>({timeMs:i*1000/30,hands:[{handedness:'Left',handednessScore:.98,points:hand([0,1,2,3,4]).map(p=>[.55+p.x*.45+Math.sin(i/(count-1)*Math.PI*2)*.08,.8-p.y*.6,p.z]),worldPoints:hand([0,1,2,3,4]).map(p=>[p.x*.1,p.y*.1,p.z*.1])}]}));
const recorded=waveFrames(150);
const query=waveFrames(31);
for(let i=0;i<30;i++)query.push({...query[30],timeMs:query[30].timeMs+(i+1)*40});
const sample=encodeSampleV3(recorded,{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-07T00:00:00Z',aspectRatio:4/3});
const dictionary=buildDictionary([{_id:'hello',meaning:'Сайн уу',gloss:'Hello',samples:[sample]}]);
const engine=createLiveRecognizer(dictionary),events=[];
for(const frame of query){const update=engine.observe(frame,4/3);if(update.result)events.push({timeMs:frame.timeMs,...update.result});}
await writeFile(new URL('./evidence/demo-data.json',import.meta.url),JSON.stringify({warning:'SYNTHETIC, NOT WEBCAM ACCURACY',rps,conversation:{recorded,query,events,schemaVersion:sample.schemaVersion,frameCount:sample.frameCount}},null,2));
console.log(JSON.stringify({rps:rps.map(r=>r.result.id),events:events.map(e=>({at:e.timeMs,status:e.status,label:e.candidate?.meaning})),note:'Synthetic self-match; no real camera.'}));
