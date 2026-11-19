'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Camera, Check, Hand, Play, RotateCcw, ShieldCheck, Square, Upload } from 'lucide-react';
import { decodeLandmarkSample, encodeLandmarkSample, LANDMARK_COUNT, MAX_HANDS, MAX_SIGN_SAMPLES, MAX_SAMPLE_FRAMES, MIN_SAMPLE_FRAMES } from '@/lib/sign-contributions';

const apiUrl = process.env.NEXT_PUBLIC_GAME_SERVER_URL || 'http://localhost:3031';
const handLinks = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

function drawHands(canvas, hands) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(rect.width * ratio) || canvas.height !== Math.round(rect.height * ratio)) {
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
  }
  const context = canvas.getContext('2d');
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  context?.clearRect(0, 0, rect.width, rect.height);
  if (!context || !hands?.length) return;
  context.lineWidth = Math.max(2, rect.width / 180);
  context.lineCap = 'round';
  for (const hand of hands) {
    context.strokeStyle = hand.handedness === 'Left' ? '#b8f36b' : '#76c9e8';
    context.fillStyle = '#f4ffd9';
    for (const [from, to] of handLinks) {
      context.beginPath();
      context.moveTo(hand.points[from][0] * rect.width, hand.points[from][1] * rect.height);
      context.lineTo(hand.points[to][0] * rect.width, hand.points[to][1] * rect.height);
      context.stroke();
    }
    for (const point of hand.points) {
      context.beginPath();
      context.arc(point[0] * rect.width, point[1] * rect.height, Math.max(2, rect.width / 150), 0, Math.PI * 2);
      context.fill();
    }
  }
}

function LandmarkSequence({ samples }) {
  const canvasRef = useRef(null);
  const [sampleIndex, setSampleIndex] = useState(0);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { sequences, error } = useMemo(() => {
    try {
      return {
        sequences: (samples || []).map(sample => {
          if (Array.isArray(sample)) return sample.map((points, index) => ({ timeMs: index * 100, hands: [{ handedness: 'Unknown', points }] }));
          return decodeLandmarkSample(sample);
        }),
        error: ''
      };
    } catch (decodeError) {
      return { sequences: [], error: decodeError.message };
    }
  }, [samples]);
  const sequence = sequences[sampleIndex] || [];
  const frame = sequence[frameIndex];

  useEffect(() => {
    drawHands(canvasRef.current, frame?.hands);
  }, [frame]);

  useEffect(() => {
    if (!playing || !sequence.length) return undefined;
    const nextIndex = frameIndex + 1;
    const delay = nextIndex >= sequence.length ? 90 : Math.max(30, Math.min(300, sequence[nextIndex].timeMs - sequence[frameIndex].timeMs));
    const timer = window.setTimeout(() => {
      if (nextIndex >= sequence.length) {
        setPlaying(false);
        setFrameIndex(0);
      } else {
        setFrameIndex(nextIndex);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [frameIndex, playing, sequence]);

  if (error) return <p className="sign-empty-preview" role="alert">Could not read this landmark sequence: {error}</p>;
  if (!sequences.length) return <p className="sign-empty-preview">No landmark examples are available.</p>;
  return <div className="sign-sequence">
    <div className="sign-skeleton"><canvas ref={canvasRef} aria-label={`Landmark frame ${frameIndex + 1} of ${sequence.length}`}/></div>
    <div className="sign-sequence-controls">
      {sequences.length > 1 && <label>EXAMPLE <select value={sampleIndex} onChange={event => { setSampleIndex(Number(event.target.value)); setFrameIndex(0); setPlaying(false); }}>
        {sequences.map((sample, index) => <option value={index} key={index}>Example {index + 1} · {sample.length} frames</option>)}
      </select></label>}
      <button className="sign-icon-button" type="button" onClick={() => setPlaying(value => !value)} aria-label={playing ? 'Pause sequence' : 'Play sequence'}>{playing ? <Square size={14}/> : <Play size={14}/>}</button>
      <input aria-label="Sequence frame" type="range" min="0" max={Math.max(sequence.length - 1, 0)} value={frameIndex} onChange={event => { setFrameIndex(Number(event.target.value)); setPlaying(false); }}/>
      <span>{frameIndex + 1}/{sequence.length}</span>
    </div>
  </div>;
}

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
  const captureTimerRef = useRef(null);
  const [account, setAccount] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [pending, setPending] = useState([]);
  const [meaning, setMeaning] = useState('');
  const [gloss, setGloss] = useState('');
  const [source, setSource] = useState('');
  const [consent, setConsent] = useState(false);
  const [samples, setSamples] = useState([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [captureCountdown, setCaptureCountdown] = useState(0);
  const [handCount, setHandCount] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const stopCamera = useCallback(() => {
    cameraAttemptRef.current += 1;
    cameraBusyRef.current = false;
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
    setCaptureCountdown(0);
    setHandCount(0);
    setCameraOn(false);
    setCameraBusy(false);
    setCapturing(false);
  }, []);

  const refresh = useCallback(async () => {
    const [accountResponse, lessonData] = await Promise.all([
      fetch(`${apiUrl}/api/auth/me`, { credentials: 'include' }),
      fetch(`${apiUrl}/api/signs/lessons`).then(responseJson)
    ]);
    const accountData = accountResponse.ok ? await accountResponse.json() : null;
    const currentAccount = accountData?.account || null;
    setAccount(currentAccount);
    setLessons(lessonData.lessons || []);
    if (currentAccount?.signReviewer) {
      const reviewData = await fetch(`${apiUrl}/api/signs/review`, { credentials: 'include' }).then(responseJson);
      setPending(reviewData.pending || []);
    } else {
      setPending([]);
    }
  }, []);

  useEffect(() => {
    refresh().catch(fetchError => setError(fetchError.message));
    return () => stopCamera();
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
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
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
      if (attempt !== cameraAttemptRef.current) return;
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.2/wasm');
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
      let lastVideoTime = -1;
      const detect = () => {
        const video = videoRef.current;
        const landmarker = landmarkerRef.current;
        if (attempt !== cameraAttemptRef.current || !video || !landmarker || !streamRef.current) return;
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          try {
            const result = landmarker.detectForVideo(video, performance.now());
            const hands = (result.landmarks || []).slice(0, MAX_HANDS).map((points, index) => ({
              handedness: result.handedness?.[index]?.[0]?.categoryName || 'Unknown',
              points: points.length === LANDMARK_COUNT ? points.map(point => [point.x, point.y, point.z]) : []
            })).filter(hand => hand.points.length === LANDMARK_COUNT);
            latestFrameRef.current = hands.length ? { videoTime: video.currentTime, hands } : null;
            setHandCount(current => current === hands.length ? current : hands.length);
            drawHands(canvasRef.current, latestFrameRef.current?.hands);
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
      setError(cameraError.message || 'Could not start the camera.');
      cameraBusyRef.current = false;
      setCameraBusy(false);
    }
  }

  function recordSample() {
    if (!cameraOn || captureRef.current || samples.length >= MAX_SIGN_SAMPLES) return;
    captureRef.current = true;
    setCapturing(true);
    setCaptureProgress(0);
    setError('');
    const frames = [];
    let ticks = 0;
    let countdown = 3;
    let lastVideoTime = -1;
    setCaptureCountdown(countdown);
    captureTimerRef.current = window.setInterval(() => {
      countdown -= 1;
      setCaptureCountdown(countdown);
      if (countdown > 0) return;
      window.clearInterval(captureTimerRef.current);
      const startedAt = performance.now();
      captureTimerRef.current = window.setInterval(() => {
        ticks += 1;
        const detection = latestFrameRef.current;
        if (detection?.hands.length && detection.videoTime !== lastVideoTime) {
          frames.push({ timeMs: Math.round(performance.now() - startedAt), hands: detection.hands });
          lastVideoTime = detection.videoTime;
        }
        setCaptureProgress(Math.min(MAX_SAMPLE_FRAMES, frames.length));
        if (frames.length >= MAX_SAMPLE_FRAMES || ticks >= 60) {
          window.clearInterval(captureTimerRef.current);
          captureTimerRef.current = null;
          captureRef.current = false;
          setCapturing(false);
          if (frames.length < MIN_SAMPLE_FRAMES) {
            setError(`Only ${frames.length} distinct hand frames were detected. Keep your hand visible and try again.`);
            return;
          }
          try {
            const selectedFrames = frames.slice(0, MAX_SAMPLE_FRAMES);
            const startTime = selectedFrames[0].timeMs;
            const sample = encodeLandmarkSample(selectedFrames.map(frame => ({ ...frame, timeMs: frame.timeMs - startTime })));
            setSamples(current => [...current, sample]);
            setMessage(`Repetition ${samples.length + 1} saved as ${Math.round(sample.data.length * 0.75 / 1024)} KB of compact landmark data.`);
          } catch (encodeError) {
            setError(encodeError.message);
          }
        }
      }, 100);
    }, 1000);
  }

  async function submitContribution(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!account) { setError('Sign in first, then return here to contribute.'); return; }
    if (!consent) { setError('Confirm that you want to share these landmark sequences for review.'); return; }
    if (samples.length !== MAX_SIGN_SAMPLES) { setError(`Record all ${MAX_SIGN_SAMPLES} repetitions before submitting.`); return; }
    setBusy(true);
    try {
      await fetch(`${apiUrl}/api/signs/contributions`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ meaning, gloss, source, samples })
      }).then(responseJson);
      setSamples([]);
      setMeaning('');
      setGloss('');
      setSource('');
      setConsent(false);
      setMessage('Contribution submitted for human review. It will not appear as a lesson until approved.');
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
      await refresh();
    } catch (reviewError) {
      setError(reviewError.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="site-shell">
    <header className="topbar">
      <Link className="brand" href="/" aria-label="Back to Hand Games"><span className="brand-mark"><Hand size={18}/></span><span>ГАРЫН<span>ТОГЛООМ</span></span><small>MSL LAB</small></Link>
      <nav className="top-nav"><Link href="/">{'← '}{account?.name || 'ARENA'}</Link></nav>
    </header>
    <main className="page-wrap sign-page">
      <section className="sign-hero">
        <span className="section-index">MONGOLIAN SIGN LANGUAGE · COMMUNITY LEARNING</span>
        <h1>Learn signs.<br/><span>Build them together.</span></h1>
        <p>Practice only human-reviewed community examples, or contribute five local landmark sequences for review. This is a learning foundation, not a live translator.</p>
        <div className="sign-privacy"><ShieldCheck size={16}/> Camera frames stay in your browser. Only hand landmarks are submitted after you consent.</div>
      </section>

      <section className="sign-section">
        <div className="section-heading"><div><span className="section-index">01 / APPROVED CONTENT</span><h2>MSL word lessons</h2></div><p>{lessons.length} approved {lessons.length === 1 ? 'lesson' : 'lessons'}</p></div>
        {lessons.length ? <div className="sign-lesson-grid">{lessons.map(lesson => <article className="sign-card" key={lesson._id}>
          <div className="sign-card-heading"><div><span className="panel-kicker">{lesson.gloss || 'MONGOLIAN SIGN'}</span><h3>{lesson.meaning}</h3></div><Hand size={18}/></div>
          <LandmarkSequence samples={lesson.samples}/>
          <p className="sign-source">{lesson.samples?.length || 0} reviewed repetitions {lesson.source ? <>· <a href={lesson.source} target="_blank" rel="noreferrer">source</a></> : '· community submitted'}</p>
        </article>)}</div> : <div className="sign-empty"><Hand size={22}/><b>No reviewed MSL lessons yet</b><p>We are not guessing signs or importing unverified content. Once an MSL reviewer approves contributions, beginner word lessons will appear here.</p></div>}
      </section>

      <section className="sign-section sign-contribute">
        <div className="section-heading"><div><span className="section-index">02 / COMMUNITY CONTRIBUTIONS</span><h2>Teach a sign</h2></div><p>Five repetitions · landmark data only</p></div>
        {!account && <div className="sign-auth-note">Contributions require an account. <Link href="/">Go to the arena to sign in <ArrowLeft size={13}/></Link></div>}
        <form className="sign-contribute-grid" onSubmit={submitContribution}>
          <div className="sign-form">
            <label className="field-label" htmlFor="sign-meaning">MSL MEANING · MONGOLIAN</label>
            <input id="sign-meaning" className="text-field" maxLength={80} required value={meaning} onChange={event => setMeaning(event.target.value)} placeholder="Enter the word or phrase"/>
            <label className="field-label" htmlFor="sign-gloss">ENGLISH GLOSS <span className="optional">OPTIONAL</span></label>
            <input id="sign-gloss" className="text-field" maxLength={100} value={gloss} onChange={event => setGloss(event.target.value)} placeholder="Optional translation"/>
            <label className="field-label" htmlFor="sign-source">REFERENCE OR CONTEXT <span className="optional">OPTIONAL</span></label>
            <input id="sign-source" className="text-field" maxLength={300} value={source} onChange={event => setSource(event.target.value)} placeholder="Source URL or context for reviewers"/>
            <label className="sign-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/><span>I agree to submit these hand-landmark sequences for human review. No raw camera video is uploaded.</span></label>
            <button className="button button-primary" type="submit" disabled={busy || !account || samples.length !== MAX_SIGN_SAMPLES || !consent}><span>{busy ? 'SENDING…' : 'SUBMIT FOR REVIEW'}</span><Upload size={15}/></button>
            <p className="sign-data-note">Each example stores up to 30 timed frames from up to two hands. Coordinates are quantized and packed at 12 bits per axis, then stored as binary. Camera frames remain local; no sequence trains a translation model.</p>
          </div>
          <div className="sign-capture">
            <div className="sign-camera">
              <video ref={videoRef} className="sign-video" autoPlay playsInline muted aria-label="Local sign contribution camera preview"/>
              <canvas ref={canvasRef} className="sign-canvas" aria-hidden="true"/>
              {!cameraOn && <div className="sign-camera-placeholder"><Camera size={24}/><b>CAMERA IS OFF</b><span>Start the camera to record landmarks locally.</span></div>}
              {cameraBusy && <div className="sign-camera-placeholder"><span>LOADING HAND TRACKER…</span></div>}
              {cameraOn && <div className="sign-detection-status" aria-live="polite">{handCount ? `${handCount} ${handCount === 1 ? 'HAND' : 'HANDS'} TRACKED` : 'SHOW YOUR HANDS'}</div>}
              {capturing && <div className="sign-capture-overlay" aria-live="assertive">{captureCountdown ? <><b>{captureCountdown}</b><span>GET READY</span></> : <><b>{captureProgress}/{MAX_SAMPLE_FRAMES}</b><span>REPEAT THE SIGN NATURALLY</span></>}</div>}
            </div>
            <p className="sign-camera-tip">Keep the full hand in frame, fingers visible, and repeat the same sign at a natural pace. One- or two-handed samples are supported.</p>
            <div className="sign-capture-controls">
              {!cameraOn ? <button className="button button-secondary" type="button" disabled={cameraBusy} onClick={startCamera}><Camera size={15}/><span>START CAMERA</span></button> : <button className="button button-secondary" type="button" onClick={stopCamera}><Square size={14}/><span>STOP CAMERA</span></button>}
              <button className="button button-primary" type="button" disabled={!cameraOn || !handCount || capturing || samples.length >= MAX_SIGN_SAMPLES} onClick={recordSample}><span>{capturing ? captureCountdown ? `GET READY ${captureCountdown}` : `CAPTURING ${captureProgress}/${MAX_SAMPLE_FRAMES}` : 'RECORD REPETITION'}</span><Play size={14}/></button>
            </div>
            <div className="sign-sample-status" aria-live="polite">
              <span>{samples.length}/{MAX_SIGN_SAMPLES} repetitions recorded</span>
              <div>{Array.from({ length: MAX_SIGN_SAMPLES }, (_, index) => <span className={index < samples.length ? 'is-captured' : ''} key={index}>{index < samples.length ? <Check size={12}/> : index + 1}</span>)}</div>
              {samples.length > 0 && <button className="sign-reset" type="button" onClick={() => { setSamples([]); setMessage('Recorded repetitions cleared.'); }}><RotateCcw size={12}/> Reset</button>}
            </div>
          </div>
        </form>
      </section>

      {account?.signReviewer && <section className="sign-section sign-review">
        <div className="section-heading"><div><span className="section-index">03 / REVIEW QUEUE</span><h2>Pending contributions</h2></div><p>Approve only signs and meanings you can verify as MSL. You cannot approve your own contribution.</p></div>
        {pending.length ? <div className="sign-review-grid">{pending.map(item => <article className="sign-card" key={item._id}>
          <div className="sign-card-heading"><div><span className="panel-kicker">SUBMITTED BY {item.contributorName}</span><h3>{item.meaning}</h3></div></div>
          <p className="sign-source">{item.gloss || 'No English gloss'} · {item.samples?.length || 0} repetitions {item.source ? <>· <a href={item.source} target="_blank" rel="noreferrer">reference</a></> : ''}</p>
          <LandmarkSequence samples={item.samples}/>
          <div className="sign-review-actions"><button type="button" className="button button-primary" disabled={busy} onClick={() => reviewContribution(item._id, 'approved')}><Check size={14}/><span>APPROVE</span></button><button type="button" className="button sign-reject" disabled={busy} onClick={() => reviewContribution(item._id, 'rejected')}><span>REJECT</span></button></div>
        </article>)}</div> : <div className="sign-empty"><b>No contributions awaiting review</b></div>}
      </section>}

      {(message || error) && <div className={error ? 'sign-alert is-error' : 'sign-alert'} role="status">{error || message}</div>}
    </main>
    <footer className="site-footer"><span>MSL LEARNING LAB</span><Link href="/"><ArrowLeft size={13}/> BACK TO GAMES</Link></footer>
  </div>;
}
