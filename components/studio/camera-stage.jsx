'use client';
import { Camera, Square } from 'lucide-react';

// Presentation only. Each consumer keeps its own model/stream lifecycle.
export function CameraStage({videoRef,canvasRef,active=false,busy=false,onStart,onStop,startLabel='Start camera',stopLabel='Stop camera',loadingLabel='Starting…',startDisabled=false,hideControls=false,aspect=4/3,className='',videoLabel='Camera preview',canvasLabel='Hand landmarks',children}){
  return <div className={`camera-stage ${className}`} style={{aspectRatio:aspect}}>
    <video ref={videoRef} className="camera-stage-video" muted autoPlay playsInline aria-label={videoLabel}/>
    <canvas ref={canvasRef} className="camera-stage-canvas" aria-label={canvasLabel}/>
    {!active&&!busy&&<div className="camera-stage-idle" aria-hidden="true"><Camera size={46} strokeWidth={1}/></div>}
    {children}
    {!hideControls&&!active&&onStart&&<div className="camera-stage-center"><button type="button" className="studio-camera-start" onClick={onStart} disabled={busy||startDisabled}><Camera size={20}/><span>{busy?loadingLabel:startLabel}</span></button></div>}
    {!hideControls&&active&&onStop&&<button type="button" className="studio-camera-stop" onClick={onStop} aria-label={stopLabel} title={stopLabel}><Square size={15}/></button>}
  </div>;
}

export function CameraCountdown({value,label}){
  return <div className="studio-countdown" role="status" aria-live="polite"><b key={value}>{value}</b>{label&&<span>{label}</span>}</div>;
}
