import {describeCachedFrame,prepareSequence,recognizePreparedSequence,frameDistance,dtwDistance} from './recognition.js';
import {poseChange} from './live-session.js';

// Spot complete learned movements inside a bounded stream without requiring
// quiet hands. Stronger gates than the isolated-sign fallback prevent arbitrary
// transition motion from becoming a word. No frames before a consumed boundary
// are allowed to form another complete match.
export function createGestureSpotter(dictionary) {
  const hasDynamic=dictionary.templates.some(t=>t.sequence.motion>=.18||t.sequence.excursion>.06);
  let frames=[],boundaries=[],previous=null,lastAt=-Infinity,lastProbe=-Infinity,anchor=null,moved=true,missingSince=null,consumed=-Infinity;
  let cache=new WeakMap();
  const describe=(frame,aspect)=>describeCachedFrame(frame,aspect,cache);
  const reset=()=>{frames=[];boundaries=[];previous=null;cache=new WeakMap();lastAt=-Infinity;lastProbe=-Infinity;anchor=null;moved=true;missingSince=null;consumed=-Infinity;};
  const consume=(at,aspect)=>{
    const end=frames.findLast(f=>f.timeMs<=at);
    anchor=end?describe(end,aspect):anchor;moved=false;consumed=at;
    // One boundary frame anchors the next trajectory; all newer frames survive.
    frames=frames.filter(f=>f.timeMs>=at);
    boundaries=boundaries.filter(time=>time>=at);
    if(anchor&&frames.some(f=>poseChange(describe(f,aspect),anchor)>.12))moved=true;
  };
  function strong(query,template) {
    if(frameDistance(query.frames[0],template.frames[0])>.1)return false;
    if(frameDistance(query.frames.at(-1),template.frames.at(-1))>.08)return false;
    if(template.excursion>.06&&query.excursion<template.excursion*.9)return false;
    for(const side of ['Left','Right'])for(let axis=0;axis<2;axis++){
      if(template.ranges[side][axis]>.25&&query.ranges[side][axis]<template.ranges[side][axis]*.9)return false;
      if(query.ranges[side][axis]>Math.max(.25,template.ranges[side][axis]*1.6))return false;
    }
    return true;
  }
  return {reset,consume,remainder:()=>frames.slice(),canAccept:()=>moved,
    observe(frame,aspect=4/3){
      if(!Number.isFinite(frame?.timeMs)||frame.timeMs-lastAt<32)return null;
      const current=describe(frame,aspect);lastAt=frame.timeMs;
      if(!current){
        frames=[];boundaries=[];previous=null;missingSince??=frame.timeMs;
        if(frame.timeMs-missingSince>=600){anchor=null;moved=true;}
        return null;
      }
      if(missingSince!==null||frames.length&&frame.timeMs-frames.at(-1).timeMs>350){frames=[];boundaries=[];previous=null;}
      missingSince=null;
      if(anchor&&poseChange(current,anchor)>.12)moved=true;
      if(previous&&poseChange(current,previous,false)>.12)boundaries.push(frame.timeMs);
      previous=current;
      frames.push(frame);while(frames.length>180||frame.timeMs-frames[0].timeMs>5900)frames.shift();
      boundaries=boundaries.filter(time=>time>=frames[0].timeMs).slice(-3);
      // Do not retain seconds of an already-emitted held pose. Otherwise the
      // next departure could retrospectively classify that same hold again.
      if(!moved){frames=frames.slice(-3);return null;}
      if(frames.length<10||frame.timeMs-lastProbe<64)return null;
      lastProbe=frame.timeMs;
      const started=performance.now();
      const ends=[frames.length-1,frames.length-2,frames.length-3];
      for(const end of new Set(ends)){
        if(end<9||frames[end].timeMs-consumed<240)continue;
        const departure=end<frames.length-1&&poseChange(current,describe(frames[end],aspect))>.12;
        if(!hasDynamic&&!departure)continue;
        const seen=new Set();
        const starts=[0,...boundaries.map(time=>frames.findIndex(f=>f.timeMs>=time)),...[1000,600,1600].map(duration=>Math.max(0,frames.findIndex(f=>f.timeMs>=frames[end].timeMs-duration)))];
        for(const start of starts){
          if(seen.has(start)||end-start<9||frames[end].timeMs-frames[start].timeMs<280)continue;
          seen.add(start);
          const window=frames.slice(start,end+1),query=prepareSequence(window,aspect,cache);
          if(!query)continue;
          // Reject impossible windows cheaply, but rank with the entire original
          // dictionary so pruning cannot hide a competing label or shared prefix.
          const eligible=dictionary.templates.filter(t=>(t.sequence.motion>=.18||t.sequence.excursion>.06||departure)&&strong(query,t.sequence));
          if(!eligible.length)continue;
          const match=recognizePreparedSequence(query,dictionary,()=>performance.now(),true);
          if(match.status!=='candidate'||match.candidate.distance>.12||match.margin<.1)continue;
          const complete=eligible.some(t=>t.id===match.candidate.id&&dtwDistance(query,t.sequence)<=match.candidate.distance+1e-9);
          if(!complete)continue;
          const result={...match,continuous:true,early:true,observedMs:window.at(-1).timeMs-window[0].timeMs,startMs:window[0].timeMs,endMs:window.at(-1).timeMs,latencyMs:performance.now()-started};
          consume(result.endMs,aspect);return result;
        }
      }
      return null;
    }
  };
}
