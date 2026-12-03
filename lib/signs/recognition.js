import { decodeLandmarkSample } from '../sign-contributions.js';
import { handFeatures, validPoints } from './features.js';

export const RECOGNITION_VERSION = 'personal-image-dtw-v2';
const MAX_FRAMES=32, MAX_SIGNS=50, MAX_SAMPLES=5;
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const mse=(a,b)=>{let sum=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i];sum+=d*d;}return sum/a.length;};

// Image pose/motion always remain available. Real SDK world shape is an
// additional channel only when both compared hands have it; never fabricate it.
export function describeFrame(frame, aspect=4/3) {
  if(!frame?.hands?.length || frame.hands.length>2) return null;
  const slots={};
  for(const hand of frame.hands){
    if(!['Left','Right'].includes(hand.handedness)||slots[hand.handedness]||!validPoints(hand.points)) return null;
    if(hand.handednessScore!=null && hand.handednessScore<.6) return null;
    if(hand.points.some(p=>p[0]<-.04||p[0]>1.04||p[1]<-.04||p[1]>1.04)) return null;
    const f=handFeatures({...hand,worldPoints:null},aspect);
    if(!f || f.imagePalmScale<.035) return null;
    const world=validPoints(hand.worldPoints)?handFeatures(hand,aspect):null;
    slots[hand.handedness]={shape:f.localShape.flat(),worldShape:world?.coordinateSource==='world'?world.localShape.flat():null,pose:[...f.orientation.x,...f.orientation.y,...f.orientation.normal],wrist:[hand.points[0][0]*aspect,hand.points[0][1]],scale:f.imagePalmScale};
  }
  return slots;
}

export function frameDistance(a,b) {
  if(!a||!b)return Infinity;
  let sum=0,count=0;
  for(const key of ['Left','Right']){
    const x=a[key],y=b[key];
    if(!x&&!y)continue;
    if(!x||!y){sum+=1;count++;continue;}
    const useWorld=x.worldShape&&y.worldShape;
    const shape=useWorld ? .3*mse(x.shape,y.shape)+.7*mse(x.worldShape,y.worldShape) : mse(x.shape,y.shape);
    sum+=.65*shape+.2*mse(x.pose,y.pose)+.15*mse(x.motion||[0,0],y.motion||[0,0]);count++;
  }
  if(a.Left&&a.Right&&b.Left&&b.Right)sum+=.15*mse(a.relation,b.relation);
  return count?Math.sqrt(sum/count):Infinity;
}

export function prepareSequence(frames, aspect=4/3) {
  if(!Array.isArray(frames)||frames.length<8||frames.length>180||!Number.isFinite(aspect)||aspect<.3||aspect>4)return null;
  let previous=-1;
  const described=[];
  for(const frame of frames){
    if(!Number.isFinite(frame.timeMs)||frame.timeMs<=previous)return null;
    previous=frame.timeMs;
    const hands=describeFrame(frame,aspect);
    if(hands)described.push({timeMs:frame.timeMs,hands});
  }
  if(described.length<8||described.length/frames.length<.8)return null;
  let supportedMs=0;
  for(let i=1;i<described.length;i++){
    const dt=described[i].timeMs-described[i-1].timeMs;
    if(dt>350)return null;
    supportedMs+=Math.min(dt,100);
  }
  if(supportedMs/(described.at(-1).timeMs-described[0].timeMs)<.8)return null;
  const scale=median(described.flatMap(f=>Object.values(f.hands).map(h=>h.scale)));
  const origins={};
  for(const frame of described)for(const [side,h] of Object.entries(frame.hands)){
    origins[side] ||= h.wrist;
    h.motion=h.wrist.map((v,i)=>(v-origins[side][i])/scale);
  }
  for(const frame of described)frame.hands.relation=frame.hands.Left&&frame.hands.Right?frame.hands.Right.wrist.map((v,i)=>(v-frame.hands.Left.wrist[i])/scale):[0,0];
  // Time-aware mild smoothing is derived only; retain the original saved points.
  for(let i=1;i<described.length;i++){
    const dt=(described[i].timeMs-described[i-1].timeMs)/1000;
    for(const side of ['Left','Right']){
      const current=described[i].hands[side],prior=described[i-1].hands[side];
      if(!current||!prior)continue;
      for(const channel of ['shape','worldShape','pose','motion']){
        const values=current[channel],old=prior[channel];
        if(!values||!old)continue;
        const speed=Math.sqrt(mse(values,old))/dt;
        const alpha=1/(1+1/(2*Math.PI*(8+speed*2)*dt));
        current[channel]=values.map((value,j)=>old[j]+alpha*(value-old[j]));
      }
    }
  }
  // Trim idle padding using changes per unit time, not per camera frame.
  let first=0,last=described.length-1;
  const changes=[];
  for(let i=1;i<described.length;i++)if(frameDistance(described[i-1].hands,described[i].hands)*100/(described[i].timeMs-described[i-1].timeMs)>.025)changes.push(i);
  if(changes.length){first=Math.max(0,changes[0]-2);last=Math.min(last,changes.at(-1)+2);}
  const active=described.slice(first,last+1);
  // Mix elapsed time with feature-path length. A brief finger change receives
  // representation even when most of the clip is a long, quiet hold.
  const path=[0];
  for(let i=1;i<active.length;i++)path.push(path.at(-1)+Math.max(0,frameDistance(active[i-1].hands,active[i].hands)-.006));
  const span=Math.max(1,active.at(-1).timeMs-active[0].timeMs),total=path.at(-1);
  const positions=active.map((f,i)=>total>.03?.4*(f.timeMs-active[0].timeMs)/span+.6*path[i]/total:(f.timeMs-active[0].timeMs)/span);
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  let cursor=0;
  const sampled=Array.from({length:MAX_FRAMES},(_,i)=>{
    const target=i/(MAX_FRAMES-1);
    while(cursor<active.length-2&&positions[cursor+1]<target)cursor++;
    const a=active[cursor].hands,b=active[Math.min(cursor+1,active.length-1)].hands;
    const t=Math.max(0,Math.min(1,(target-positions[cursor])/Math.max(1e-9,positions[Math.min(cursor+1,positions.length-1)]-positions[cursor])));
    const frame={relation:mix(a.relation,b.relation,t)};
    for(const side of ['Left','Right']){
      if(a[side]&&b[side])frame[side]={shape:mix(a[side].shape,b[side].shape,t),worldShape:a[side].worldShape&&b[side].worldShape?mix(a[side].worldShape,b[side].worldShape,t):null,pose:mix(a[side].pose,b[side].pose,t),motion:mix(a[side].motion,b[side].motion,t)};
      else if((t<.5?a:b)[side])frame[side]=(t<.5?a:b)[side];
    }
    return frame;
  });
  const signature=['Left','Right'].filter(side=>described.some(f=>f.hands[side])).join('+');
  const motion=Math.max(...described.flatMap(f=>['Left','Right'].flatMap(s=>f.hands[s]?[Math.hypot(...f.hands[s].motion)]:[])));
  return {frames:sampled,signature,motion,durationMs:described.at(-1).timeMs-described[0].timeMs};
}

export function dtwDistance(a,b,maxDistance=Infinity) {
  if(!a?.frames?.length||!b?.frames?.length||a.signature!==b.signature)return Infinity;
  if((a.motion<.18&&b.motion>.6)||(b.motion<.18&&a.motion>.6))return Infinity;
  const n=a.frames.length,m=b.frames.length,band=Math.max(6,Math.abs(n-m));
  let previous=new Float64Array(m+1).fill(Infinity),row=new Float64Array(m+1);previous[0]=0;
  const limit=maxDistance*Math.max(n,m);
  for(let i=1;i<=n;i++){
    row.fill(Infinity);let minimum=Infinity;
    for(let j=Math.max(1,i-band);j<=Math.min(m,i+band);j++){
      row[j]=frameDistance(a.frames[i-1],b.frames[j-1])+Math.min(previous[j],row[j-1],previous[j-1]);
      minimum=Math.min(minimum,row[j]);
    }
    // All future local costs are non-negative: this bound cannot hide a match.
    if(minimum>limit)return Infinity;
    [previous,row]=[row,previous];
  }
  return previous[m]/Math.max(n,m);
}

function groupedSigns(signs) {
  const groups=new Map();
  for(const sign of (signs||[]).slice(0,MAX_SIGNS)){
    const key=[sign.meaning,sign.gloss].map(value=>String(value||'').trim().normalize('NFC').toLowerCase()).join('\0');
    if(!groups.has(key))groups.set(key,{...sign,samples:[]});
    const grouped=groups.get(key);
    grouped.samples.push(...(sign.samples||[]).slice(0,Math.max(0,MAX_SAMPLES-grouped.samples.length)));
  }
  return [...groups.values()];
}

export function buildDictionary(signs) {
  const templates=[], skipped=[];
  for(const sign of groupedSigns(signs)){
    let usable=0;
    for(const sample of (sign.samples||[]).slice(0,MAX_SAMPLES)){
      try{
        const sequence=prepareSequence(decodeLandmarkSample(sample),sample.aspectRatio||4/3);
        if(sequence){templates.push({id:String(sign._id),meaning:sign.meaning,gloss:sign.gloss,sequence});usable++;}
      }catch{/* A corrupt/unsupported example cannot become a template. */}
    }
    if(!usable)skipped.push({id:String(sign._id),meaning:sign.meaning});
  }
  return {version:RECOGNITION_VERSION,templates,skipped,signCount:new Set(templates.map(t=>t.id)).size};
}

export async function buildDictionaryAsync(signs,isCurrent=()=>true) {
  const templates=[],skipped=[];
  for(const sign of groupedSigns(signs)){
    if(!isCurrent())return null;
    const part=buildDictionary([sign]);templates.push(...part.templates);skipped.push(...part.skipped);
    // Yield between signs, instead of holding the UI for the entire dictionary.
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return isCurrent()?{version:RECOGNITION_VERSION,templates,skipped,signCount:new Set(templates.map(t=>t.id)).size}:null;
}

export function recognizeSequence(frames,dictionary,aspect=4/3,clock=()=>performance.now()) {
  const start=clock(),query=prepareSequence(frames,aspect);
  const finish=value=>({...value,latencyMs:Math.max(0,clock()-start),version:RECOGNITION_VERSION});
  if(!query)return finish({status:'quality',candidate:null});
  const perLabel=new Map();
  // At most 250 templates × 32 frames × a 13-cell band. Precomputed dictionary.
  for(const template of dictionary.templates){
    const distance=dtwDistance(query,template.sequence,.355);
    if(!Number.isFinite(distance))continue;
    const prior=perLabel.get(template.id);
    if(!prior||distance<prior.distance)perLabel.set(template.id,{id:template.id,meaning:template.meaning,gloss:template.gloss,distance});
  }
  const ranked=[...perLabel.values()].sort((a,b)=>a.distance-b.distance),best=ranked[0];
  if(!best||best.distance>.3)return finish({status:'unknown',candidate:null});
  const margin=ranked[1]?ranked[1].distance-best.distance:Infinity;
  if(margin<.055)return finish({status:'uncertain',candidate:null,alternatives:ranked.slice(0,2)});
  // Uncalibrated distance, NOT probability. The UI appends only accepted candidates.
  return finish({status:'candidate',candidate:best,margin,requiresConfirmation:false});
}
