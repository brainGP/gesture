export function createCaptureMetrics(clock = () => performance.now()) {
  let start = clock(), detections=0, detectionMs=0, processingMs=0, preprocessingMs=0, recordingMs=0;
  let droppedFrames=null, decodedFrames=null;
  const timings = { detection:[], processing:[], preprocessing:[], recording:[] };
  const record = (type, ms) => {
    if (!Number.isFinite(ms) || ms < 0 || !timings[type]) return;
    timings[type].push(ms); if (timings[type].length>120) timings[type].shift();
    if(type==='detection'){detections++;detectionMs+=ms;} else if(type==='processing')processingMs+=ms;else if(type==='preprocessing')preprocessingMs+=ms;else recordingMs+=ms;
  };
  return {
    record,
    videoQuality(value) { if(Number.isFinite(value?.droppedVideoFrames))droppedFrames=value.droppedVideoFrames; if(Number.isFinite(value?.totalVideoFrames))decodedFrames=value.totalVideoFrames; },
    summary(memory) {
      const elapsedMs=Math.max(0,clock()-start);
      return { elapsedMs, detections, detectionFps:elapsedMs>0?detections*1000/elapsedMs:0,
        meanDetectionMs:detections?detectionMs/detections:0, detectionMs, processingMs, preprocessingMs, recordingMs,
        droppedVideoFrames:droppedFrames,totalVideoFrames:decodedFrames,
        jsHeapBytes:Number.isFinite(memory?.usedJSHeapSize)?memory.usedJSHeapSize:null,
        recent:Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,{ count:v.length, meanMs:v.length?v.reduce((a,b)=>a+b,0)/v.length:0 }])) };
    }
  };
}
