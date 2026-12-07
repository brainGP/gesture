'use client';
import {CameraStage,CameraCountdown} from '@/components/studio/camera-stage';
import {PageHeader} from '@/components/studio/page-header';
import {LandmarkPlayer} from '@/components/studio/landmark-player';
import {serverUrl,fetchSignPages} from '@/lib/client-server';
import {readAccount,subscribeAccountChange} from '@/lib/client-requests';
import {usePageTitle} from '@/components/use-page-title';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Hand, Play, RotateCcw, ArrowRight, Trash2 } from 'lucide-react';
import { LANDMARK_COUNT, MAX_HANDS } from '@/lib/sign-contributions';

import { associateHands } from '@/lib/signs/features';
import { highRateFrameQuality, sampleFeedback } from '@/lib/signs/quality';
import { createCaptureMetrics } from '@/lib/signs/performance';
import { emptyRepetitions, updateRepetition } from '@/lib/signs/repetitions';
import { createRecording } from '@/lib/signs/recording';

const apiUrl = serverUrl;
import { drawHands } from '@/lib/signs/drawing';


async function responseJson(response) {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
}

export default function SignLearningClient() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const animationRef = useRef(null);
  const cameraAttemptRef = useRef(0);
  const cameraBusyRef = useRef(false);
  const latestFrameRef = useRef(null);
  const captureRef = useRef(false);
  const activeRecordingRef = useRef(null);
  const captureTimerRef = useRef(null);
  const [account, setAccount] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [pending, setPending] = useState([]);
  const [meaning, setMeaning] = useState('');
  const [gloss, setGloss] = useState('');
  const [mySigns, setMySigns] = useState([]);
  const [samples, setSamples] = useState(emptyRepetitions);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const configuration = { requiredHands: 'auto', hand: 'either' };
  const configurationRef = useRef(configuration);
  configurationRef.current = configuration;
  const recordingDuration = 5000;
  const [qualityFeedback, setQualityFeedback] = useState('Show the required hands in the camera frame.');
  const cameraAspectRef = useRef(4/3);
  const [diagnostics, setDiagnostics] = useState(null);
  const [sampleIssues, setSampleIssues] = useState({});
  const metricsRef = useRef(null);
  const summaryTimerRef = useRef(null);
  const [previewReady, setPreviewReady] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const recordedCount = samples.filter(Boolean).length;

  const [cameraOn, setCameraOn] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [captureCountdown, setCaptureCountdown] = useState(0);
  const [handCount, setHandCount] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refreshVersion = useRef(0), identity = useRef(null), mounted = useRef(true);
  const communityLoading = useRef(false), communityLoaded = useRef(false);
  const [communityOpen,setCommunityOpen] = useState(false), [libraryOpen,setLibraryOpen] = useState(false);
  const [communityBusy,setCommunityBusy] = useState(false);
  usePageTitle(busy ? 'Хадгалж байна' : capturing ? 'Бичиж байна' : 'Дохио заах');

  const stopCamera = useCallback(() => {
    cameraAttemptRef.current += 1;
    cameraBusyRef.current = false;
    if (captureRef.current) setMessage('Recording cancelled.');
    if (summaryTimerRef.current) window.clearInterval(summaryTimerRef.current);
    summaryTimerRef.current = null;
    if (captureTimerRef.current) window.clearInterval(captureTimerRef.current);
    captureTimerRef.current = null;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    landmarkerRef.current?.close();
    landmarkerRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    latestFrameRef.current = null;
    captureRef.current = false;
    activeRecordingRef.current=null;
    setCaptureCountdown(0);
    setHandCount(0);
    setPreviewReady(false);
    setReviewing(false);
    setCameraOn(false);
    setCameraBusy(false);
    setCapturing(false);
  }, []);

  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    const isCurrent = () => mounted.current && version === refreshVersion.current;
    const accountData = await readAccount();
    if (!isCurrent()) return;
    const currentAccount = accountData?.account || null;
    if (identity.current && identity.current !== (currentAccount?.id || null)) {
      stopCamera(); setSamples(emptyRepetitions()); setSampleIssues({}); setMySigns([]); setPending([]);
    }
    identity.current = currentAccount?.id || null;
    setAccount(currentAccount);
    const ownData = currentAccount ? await fetchSignPages('/api/signs/mine','signs',50,{ownerId:currentAccount.id,isCurrent}) : {signs:[]};
    if (!isCurrent()) return;
    setMySigns(ownData.signs || []);
    if (currentAccount?.signReviewer) {
      const reviewData = await fetchSignPages('/api/signs/review','pending',50,{isCurrent});
      if (!isCurrent()) return;
      setPending(reviewData.pending || []);
    } else {
      setPending([]);
    }
  }, [stopCamera]);

  const loadCommunity = useCallback(async (force=false) => {
    if (communityLoading.current || (communityLoaded.current && !force)) return;
    communityLoading.current=true; setCommunityBusy(true);
    try {
      const data=await fetchSignPages('/api/signs/lessons','lessons',100,{isCurrent:()=>mounted.current});
      if (mounted.current) {setLessons(data.lessons); communityLoaded.current=true;}
    } catch(cause) {if(mounted.current)setError(cause.message);}
    finally {communityLoading.current=false; if(mounted.current)setCommunityBusy(false);}
  }, []);

  useEffect(() => {
    mounted.current=true;
    refresh().catch(fetchError => setError(fetchError.message));
    const changed=()=>{refreshVersion.current++; stopCamera(); identity.current=null; setAccount(null); setMySigns([]);setPending([]);setSamples(emptyRepetitions()); refresh().catch(cause=>setError(cause.message));};
    const unsubscribe=subscribeAccountChange(changed);
    const onVisibility = () => {
      if (document.hidden) stopCamera();
      else readAccount().then(data=>{if(mounted.current&&(data.account?.id||null)!==identity.current)changed();}).catch(()=>{if(mounted.current)changed();});
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { mounted.current=false; refreshVersion.current++; unsubscribe(); document.removeEventListener('visibilitychange', onVisibility); stopCamera(); };
  }, [refresh, stopCamera]);

  async function startCamera() {
    if (cameraBusyRef.current || cameraOn) return;
    const attempt = ++cameraAttemptRef.current;
    cameraBusyRef.current = true;
    setCameraBusy(true);
    setError('');
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate:{ideal:30,max:30} } });
      if (attempt !== cameraAttemptRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (attempt !== cameraAttemptRef.current) return;
        setError('Camera connection ended. Restart the camera to continue.');
        stopCamera();
      }, { once: true }));
      if (!videoRef.current) throw new Error('Camera preview could not be opened.');
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (attempt === cameraAttemptRef.current) { setPreviewReady(true); cameraAspectRef.current = videoRef.current.videoWidth / videoRef.current.videoHeight || 4/3; }
      if (attempt !== cameraAttemptRef.current) return;
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm');
      if (attempt !== cameraAttemptRef.current) return;
      const options = { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'GPU' }, runningMode: 'VIDEO', numHands: MAX_HANDS, minHandDetectionConfidence: 0.62, minHandPresenceConfidence: 0.62, minTrackingConfidence: 0.62 };
      let model;
      try {
        model = await HandLandmarker.createFromOptions(vision, options);
      } catch {
        model = await HandLandmarker.createFromOptions(vision, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } });
      }
      if (attempt !== cameraAttemptRef.current) { model.close(); return; }
      landmarkerRef.current = model;
      setCameraOn(true);
      cameraBusyRef.current = false;
      setCameraBusy(false);
      metricsRef.current = createCaptureMetrics();
      summaryTimerRef.current = window.setInterval(() => {
        metricsRef.current?.videoQuality(videoRef.current?.getVideoPlaybackQuality?.());
        setDiagnostics(metricsRef.current?.summary(performance.memory));
      }, 1000);
      let lastVideoTime = -1, lastDetectionAt=-Infinity;
      const detect = () => {
        const video = videoRef.current;
        const landmarker = landmarkerRef.current;
        if (attempt !== cameraAttemptRef.current || !video || !landmarker || !streamRef.current) return;
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime && performance.now()-lastDetectionAt>=32) {
          lastVideoTime = video.currentTime;lastDetectionAt=performance.now();
          try {
            const detectionStart = performance.now();
            const result = landmarker.detectForVideo(video, detectionStart);
            metricsRef.current.record('detection', performance.now() - detectionStart);
            const processingStart = performance.now();
            const hands = (result.landmarks || []).slice(0, MAX_HANDS).map((points, index) => ({
              handedness: result.handedness?.[index]?.[0]?.categoryName || 'Unknown',
              handednessScore: result.handedness?.[index]?.[0]?.score ?? null,
              worldPoints: result.worldLandmarks?.[index]?.map(point => [point.x,point.y,point.z]) || null,
              points: points.length === LANDMARK_COUNT ? points.map(point => [point.x, point.y, point.z]) : []
            })).filter(hand => hand.points.length === LANDMARK_COUNT);
            const now = performance.now();
            const currentFrame = { timeMs: detectionStart, hands: associateHands(hands) };
            const processingMs = performance.now() - processingStart;
            const preprocessingStart = performance.now();
            const feedback = highRateFrameQuality(currentFrame, configurationRef.current, latestFrameRef.current, video.videoWidth / video.videoHeight || 4/3);
            metricsRef.current.record('preprocessing', performance.now() - preprocessingStart);
            latestFrameRef.current = { ...currentFrame, capturedAt:detectionStart,detectedAt: now, videoTime: lastVideoTime };
            activeRecordingRef.current?.observe(now,latestFrameRef.current);
            setQualityFeedback(current => current === feedback.message ? current : feedback.message);
            setHandCount(current => current === hands.length ? current : hands.length);
            const drawingStart = performance.now();
            drawHands(canvasRef.current, latestFrameRef.current?.hands);
            metricsRef.current.record('processing', processingMs + performance.now() - drawingStart);
          } catch (detectionError) {
            setError(`Hand landmark detection failed: ${detectionError.message}`);
            stopCamera();
            return;
          }
        }
        animationRef.current = requestAnimationFrame(detect);
      };
      detect();
    } catch (cameraError) {
      stream?.getTracks().forEach(track => track.stop());
      if (attempt !== cameraAttemptRef.current) return;
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setPreviewReady(false);
      setError(cameraError.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser and device settings, then retry.' : cameraError.name === 'NotReadableError' ? 'The camera is busy or unavailable. Close other camera apps and retry.' : cameraError.message || 'Could not start the camera.');
      cameraBusyRef.current = false;
      setCameraBusy(false);
    }
  }

  function recordSample() {
    if (!cameraOn || captureRef.current || busy) return;
    const slot = selectedSlot;
    setReviewing(false);
    captureRef.current = true;
    setCapturing(true); setCaptureProgress(0); setError(''); setCaptureCountdown(3);
    let countdown = 3;
    captureTimerRef.current = window.setInterval(() => {
      countdown -= 1; setCaptureCountdown(countdown);
      if (countdown > 0) return;
      window.clearInterval(captureTimerRef.current);
      const startedAt = performance.now();
      const recording = createRecording({ configuration, variation: 'natural', aspectRatio: videoRef.current.videoWidth / videoRef.current.videoHeight || 4/3, durationMs: recordingDuration, highRate:true }, startedAt);
      activeRecordingRef.current=recording;
      captureTimerRef.current = window.setInterval(() => {
        const tickStart = performance.now();
        // Timer delays beyond the duration are represented by the missing end, not fabricated frames.
        recording.gap(tickStart);
        setCaptureProgress(Math.min(100, Math.round((tickStart-startedAt)/recordingDuration*100)));
        if (tickStart-startedAt >= recordingDuration) {
          window.clearInterval(captureTimerRef.current); captureTimerRef.current = null;
          captureRef.current = false;activeRecordingRef.current=null; setCapturing(false);
          try {
            const sample = recording.finish(performance.now());
            if (!sample.quality.accepted) {
              const reason = sampleFeedback(sample.quality);
              setSampleIssues(current => ({...current,[slot]:reason})); setError(reason);
            } else {
              setSamples(current => updateRepetition(current,slot,sample));
              setSampleIssues(current => ({...current,[slot]:''}));
              setReviewing(true);
              setMessage('Recording ready.');
            }
          } catch (captureError) { setSampleIssues(current => ({...current,[slot]:captureError.message})); setError(captureError.message); }
        }
        metricsRef.current?.record('recording', performance.now()-tickStart);
      },100);
    },1000);
  }

  async function submitContribution(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!account) { setError('Sign in first, then return here to contribute.'); return; }
    if (capturing || busy) return;
    if (!meaning.trim() || !gloss.trim()) { setError('Enter both the Mongolian and English meaning.'); return; }
    if (!recordedCount) { setError('Record your gesture first.'); return; }
    setBusy(true);
    try {
      await fetch(`${apiUrl}/api/signs/mine`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ meaning, gloss, samples:samples.filter(Boolean) })
      }).then(responseJson);
      setSamples(emptyRepetitions()); setSampleIssues({}); setSelectedSlot(0); setReviewing(false);
      setMeaning('');
      setGloss('');

      setMessage('Saved.');
      await refresh();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  }

  async function reviewContribution(id, decision) {
    setError('');
    setBusy(true);
    try {
      await fetch(`${apiUrl}/api/signs/review/${id}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision })
      }).then(responseJson);
      setMessage(decision === 'approved' ? 'Contribution approved and published in lessons.' : 'Contribution rejected.');
      communityLoaded.current=false;
      await refresh();
      if(communityOpen)await loadCommunity(true);
    } catch (reviewError) {
      setError(reviewError.message);
    } finally {
      setBusy(false);
    }
  }

  const stage = reviewing && samples[selectedSlot] ? 3 : cameraOn || capturing ? 2 : 1;
  return <div className="site-shell learn-shell">
    <PageHeader title="Learn" heading backHref="/" backLabel="" nextHref="/conversation" nextLabel=""/>
    <main className="learn-page">
      <ol className="learn-steps" aria-label="Record a gesture">{['Meaning','Record','Save'].map((label,index)=><li key={label} aria-current={stage===index+1?'step':undefined}><button type="button" disabled={capturing||busy||(index===2&&!recordedCount)} onClick={()=>{if(index===0)document.getElementById('sign-meaning')?.focus();else if(index===1)setReviewing(false);else{setSelectedSlot(samples.findIndex(Boolean));setReviewing(true);}}}><span>{index+1}</span>{label}</button></li>)}</ol>
      {!account&&<div className="learn-auth"><Link href="/">Sign in <ArrowRight size={14}/></Link></div>}
      <form className="learn-studio" onSubmit={submitContribution}>
        <div className="learn-meanings"><label htmlFor="sign-meaning">Монгол утга<input id="sign-meaning" disabled={capturing||busy} maxLength={80} required value={meaning} onChange={event=>setMeaning(event.target.value)} placeholder="Сайн уу"/></label><label htmlFor="sign-gloss">English meaning<input id="sign-gloss" required disabled={capturing||busy} maxLength={100} value={gloss} onChange={event=>setGloss(event.target.value)} placeholder="Hello"/></label></div>
        <CameraStage videoRef={videoRef} canvasRef={canvasRef} active={cameraOn} busy={cameraBusy} onStart={reviewing?undefined:startCamera} onStop={stopCamera} startLabel="START CAMERA" stopLabel="STOP CAMERA" aspect={cameraAspectRef.current} className="learn-camera" hideControls={false} videoLabel="Local sign contribution camera preview" canvasLabel="Live hand landmarks">
          {reviewing&&samples[selectedSlot]&&<div className="learn-review-surface"><LandmarkPlayer key={samples[selectedSlot].createdAt} samples={[samples[selectedSlot]]}/></div>}
          <div className="learn-camera-top"><span className="learn-camera-state">{capturing?captureCountdown?'Ready':<><i/> REC · 5s</>:reviewing?'Review':cameraOn?<><i/>{handCount||'—'} <Hand size={13}/></>:'5s'}</span></div>
          {capturing&&<CameraCountdown value={captureCountdown||Math.max(0,Math.ceil((100-captureProgress)/20))} label={captureCountdown?'Ready':'REC'}/>}
          {cameraOn&&!capturing&&!reviewing&&<div className="learn-camera-bottom"><button type="button" className="learn-record" disabled={!handCount||busy} onClick={recordSample}><span className="learn-record-dot"/>{samples[selectedSlot]?'RECORD AGAIN':'RECORD GESTURE'}</button></div>}
        </CameraStage>
        <div className="learn-status-row"><span role="status">{capturing?captureCountdown?'Get ready':'Recording…':reviewing?'Ready':cameraOn?qualityFeedback:''}</span>{recordedCount>0&&<span><Check size={13}/>{recordedCount}/5</span>}</div>
        {recordedCount>0&&<div className="learn-save-actions"><button type="button" className="learn-quiet" disabled={capturing||busy} onClick={()=>{if(!reviewing){setSelectedSlot(samples[selectedSlot]?selectedSlot:samples.findIndex(Boolean));setReviewing(true);}else if(!cameraOn){setReviewing(false);startCamera();}else recordSample();}}><RotateCcw size={15}/>{!reviewing?'Review':cameraOn?'RECORD AGAIN':'New take'}</button><button className="button button-primary" type="submit" disabled={busy||!account||capturing||!meaning.trim()||!gloss.trim()}><Check size={17}/>{busy?'SAVING…':'SAVE GESTURE'}</button></div>}
        <details className="sign-extra-takes learn-more"><summary>Recordings <span>{recordedCount}/5</span></summary><div className="sign-repetition-list" aria-label="Optional recordings">{samples.map((sample,index)=><div key={index} className={selectedSlot===index?'is-selected':''}>
          <button type="button" disabled={capturing||busy} aria-pressed={selectedSlot===index} onClick={()=>{setSelectedSlot(index);setReviewing(Boolean(sample));}}>Take {index+1}<small>{sample?<Check size={12}/>:<span>—</span>}</small></button>
          <button type="button" disabled={capturing||busy} aria-label={`${sample?'Retry':'Record'} repetition ${index+1}`} onClick={()=>{setSelectedSlot(index);setReviewing(false);}}><RotateCcw size={14}/></button>
          {sample&&<button type="button" aria-label={`Delete repetition ${index+1}`} disabled={capturing||busy} onClick={()=>{setSamples(current=>updateRepetition(current,index,null));setSampleIssues(current=>({...current,[index]:''}));setSelectedSlot(index);setReviewing(false);}}><Trash2 size={14}/></button>}
          {sampleIssues[index]&&<p role="alert">{sampleIssues[index]} {sample?'Previous take retained.':''}</p>}
        </div>)}</div><button type="button" className="learn-quiet" aria-label="Clear all recordings" disabled={capturing||busy||!recordedCount} onClick={()=>{setSamples(emptyRepetitions());setSampleIssues({});setSelectedSlot(0);setReviewing(false);setMessage('Recordings cleared.');}}><Trash2 size={14}/></button></details>
      </form>
      <details className="learn-library" onToggle={event=>setLibraryOpen(event.currentTarget.open)}><summary>Saved gestures <span>{mySigns.length}</span></summary>
      {libraryOpen&&<section className="sign-section"><div className="section-heading"><h2>Your saved gestures</h2><p>{mySigns.length} saved</p></div>{mySigns.length ? <div className="sign-lesson-grid">{mySigns.map(sign=><article className="sign-card" key={sign._id}><h3>{sign.meaning}</h3><p>{sign.gloss}</p><LandmarkPlayer samples={sign.samples}/></article>)}</div>:<p className="sign-help">0 saved</p>}</section>}
      </details>
      <details className="sign-section sign-community learn-library" onToggle={event=>{setCommunityOpen(event.currentTarget.open);if(event.currentTarget.open)void loadCommunity();}}><summary>Community</summary>
      {communityBusy&&<p role="status">Loading…</p>}
      {communityOpen&&!communityBusy&&<section className="sign-section">
        <div className="section-heading"><div><span className="section-index">01 / APPROVED CONTENT</span><h2>MSL word lessons</h2></div><p>{lessons.length} approved {lessons.length === 1 ? 'lesson' : 'lessons'}</p></div>
        {lessons.length ? <div className="sign-lesson-grid">{lessons.map(lesson => <article className="sign-card" key={lesson._id}>
          <div className="sign-card-heading"><div><span className="panel-kicker">{lesson.gloss || 'MONGOLIAN SIGN'}</span><h3>{lesson.meaning}</h3></div><Hand size={18}/></div>
          <LandmarkPlayer samples={lesson.samples}/>
          <p className="sign-source">{lesson.samples?.length || 0} reviewed repetitions {lesson.source ? <>· <a href={lesson.source} target="_blank" rel="noreferrer">source</a></> : '· community submitted'}</p>
        </article>)}</div> : <div className="sign-empty"><Hand size={22}/><b>No reviewed MSL lessons yet</b><p>We are not guessing signs or importing unverified content. Once an MSL reviewer approves contributions, beginner word lessons will appear here.</p></div>}
      </section>}

      </details>
      {account?.signReviewer && <section className="sign-section sign-review">
        <div className="section-heading"><div><span className="section-index">03 / REVIEW QUEUE</span><h2>Pending contributions</h2></div><p>Approve only signs and meanings you can verify as MSL. You cannot approve your own contribution.</p></div>
        {pending.length ? <div className="sign-review-grid">{pending.map(item => <article className="sign-card" key={item._id}>
          <div className="sign-card-heading"><div><span className="panel-kicker">SUBMITTED BY {item.contributorName}</span><h3>{item.meaning}</h3></div></div>
          <p className="sign-source">{item.gloss || 'No English gloss'} · {item.samples?.length || 0} repetitions {item.source ? <>· <a href={item.source} target="_blank" rel="noreferrer">reference</a></> : ''}</p>
          <LandmarkPlayer samples={item.samples}/>
          <div className="sign-review-actions"><button type="button" className="button button-primary" disabled={busy} onClick={() => reviewContribution(item._id, 'approved')}><Check size={14}/><span>APPROVE</span></button><button type="button" className="button sign-reject" disabled={busy} onClick={() => reviewContribution(item._id, 'rejected')}><span>REJECT</span></button></div>
        </article>)}</div> : <div className="sign-empty"><b>No contributions awaiting review</b></div>}
      </section>}

      <details className="sign-diagnostics learn-diagnostics"><summary>Diagnostics</summary>{diagnostics&&<dl>{[['FPS',diagnostics.detectionFps.toFixed(1)],['MediaPipe',`${diagnostics.meanDetectionMs.toFixed(2)} ms`],['Processing',`${diagnostics.recent.processing.meanMs.toFixed(2)} ms`],['Quality',`${diagnostics.recent.preprocessing.meanMs.toFixed(2)} ms`],['Recording',`${diagnostics.recent.recording.meanMs.toFixed(2)} ms`],['Dropped frames',diagnostics.droppedVideoFrames??'—'],['Heap',diagnostics.jsHeapBytes==null?'—':`${(diagnostics.jsHeapBytes/1048576).toFixed(1)} MiB`]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}</details>
      {(message || error) && <div className={error ? 'sign-alert is-error' : 'sign-alert'} role="status">{error || message}</div>}
    </main>
    <footer className="learn-footer"><Link href="/conversation">Conversation <ArrowRight size={14}/></Link></footer>
  </div>;
}
