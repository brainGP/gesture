import { describeFrame } from './recognition.js';

// Isolated signs: quiet completion, then sustained new motion or release. Tracking loss aborts
// an unfinished take; it never masquerades as successful gesture completion.
export function poseChange(current,anchor,includePosition=true){
  if(!anchor)return 0;
  if(Object.keys(current).sort().join()!==Object.keys(anchor).sort().join())return 1;
  let change=0;
  for(const side of ['Left','Right'])if(current[side]&&anchor[side]){
    const a=current[side],b=anchor[side];
    change=Math.max(change,includePosition?Math.hypot(...a.wrist.map((v,i)=>v-b.wrist[i]))/a.scale:0,Math.sqrt(a.shape.reduce((sum,v,i)=>sum+(v-b.shape[i])**2,0)/63),Math.sqrt(a.pose.reduce((sum,v,i)=>sum+(v-b.pose[i])**2,0)/9));
    if(a.worldShape&&b.worldShape)change=Math.max(change,Math.sqrt(a.worldShape.reduce((sum,v,i)=>sum+(v-b.worldShape[i])**2,0)/63));
  }
  return change;
}
export function createLiveSession() {
  let frames=[],waiting=false,missingSince=null,lastAt=-Infinity,quietSince=null,quietAnchor=null,heldPose=null,lastPose=null,transitionSince=null,transition=[],lastProbe=-Infinity;
  const reset=()=>{lastProbe=-Infinity;frames=[];waiting=false;missingSince=null;lastAt=-Infinity;quietSince=null;quietAnchor=null;heldPose=null;lastPose=null;transitionSince=null;transition=[];};
  const finish=()=>{
    if(waiting||frames.length<10)return null;
    const result=frames;frames=[];waiting=true;quietSince=null;quietAnchor=null;heldPose=lastPose;transitionSince=null;transition=[];
    return result;
  };
  return {reset,finish,observe(frame,aspect=4/3){
    if(!Number.isFinite(frame?.timeMs)||frame.timeMs-lastAt<32)return {state:waiting?'release':'ready'};
    lastAt=frame.timeMs;
    const current=describeFrame(frame,aspect);
    if(!current){
      transitionSince=null;transition=[];
      missingSince??=frame.timeMs;
      if(waiting&&frame.timeMs-missingSince>=600){reset();return {state:'ready'};}
      if(!waiting&&frames.length&&frame.timeMs-missingSince>=300){frames=[];quietSince=null;quietAnchor=null;return {state:'interrupted'};}
      return {state:waiting?'release':'no-hands'};
    }
    lastPose=current;missingSince=null;
    if(waiting){
      // A sustained change starts the next isolated sign without a confirmation
      // click or taking hands off-camera. A held pose cannot emit repeatedly.
      if(poseChange(current,heldPose)>.12){
        transitionSince??=frame.timeMs;transition.push(frame);
        if(transition.length>10)transition.shift();
        if(frame.timeMs-transitionSince>=160&&transition.length>=3){
          frames=transition;transition=[];transitionSince=null;waiting=false;heldPose=null;quietAnchor=current;quietSince=frame.timeMs;
          return {state:'capturing',durationMs:frame.timeMs-frames[0].timeMs};
        }
      }else{transitionSince=null;transition=[];}
      return {state:'release'};
    }
    if(!quietAnchor||poseChange(current,quietAnchor)>.07){quietSince=frame.timeMs;quietAnchor=current;}
    quietSince??=frame.timeMs;
    frames.push({timeMs:frame.timeMs,hands:frame.hands});
    const duration=frame.timeMs-frames[0].timeMs;
    if((duration>=1200&&frame.timeMs-quietSince>=650)||duration>=4900){
      const completed=finish();return {state:'completed',frames:completed};
    }
    // Probe an observed endpoint before the conservative completion fallback.
    // Recognition decides whether the complete saved pattern is present.
    const probe=duration>=240&&frames.length>=8&&frame.timeMs-quietSince>=100&&frame.timeMs-lastProbe>=80;
    if(probe)lastProbe=frame.timeMs;
    return {state:'capturing',durationMs:duration,quietMs:frame.timeMs-quietSince,...(probe?{probeFrames:frames.slice()}: {})};
  }};
}
