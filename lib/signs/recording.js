import { encodeSampleV2 } from './sample-v2.js';
import { encodeSampleV3, HIGH_RATE_MAX_FRAMES } from './sample-v3.js';
// One bounded recording. Every observation is retained, including absent/stale tracking.
export function createRecording({ configuration, variation, aspectRatio, durationMs, createdAt = new Date().toISOString(), highRate=false }, startedAt) {
  if(highRate)return createHighRateRecording({configuration,variation,aspectRatio,durationMs,createdAt},startedAt);
  const frames=[]; let lastVideoTime=-1;
  return {
    observe(now, latest) {
      const timeMs=Math.round(now-startedAt);
      if(timeMs<0||timeMs>6000||frames.length>=60||timeMs<=(frames.at(-1)?.timeMs??-1))return;
      const fresh=latest && now-latest.detectedAt<=200 && latest.videoTime!==lastVideoTime;
      frames.push({timeMs,hands:fresh?latest.hands:[]});
      if(fresh)lastVideoTime=latest.videoTime;
    },
    finish(now, completed = true) {
      return encodeSampleV2(frames, {configuration,variation,aspectRatio,createdAt,durationMs:Math.round(now-startedAt),completed:completed && now-startedAt>=durationMs-50,reviewed:false});
    },
    get count(){return frames.length;}
  };
}

function createHighRateRecording(metadata,startedAt){
  const frames=[];let lastVideoTime=-1,lastDetection=-Infinity;
  const append=(timeMs,hands)=>{
    if(timeMs<0||timeMs>metadata.durationMs||frames.length>=HIGH_RATE_MAX_FRAMES||timeMs<=(frames.at(-1)?.timeMs??-1))return;
    frames.push({timeMs,hands});
  };
  return {
    observe(now,latest){
      if(!latest||!Number.isFinite(latest.detectedAt)||!Number.isFinite(latest.videoTime)||now-latest.detectedAt>100||latest.detectedAt>now||latest.videoTime===lastVideoTime||latest.detectedAt<=lastDetection)return;
      const capturedAt=latest.capturedAt??latest.detectedAt;
      if(!Number.isFinite(capturedAt)||capturedAt>latest.detectedAt)return;
      lastVideoTime=latest.videoTime;lastDetection=latest.detectedAt;
      // Keep actual detection timing and untouched coordinates, never repeat a pose.
      append(capturedAt-startedAt,latest.hands);
    },
    gap(now){
      if(now-Math.max(lastDetection,startedAt)>=150 && now-startedAt-(frames.at(-1)?.timeMs??0)>=100)append(now-startedAt,[]);
    },
    finish(now,completed=true){
      const elapsed=Math.round(now-startedAt);
      return encodeSampleV3(frames,{...metadata,durationMs:elapsed,completed:completed&&elapsed>=metadata.durationMs-50,reviewed:false});
    },
    get count(){return frames.length;}
  };
}
