import { PREPROCESSING_VERSION, validPoints, associateHands } from './features.js';
import { assessSample, validateConfiguration, VARIATIONS } from './quality.js';
export const LANDMARK_FORMAT = 'mediapipe-21-image-world-xyz';
// Shared binary layout; each version keeps separate bounds and quality policy.
export function createSampleCodec({version,encoding,maxFrames,maxBase64,qualityProfile}) {
const names=['Left','Right','Unknown'];
const fail = () => { throw new Error(`Invalid or unsupported v${version} recording. Retry the sample.`); };
function validateFrames(frames) {
  if (!Array.isArray(frames) || frames.length<1 || frames.length>maxFrames) fail();
  let prior=-1;
  for(const f of frames){
    if(!Number.isFinite(f.timeMs)||f.timeMs<0||f.timeMs>6000||f.timeMs<=prior||!Array.isArray(f.hands)||f.hands.length>2) fail();
    prior=f.timeMs;
    for(const h of f.hands){
      if(!names.includes(h.handedness)||!validPoints(h.points)||h.points.some(p=>p.some((v,i)=>Math.abs(v)> (i===2?1.5:2))))fail();
      if(h.worldPoints!=null&&(!validPoints(h.worldPoints)||h.worldPoints.some(p=>p.some(v=>Math.abs(v)>10))))fail();
      if(h.handednessScore!=null&&(!Number.isFinite(h.handednessScore)||h.handednessScore<0||h.handednessScore>1))fail();
    }
  }
}
function base64(bytes){let result='';for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(result);}
function encode(frames, metadata) {
  validateFrames(frames);
  const size=frames.reduce((sum,f)=>sum+5+f.hands.reduce((n,h)=>n+258+(h.worldPoints?252:0),0),0);
  const bytes=new Uint8Array(size), view=new DataView(bytes.buffer);let offset=0;
  for(const frame of frames){
    view.setFloat32(offset,frame.timeMs,true);offset+=4;bytes[offset++]=frame.hands.length;
    for(const h of associateHands(frame.hands)){
      bytes[offset++]=names.indexOf(h.handedness);view.setFloat32(offset,h.handednessScore??-1,true);offset+=4;bytes[offset++]=h.worldPoints?1:0;
      for(const points of [h.points,...(h.worldPoints?[h.worldPoints]:[])])for(const point of points)for(const value of point){view.setFloat32(offset,value,true);offset+=4;}
    }
  }
  const sample={...metadata,schemaVersion:version,preprocessingVersion:PREPROCESSING_VERSION,landmarkFormat:LANDMARK_FORMAT,encoding,frameCount:frames.length,data:base64(bytes)};
  return normalize(sample);
}
function decode(sample) {
  if(sample?.schemaVersion!==version||sample.preprocessingVersion!==PREPROCESSING_VERSION||sample.landmarkFormat!==LANDMARK_FORMAT||sample.encoding!==encoding||!Number.isInteger(sample.frameCount)||sample.frameCount<1||sample.frameCount>maxFrames||typeof sample.data!=='string'||sample.data.length>maxBase64||sample.data.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(sample.data))fail();
  const raw=atob(sample.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));if(base64(bytes)!==sample.data)fail();
  const view=new DataView(bytes.buffer);let offset=0;const frames=[];
  try{
    for(let i=0;i<sample.frameCount;i++){
      const timeMs=view.getFloat32(offset,true);offset+=4;const count=view.getUint8(offset++);if(count>2)fail();const hands=[];
      for(let j=0;j<count;j++){
        const handedness=names[view.getUint8(offset++)];const score=view.getFloat32(offset,true);offset+=4;const world=view.getUint8(offset++);if(world>1||!handedness)fail();
        const readPoints=()=>Array.from({length:21},()=>Array.from({length:3},()=>{const n=view.getFloat32(offset,true);offset+=4;return n;}));
        hands.push({handedness,handednessScore:score===-1?null:score,points:readPoints(),worldPoints:world?readPoints():null});
      }frames.push({timeMs,hands});
    }
  }catch{fail();}
  if(offset!==bytes.length)fail();validateFrames(frames);return frames;
}
function normalize(sample) {
  const frames=decode(sample);
  const configuration=validateConfiguration(sample.configuration);
  if(!Number.isFinite(sample.durationMs)||sample.durationMs<0||sample.durationMs>6000||!VARIATIONS.includes(sample.variation)||typeof sample.createdAt!=='string'||!Number.isFinite(Date.parse(sample.createdAt))||!Number.isFinite(sample.aspectRatio)||sample.aspectRatio<.3||sample.aspectRatio>4||typeof sample.completed!=='boolean') fail();
  // Never trust the supplied quality score: recompute it from decoded frames.
  const quality=assessSample(frames,configuration,sample,qualityProfile);
  return {schemaVersion:version,preprocessingVersion:PREPROCESSING_VERSION,landmarkFormat:LANDMARK_FORMAT,encoding,
    frameCount:frames.length,durationMs:sample.durationMs,configuration,variation:sample.variation,createdAt:sample.createdAt,aspectRatio:sample.aspectRatio,
    completed:sample.completed,reviewed:sample.reviewed===true,quality,...(version===3?{capture:{targetHz:30,observationHz:frames.length*1000/Math.max(1,sample.durationMs),trackedHz:frames.filter(f=>f.hands.length).length*1000/Math.max(1,sample.durationMs)}}:{}),data:sample.data};
}

return {encode,decode,normalize};
}
