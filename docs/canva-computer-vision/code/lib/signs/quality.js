import { handFeatures, validPoints } from './features.js';
export const QUALITY_VERSION = 'capture-quality-v1';
export const VARIATIONS = ['front', 'front-repeat', 'slight-left', 'slight-right', 'distance', 'natural'];
export function validateConfiguration(config) {
  if (!config || ![1,2,'auto'].includes(config.requiredHands) || !['either','Left','Right'].includes(config.hand) || ([2,'auto'].includes(config.requiredHands) && config.hand !== 'either')) throw new Error('Choose one hand, a specific hand, or both hands.');
  return { requiredHands: config.requiredHands, hand: config.hand };
}
export function frameQuality(frame, config, previous, aspectRatio = 4/3) {
  validateConfiguration(config);
  const automatic = config.requiredHands === 'auto';
  const hands = frame?.hands || [];
  if (!hands.length) return { usable:false, code:'missing', message: config.requiredHands === 2 ? 'Both hands must be visible.' : 'Move your hand into the camera frame.' };
  if (!automatic && hands.length !== config.requiredHands) return { usable:false, code:'hand-count', message: config.requiredHands === 2 ? 'Both hands must be visible.' : 'Only the selected hand should be in the camera frame.' };
  if (!automatic && (hands.some(h => !['Left','Right'].includes(h.handedness)) || new Set(hands.map(h => h.handedness)).size !== hands.length)) return { usable:false, code:'identity', message:'Turn your palms toward the camera so each hand can be tracked.' };
  if (config.hand !== 'either' && !hands.some(h => h.handedness === config.hand)) return { usable:false, code:'required-hand', message:`Move your ${config.hand.toLowerCase()} hand into the camera frame.` };
  for (const hand of hands) {
    if (!validPoints(hand.points)) return { usable:false, code:'invalid', message:'Hand landmarks are incomplete. Please try again.' };
    if (automatic && (hand.points.filter(([x,y]) => x < 0 || x > 1 || y < 0 || y > 1).length > 4 || hand.points.some(([x,y]) => x < -.1 || x > 1.1 || y < -.1 || y > 1.1))) return {usable:false,code:'clipped',message:'Move your whole hand into the picture.'};
    if (!automatic && hand.points.some(([x,y,z]) => x < .01 || x > .99 || y < .01 || y > .99 || Math.abs(z) > 1.5)) return { usable:false, code:'clipped', message:'Keep your whole hand inside the camera frame.' };
    const feature = handFeatures(hand, aspectRatio);
    const palmSize = Math.hypot((hand.points[9][0]-hand.points[0][0])*aspectRatio,hand.points[9][1]-hand.points[0][1]);
    if (automatic ? palmSize < .025 : !feature || feature.imagePalmScale < .035) return { usable:false, code:'visibility', message:'Move closer and keep your fingers visible.' };
    if (!automatic && Number.isFinite(hand.handednessScore) && hand.handednessScore < .6) return { usable:false, code:'identity', message:'Hold your hands clearly in view.' };
    const prior = previous?.hands?.find(h => h.handedness === hand.handedness);
    const dt = frame.timeMs - (previous?.timeMs ?? frame.timeMs);
    if (prior && dt > 0 && dt <= 400) {
      const old = handFeatures(prior, aspectRatio);
      const speed = Math.hypot((hand.points[0][0]-prior.points[0][0])*aspectRatio,hand.points[0][1]-prior.points[0][1]) / Math.max(palmSize, .035) / (dt / 1000);
      if (feature && old && (speed > 60 || feature.imagePalmScale / old.imagePalmScale > 2.5 || feature.imagePalmScale / old.imagePalmScale < .4)) return { usable:false, code:'unstable', message:'Hold your hands steady and retry the movement at a comfortable pace.' };
    }
  }
  return { usable:true, code:'ready', message:config.requiredHands === 2 ? 'Both hands are in view. Complete the whole sign.' : 'Hand in view. Complete the whole sign.' };
}
// Match the stricter recognition prerequisites without asking the user to pick a hand.
export function highRateFrameQuality(frame,config,previous,aspectRatio=4/3){
  const result=frameQuality(frame,config,previous,aspectRatio);
  if(!result.usable)return result;
  if(frame.hands.some(h=>!['Left','Right'].includes(h.handedness)||(h.handednessScore!=null&&h.handednessScore<.6))||new Set(frame.hands.map(h=>h.handedness)).size!==frame.hands.length)return {usable:false,code:'identity',message:'Hand tracking is uncertain. Show your wrists and fingers clearly.'};
  if(frame.hands.some(h=>h.points.some(([x,y])=>x<-.04||x>1.04||y<-.04||y>1.04)))return {usable:false,code:'clipped',message:'Keep your whole hand inside the picture.'};
  if(frame.hands.some(h=>!handFeatures({...h,worldPoints:null},aspectRatio)||Math.hypot((h.points[9][0]-h.points[0][0])*aspectRatio,h.points[9][1]-h.points[0][1])<.035))return {usable:false,code:'visibility',message:'Move closer and turn your hand slightly so the fingers are visible.'};
  return result;
}
export function assessSample(frames, config, { durationMs, completed = false, aspectRatio = 4/3 } = {}, {maxFrames=60,highRate=false}={}) {
  validateConfiguration(config);
  const automatic = config.requiredHands === 'auto';
  const reasons = [];
  if (!Array.isArray(frames) || frames.length < 1 || frames.length > maxFrames) return { version:automatic ? 'capture-quality-auto-v1' : QUALITY_VERSION, accepted:false, score:0, reasons:['Recording sequence is invalid.'], usableFrames:0 };
  let expectedIdentity = null;
  let previousTime = -1, usable = 0, interruptions = 0, longestGapMs = 0, lastUsable = 0, previousUsable=false, trackedDurationMs=0;
  const issues = {};
  for (let i=0;i<frames.length;i++) {
    const frame = frames[i];
    if (!Number.isFinite(frame?.timeMs) || frame.timeMs < 0 || frame.timeMs <= previousTime || frame.timeMs > durationMs || !Array.isArray(frame.hands) || frame.hands.length > 2) { reasons.push('Recording timestamps or hand frames are invalid.'); break; }
    previousTime = frame.timeMs;
    let result = (highRate?highRateFrameQuality:frameQuality)(frame, config, frames[i-1], aspectRatio);
    if (result.usable) {
      const identity = frame.hands.map(hand => hand.handedness).sort().join(',');
      if (!automatic && expectedIdentity && expectedIdentity !== identity) result = { usable:false, code:'identity' };
      else expectedIdentity = identity;
    }
    if(highRate){
      if(i>0)trackedDurationMs+=Math.min(100,frame.timeMs-frames[i-1].timeMs)*(Number(previousUsable)+Number(result.usable))/2;
      else if(result.usable)trackedDurationMs+=Math.min(50,frame.timeMs);
    }
    if (result.usable) { usable++; longestGapMs=Math.max(longestGapMs,frame.timeMs-lastUsable); lastUsable=frame.timeMs; }
    else { issues[result.code]=(issues[result.code]||0)+1; if(i===0 || (highRate?previousUsable:frameQuality(frames[i-1],config,frames[i-2],aspectRatio).usable)) interruptions++; }
    previousUsable=result.usable;
  }
  longestGapMs=Math.max(longestGapMs, durationMs-lastUsable);
  if(highRate&&previousUsable)trackedDurationMs+=Math.min(50,Math.max(0,durationMs-frames.at(-1).timeMs));
  const temporalCoverage=Number.isFinite(durationMs)&&durationMs>0?Math.min(1,trackedDurationMs/durationMs):0;
  const coverage=highRate?Math.min(usable/frames.length,temporalCoverage):usable/frames.length;
  if(highRate && automatic){
    if(usable<Math.ceil(durationMs/100))reasons.push('Camera tracking is too slow. Improve lighting or close other camera apps and retry.');
    if(coverage<.8 || longestGapMs>500)reasons.push('Keep your hands visible throughout the recording.');
  }
  if (!completed) reasons.push('Recording was interrupted or incomplete. Please retry.');
  if (!Number.isFinite(durationMs) || durationMs < 2000 || durationMs > 6000) reasons.push('Record a complete sign lasting 2–6 seconds.');
  if (frames[0]?.timeMs > 250 || durationMs-frames.at(-1)?.timeMs > 250) reasons.push('Recording start or end is missing.');
  if (usable < (automatic ? 10 : 20)) reasons.push('Not enough usable hand frames. Please retry.');
  if (coverage < (automatic ? .65 : .85)) reasons.push('Recording quality is insufficient. Keep the required hands fully visible and retry.');
  if (longestGapMs > (automatic ? 1000 : 400) || interruptions > (automatic ? 6 : 3)) reasons.push('Tracking was interrupted for too long. Please try again.');
  return { version:highRate?'capture-quality-high-rate-v1':automatic ? 'capture-quality-auto-v1' : QUALITY_VERSION, accepted:reasons.length===0, score:Math.round(coverage*100), coverage, ...(highRate?{trackedDurationMs,temporalCoverage}:{}),usableFrames:usable, observedFrames:frames.length, interruptions, longestGapMs, issues, reasons };
}

// Show one actionable reason instead of stacking correlated technical failures.
export function sampleFeedback(quality) {
  if (quality.accepted) return 'Recording ready. Play it back, then save your gesture.';
  if (quality.reasons?.some(reason=>reason.startsWith('Camera tracking is too slow'))) return 'Camera tracking is too slow. Improve lighting or close other camera apps and retry.';
  if (!quality.usableFrames) return 'We could not see your hands. Keep them inside the picture and record again.';
  if (quality.issues?.identity) return 'Hand tracking was uncertain. Keep both wrists and fingers clearly visible and retry.';
  if (quality.issues?.clipped) return 'Part of your hand left the picture. Move back slightly and try again.';
  if (quality.longestGapMs > 1000) return 'We lost sight of your hands. Keep them visible through the whole movement and try again.';
  return 'We could not record the full movement clearly. Try again in good light, at a comfortable pace.';
}
