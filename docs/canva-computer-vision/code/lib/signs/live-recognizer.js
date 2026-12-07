import { createLiveSession } from './live-session.js';
import { recognizeSequence } from './recognition.js';

// Sensor-time latency and matching CPU latency are separate quantities.
export function createLiveRecognizer(dictionary){
  const session=createLiveSession();let evidence=null;
  const reset=()=>{session.reset();evidence=null;};
  function match(frames,aspect,early){
    const result=recognizeSequence(frames,dictionary,aspect,()=>performance.now(),early);
    if(early){
      if(result.status!=='candidate'){evidence=null;return null;}
      const at=frames.at(-1).timeMs;
      if(evidence?.id!==result.candidate.id||at-evidence.lastAt>400)evidence={id:result.candidate.id,since:at,lastAt:at,count:1};
      else{evidence.count++;evidence.lastAt=at;}
      if(evidence.count<2||at-evidence.since<120)return null;
      session.finish();
    }
    evidence=null;
    return {...result,early,observedMs:frames.at(-1).timeMs-frames[0].timeMs};
  }
  return {reset,observe(frame,aspect){
    const update=session.observe(frame,aspect);
    if(['no-hands','interrupted','ready'].includes(update.state))evidence=null;
    const result=update.frames?match(update.frames,aspect,false):update.probeFrames?match(update.probeFrames,aspect,true):null;
    return {state:result?'completed':update.state,...(result?{result}: {})};
  },finish(aspect){const frames=session.finish();return frames?{state:'completed',result:match(frames,aspect,false)}:{state:'ready'};}};
}
