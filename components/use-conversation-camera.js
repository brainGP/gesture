'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { associateHands } from '@/lib/signs/features';
import { drawHands } from '@/lib/signs/drawing';
import { createCaptureMetrics } from '@/lib/signs/performance';

export function useConversationCamera(onFrame,onStop) {
  const videoRef=useRef(null),canvasRef=useRef(null),active=useRef(null),generation=useRef(0),busy=useRef(false);
  const callbacks=useRef({onFrame,onStop});callbacks.current={onFrame,onStop};
  const [state,setState]=useState('off'),[error,setError]=useState(''),[aspect,setAspect]=useState(4/3),[metrics,setMetrics]=useState(null);
  const stop=useCallback(()=>{
    generation.current++;busy.current=false;
    const session=active.current;active.current=null;
    if(session){cancelAnimationFrame(session.raf);clearInterval(session.timer);session.model?.close();session.stream?.getTracks().forEach(t=>t.stop());}
    if(videoRef.current)videoRef.current.srcObject=null;
    drawHands(canvasRef.current,[]);setState('off');callbacks.current.onStop?.();
  },[]);
  useEffect(()=>{
    const hidden=()=>{if(document.hidden)stop();};
    document.addEventListener('visibilitychange',hidden);
    return ()=>{document.removeEventListener('visibilitychange',hidden);stop();};
  },[stop]);
  const start=useCallback(async()=>{
    if(busy.current||active.current)return;
    busy.current=true;setState('loading');setError('');setMetrics(null);
    const attempt=++generation.current,session={};
    active.current=session;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Камер ашиглахын тулд HTTPS эсвэл localhost хаягаар нээнэ үү.');
      session.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
      if(attempt!==generation.current){session.stream.getTracks().forEach(t=>t.stop());return;}
      session.stream.getVideoTracks().forEach(track=>track.addEventListener('ended',()=>{if(attempt===generation.current){stop();setError('Камерын холболт тасарлаа. Дахин асаана уу.');}},{once:true}));
      const video=videoRef.current;
      if(!video)throw new Error('Камерын хэсэг нээгдсэнгүй. Дахин оролдоно уу.');
      video.srcObject=session.stream;await video.play();
      if(attempt!==generation.current)return;
      const ratio=video.videoWidth/video.videoHeight||4/3;setAspect(ratio);
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
      const vision=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm');
      if(attempt!==generation.current)return;
      const options={baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.62,minHandPresenceConfidence:.62,minTrackingConfidence:.62};
      let model;
      try{model=await HandLandmarker.createFromOptions(vision,options);}
      catch{model=await HandLandmarker.createFromOptions(vision,{...options,baseOptions:{...options.baseOptions,delegate:'CPU'}});}
      if(attempt!==generation.current){model.close();return;}
      session.model=model;session.metrics=createCaptureMetrics();busy.current=false;setState('on');
      session.timer=setInterval(()=>setMetrics(session.metrics.summary(performance.memory)),1000);
      let lastTime=-1,lastAt=-Infinity;
      const detect=()=>{
        if(attempt!==generation.current)return;
        const now=performance.now();
        if(video.readyState>=2&&video.currentTime!==lastTime&&now-lastAt>=32){
          lastTime=video.currentTime;lastAt=now;
          try{
            const result=model.detectForVideo(video,now);
            session.metrics.record('detection',performance.now()-now);
            const started=performance.now();
            const hands=associateHands((result.landmarks||[]).slice(0,2).map((points,index)=>({handedness:result.handedness?.[index]?.[0]?.categoryName||'Unknown',handednessScore:result.handedness?.[index]?.[0]?.score??null,points:points.map(p=>[p.x,p.y,p.z]),worldPoints:result.worldLandmarks?.[index]?.map(p=>[p.x,p.y,p.z])||null})));
            drawHands(canvasRef.current,hands);
            callbacks.current.onFrame?.({timeMs:now,hands},ratio);
            session.metrics.record('processing',performance.now()-started);
          }catch{stop();setError('Гарын хөдөлгөөн уншигдсангүй. Камераа дахин асаана уу.');return;}
        }
        session.raf=requestAnimationFrame(detect);
      };
      detect();
    }catch(cause){
      if(attempt!==generation.current){session.stream?.getTracks().forEach(t=>t.stop());return;}
      stop();
      setError(cause.name==='NotAllowedError'?'Камерын зөвшөөрөл олгогдсонгүй. Хөтөч болон төхөөрөмжийн камерын тохиргоог шалгаад дахин оролдоно уу.':cause.name==='NotReadableError'?'Камерыг өөр апп ашиглаж байна эсвэл төхөөрөмж холбогдоогүй байна.':cause.message||'Камер нээгдсэнгүй. Дахин оролдоно уу.');
    }
  },[stop]);
  return {videoRef,canvasRef,state,error,aspect,metrics,start,stop};
}
