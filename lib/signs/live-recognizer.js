import { createLiveSession } from './live-session.js';
import { recognizeSequence,prepareSequence,completeMotion } from './recognition.js';
import {createGestureSpotter} from './gesture-spotter.js';

// Sensor-time latency and matching CPU latency are separate quantities.
export function createLiveRecognizer(dictionary){
  let session=createLiveSession(),evidence=null;
  const spotter=createGestureSpotter(dictionary);
  const reset=()=>{session.reset();spotter.reset();evidence=null;};
  function match(frames,aspect,early){
    const result=recognizeSequence(frames,dictionary,aspect,()=>performance.now(),early);
    if(!early&&result.status==='candidate'){
      const query=prepareSequence(frames,aspect);
      if(!query||!dictionary.templates.some(t=>t.id===result.candidate.id&&completeMotion(query,t.sequence)))return {...result,status:'unknown',candidate:null};
    }
    if(result.status==='candidate'&&!spotter.canAccept()){session.finish();evidence=null;return null;}
    if(early){
      if(result.status!=='candidate'){evidence=null;return null;}
      const at=frames.at(-1).timeMs;
      if(evidence?.id!==result.candidate.id||at-evidence.lastAt>400)evidence={id:result.candidate.id,since:at,lastAt:at,count:1};
      else{evidence.count++;evidence.lastAt=at;}
      if(evidence.count<2||at-evidence.since<80)return {preview:result};
      if(!session.finish())return {preview:result};
    }
    evidence=null;
    if(result.status==='candidate')spotter.consume(frames.at(-1).timeMs,aspect);
    return {...result,early,observedMs:frames.at(-1).timeMs-frames[0].timeMs};
  }
  return {reset,observe(frame,aspect){
    const continuous=spotter.observe(frame,aspect);
    if(continuous){
      session=createLiveSession();evidence=null;
      for(const remaining of spotter.remainder())session.observe(remaining,aspect);
      return {state:'completed',result:continuous,previewChecked:true};
    }
    const update=session.observe(frame,aspect);
    const moving=update.state==='capturing'&&update.quietMs<100;
    if(moving||['no-hands','interrupted','ready'].includes(update.state))evidence=null;
    const matched=update.frames?match(update.frames,aspect,false):update.probeFrames?match(update.probeFrames,aspect,true):null;
    const result=matched?.preview?null:matched;
    return {state:result?'completed':update.state,...(result?{result}: {}),...(matched?.preview?{preview:matched.preview}:{}),previewChecked:Boolean(moving||update.frames||update.probeFrames||['no-hands','interrupted','ready','release'].includes(update.state))};
  },finish(aspect){const frames=session.finish();return frames?{state:'completed',result:match(frames,aspect,false)}:{state:'ready'};}};
}
