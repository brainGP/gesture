import {isValidMove} from './game-rules.js';
import {classifyHand} from './hand-recognition.js';

export function readGameGesture(result,game) {
  const points=result?.landmarks?.[0];
  if(!Array.isArray(points)||points.length<21)return null;
  if(points.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)||p.x<-.06||p.x>1.06||p.y<-.06||p.y>1.06))return null;
  if(Math.hypot(points[9].x-points[0].x,points[9].y-points[0].y)<.035)return null;
  const score=result.handedness?.[0]?.[0]?.score;
  if(Number.isFinite(score)&&score<.6)return null;
  return classifyHand(points,game,result.worldLandmarks?.[0]);
}

// Real observed support, not wall time since an arbitrary first frame. A brief
// tracking wobble cannot erase a good hold or lock a previous pose during change.
export function createGameGestureLock() {
  let context=null,enabled=false,lastAt=null,lastId=null,candidate=null,run=null,history=[],locked=false;
  const clear=()=>{lastAt=null;lastId=null;candidate=null;run=null;history=[];locked=false;};
  const reset=()=>{clear();context=null;enabled=false;};
  function observe({move,at,game,key,active}) {
    if(context!==key||enabled!==Boolean(active)){clear();context=key;enabled=Boolean(active);}
    if(!Number.isFinite(at))return {move:null,progress:0,lock:false};
    if(locked)return {move:candidate?.move||null,progress:100,lock:false};
    if(lastAt!==null&&at<=lastAt)return {move:candidate?.move||null,progress:0,lock:false};
    if(lastAt!==null&&at-lastAt>250)clear();
    const dt=lastAt===null?0:Math.min(100,at-lastAt);
    const usable=move&&isValidMove(game,move.id)&&Number.isFinite(move.confidence)&&move.confidence>=55;
    const id=usable?move.id:null;
    history.push({id,at,confidence:usable?move.confidence:0});history=history.filter(h=>at-h.at<=240);
    if(id){
      if(run?.id===id){run.frames++;run.support+=lastId===id?dt:0;}
      else run={id,since:at,frames:1,support:0,move};
      if(!candidate)candidate={id,move,support:0,frames:1,lastSeen:at};
      else if(candidate.id===id){candidate.support+=lastId===id?dt:0;candidate.frames++;candidate.move=move;candidate.lastSeen=at;}
      else if(at-run.since>=80&&run.frames>=2)candidate={id,move,support:run.support,frames:run.frames,lastSeen:at};
    }else{
      run=null;
      if(candidate&&at-candidate.lastSeen>150)candidate=null;
    }
    lastAt=at;lastId=id;
    if(!active||locked)return {move:candidate?.move||move||null,progress:0,lock:false};
    if(!candidate)return {move:move||null,progress:0,lock:false,uncertain:!usable};
    const votes=history.filter(h=>h.id===candidate.id),dominance=votes.length/history.length;
    const mean=votes.reduce((sum,h)=>sum+h.confidence,0)/Math.max(1,votes.length);
    const fast=mean>=80&&move?.confidence>=75,target=fast?320:500,minFrames=fast?6:8;
    const lock=id===candidate.id&&dominance>=.8&&votes.length>=2&&candidate.frames>=minFrames&&candidate.support>=target;
    if(lock)locked=true;
    return {move:candidate.move,progress:lock?100:Math.min(99,Math.round(candidate.support/target*100)),lock,uncertain:!usable};
  }
  return {observe,reset};
}
