'use client';
import {serverUrl,socketOptions} from '@/lib/client-server';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Activity, ArrowLeft, ArrowRight, Check, ChevronRight, CircleHelp, Copy, Hand, Camera, Coins, LockKeyhole, Plus, ShieldCheck, Users, X, RotateCw, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { classifyHand } from '@/lib/hand-recognition';

const fingerMoves = [
  { id: 'Эрхий', label: 'Эрхий', finger: 0 }, { id: 'Долоовор', label: 'Долоовор', finger: 1 },
  { id: 'Дунд', label: 'Дунд', finger: 2 }, { id: 'Ядам', label: 'Ядам', finger: 3 }, { id: 'Чигчий', label: 'Чигчий', finger: 4 }
];
const rpsMoves = [
  { id: 'rock', label: 'Чулуу' }, { id: 'paper', label: 'Даавуу' },
  { id: 'scissors', label: 'Хайч' }
];
const countMoves = Array.from({ length: 6 }, (_, finger) => ({ id: `count-${finger}`, label: `${finger} хуруу`, finger }));
const gameTitle = game => game === 'rps' ? 'Чулуу, даавуу, хайч' : game === 'guess' ? 'Тоо таах' : game === 'count' ? 'Хуруу тоолох' : 'Хуруудах';
const moveLabel = (game, id, language = 'mn') => {
  if (game === 'rps') return ({ rock: language === 'en' ? 'Rock' : 'Чулуу', paper: language === 'en' ? 'Paper' : 'Даавуу', scissors: language === 'en' ? 'Scissors' : 'Хайч' })[id] || id;
  if (game === 'count' || game === 'guess') return `${Number(id.replace('count-', ''))} ${language === 'en' ? 'fingers' : 'хуруу'}`;
  const english = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
  const index = fingerMoves.findIndex(item => item.id === id);
  return language === 'en' ? english[index] || id : id;
};
function MoveMark({ game, move, className = '' }) {
  let index;
  if (game === 'count' || game === 'guess') index = [5, 1, 7, 8, 9, 6][Number(move?.replace('count-', '') || 0)];
  else if (game === 'rps') index = { rock: 5, paper: 6, scissors: 7 }[move] ?? 5;
  else index = fingerMoves.find(item => item.id === move)?.finger ?? 1;
  return <span className={`gesture-hand ${className}`} style={{ backgroundPosition: `${(index % 5) * 25}% ${Math.floor(index / 5) * 100}%` }} aria-hidden="true"/>;
}

export default function Home() {
  const socketRef = useRef(null);
  const sessionRef = useRef(null);
  const roomRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const cameraAttemptRef = useRef(0);
  const cameraLockRef = useRef(false);
  const landmarkerRef = useRef(null);
  const animationRef = useRef(null);
  const shotFlashTimerRef = useRef(null);
  const candidateRef = useRef({ id: null, since: 0 });
  const committedRef = useRef('');
  const [game, setGame] = useState('huruudah');
  const [bestOf, setBestOf] = useState(1);
  const [coinBet, setCoinBet] = useState(0);
  const [playBot, setPlayBot] = useState(false);
  const [language, setLanguage] = useState('mn');
  const [room, setRoom] = useState(null);
  const [playerName, setPlayerName] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [stake, setStake] = useState('');
  const [message, setMessage] = useState('');
  const [roundMessage, setRoundMessage] = useState('');
  const [roundResults, setRoundResults] = useState([]);
  const [finished, setFinished] = useState(null);
  const [loading, setLoading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [shotFlash, setShotFlash] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [detectedMove, setDetectedMove] = useState(null);
  const [account, setAccount] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authName, setAuthName] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [authSent, setAuthSent] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [handVisible, setHandVisible] = useState(false);

  roomRef.current = room;
  const t = (mn, en) => language === 'mn' ? mn : en;

  const notify = useCallback(text => {
    setMessage(text); window.clearTimeout(notify.timer); notify.timer = window.setTimeout(() => setMessage(''), 3200);
  }, []);

  useEffect(() => {
    const savedLanguage = window.localStorage.getItem('handplay-language');
    if (savedLanguage === 'en' || savedLanguage === 'mn') setLanguage(savedLanguage);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    window.localStorage.setItem('handplay-language', language);
  }, [language]);

  useEffect(() => {
    candidateRef.current = { id: null, since: 0 };
    setDetectedMove(null);
  }, [room?.status, room?.round]);

  useEffect(() => {
    const socket = io(serverUrl, {...socketOptions(),autoConnect:true});
    socketRef.current = socket;
    const apiUrl = serverUrl;
    fetch(`${apiUrl}/api/auth/me`, { credentials: 'include' }).then(response => response.ok ? response.json() : null).then(data => { if (data?.account) setAccount(data.account); }).catch(() => {});
    fetch(`${apiUrl}/api/leaderboard`).then(response => response.ok ? response.json() : null).then(data => { if (data?.players) setLeaderboard(data.players); }).catch(() => {});
    const saved = window.localStorage.getItem('hand-games-session');
    if (saved) {
      try { sessionRef.current = JSON.parse(saved); } catch { window.localStorage.removeItem('hand-games-session'); }
    }
    let shared=false,connectedOnce=false;
    const heartbeat=window.setInterval(()=>{if(shared&&socket.connected&&sessionRef.current?.code)socket.emit('room:heartbeat');},10000);
    socket.on('connect', () => {
      if(connectedOnce)fetch(`${apiUrl}/api/auth/me`,{credentials:'include'}).then(r=>r.ok?r.json():null).then(data=>{if(data?.account)setAccount(data.account);}).catch(()=>{});
      connectedOnce=true;
      setSocketConnected(true);
      setLoading(false);
      const session = sessionRef.current;
      if (session?.code && session?.playerKey && session?.name) socket.emit('room:join', { code: session.code, playerKey: session.playerKey, name: session.name });
    });
    socket.on('disconnect', () => { setSocketConnected(false); setLoading(false); });
    socket.on('room:resume-needed',()=>{const session=sessionRef.current;if(session?.code&&session?.playerKey)socket.emit('room:join',session);});
    socket.on('room:joined', ({ code, playerKey,shared:isShared }) => {
      shared=isShared===true;
      const next = { ...(sessionRef.current || {}), code, playerKey };
      sessionRef.current = next; window.localStorage.setItem('hand-games-session', JSON.stringify(next));
      setLoading(false);
    });
    socket.on('room:update', data => { if(Array.isArray(data.roundResults))setRoundResults(data.roundResults);setRoom(data); setGame(data.game); if (data.result) setFinished(data.result); if (['settling', 'finished'].includes(data.status)) stopCamera(); });
    socket.on('app:error', ({ message: text }) => { notify(text); setLoading(false); });
    socket.on('round:result', result => { setRoundResults(results => results.some(entry=>entry.round===result.round)?results:[...results, result]); setRoundMessage(result.outcome); });
    socket.on('round:timeout', () => { setRoundMessage('20 секунд дууслаа — сонголтоо дахин хийнэ үү.'); });
    socket.on('match:started', ({ round = 1 } = {}) => { setFinished(null); if (round === 1) setRoundResults([]); setRoundMessage('Сонголтоо хий!'); fetch(`${apiUrl}/api/auth/me`, { credentials: 'include' }).then(res => res.ok ? res.json() : null).then(data => { if (data?.account) setAccount(data.account); }).catch(() => {}); });
    socket.on('match:finished', result => {
      setFinished(result); setRoundMessage('Тоглолт өндөрлөлөө.'); stopCamera();
      const apiUrl = serverUrl;
      fetch(`${apiUrl}/api/auth/me`, { credentials: 'include' }).then(response => response.ok ? response.json() : null).then(data => { if (data?.account) setAccount(data.account); }).catch(() => {});
      fetch(`${apiUrl}/api/leaderboard`).then(response => response.ok ? response.json() : null).then(data => { if (data?.players) setLeaderboard(data.players); }).catch(() => {});
    });
    socket.on('connect_error', () => { setSocketConnected(false); setLoading(false); notify('Тоглоомын сервертэй холбогдож чадсангүй. Дахин оролдоно уу.'); });
    return () => { window.clearInterval(heartbeat);socket.disconnect(); socketRef.current = null; };
  }, [notify]);

  async function requestEmailCode() {
    setAuthBusy(true); setAuthMessage('');
    try {
      const response = await fetch(`${serverUrl}/api/auth/request-code`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: authEmail, name: authName }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not send your code.');
      setAuthSent(true); setAuthMessage(t('Код имэйлд илгээгдлээ. 10 минутын дотор ашиглана уу.', 'Code sent. Check your inbox; it expires in 10 minutes.'));
    } catch (error) { setAuthMessage(error.message); }
    finally { setAuthBusy(false); }
  }

  async function verifyEmailCode() {
    setAuthBusy(true); setAuthMessage('');
    try {
      const apiUrl = serverUrl;
      const response = await fetch(`${apiUrl}/api/auth/verify-code`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: authEmail, code: authCode }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not verify the code.');
      setAccount(result.account); setPlayerName(result.account.name); setJoinName(result.account.name); setAuthOpen(false); setAuthSent(false); setAuthCode('');
      socketRef.current?.disconnect().connect();
      fetch(`${apiUrl}/api/leaderboard`).then(res => res.ok ? res.json() : null).then(data => { if (data?.players) setLeaderboard(data.players); }).catch(() => {});
    } catch (error) { setAuthMessage(error.message); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    const apiUrl = serverUrl;
    try {
      const response = await fetch(`${apiUrl}/api/auth/logout`, { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error(t('Гарах хүсэлт амжилтгүй. Дахин оролдоно уу.', 'Could not sign out. Please try again.'));
      setAccount(null); setCoinBet(0); socketRef.current?.disconnect().connect();
    } catch (error) { notify(error.message || t('Сервертэй холбогдож чадсангүй.', 'Could not reach the account server.')); }
  }

  function createRoom() {
    const name = playerName.trim() || account?.name || '';
    if (!name) return notify('Нэрээ оруулна уу.');
    if (!socketRef.current?.connected) return notify('Сервертэй холбогдож байна. Түр хүлээгээд дахин оролдоно уу.');
    sessionRef.current = { name }; window.localStorage.setItem('hand-games-session', JSON.stringify({ name }));
    setLoading(true); socketRef.current.emit('room:create', { name, game, stake: playBot ? '' : stake, bestOf, bot: playBot, coinBet: playBot || !account ? 0 : coinBet });
  }

  function joinRoom() {
    const name = joinName.trim() || account?.name || '';
    const code = joinCode.replace(/\D/g, '');
    if (!name) return notify('Нэрээ оруулна уу.');
    if (code?.length !== 6) return notify('6 оронтой өрөөний код оруулна уу.');
    if (!socketRef.current?.connected) return notify('Сервертэй холбогдож байна. Түр хүлээгээд дахин оролдоно уу.');
    sessionRef.current = { name }; window.localStorage.setItem('hand-games-session', JSON.stringify({ name }));
    setLoading(true); socketRef.current.emit('room:join', { name, code });
  }

  function startRematch() {
    const name = playerName.trim() || account?.name || sessionRef.current?.name || '';
    if (!name || !socketRef.current?.connected) return notify(t('Сервертэй холбогдоод дахин оролдоно уу.', 'Reconnect to the game server and try again.'));
    socketRef.current.emit('room:leave');
    sessionRef.current = { name }; window.localStorage.setItem('hand-games-session', JSON.stringify({ name }));
    stopCamera(); setRoom(null); setFinished(null); setRoundResults([]); setRoundMessage(''); setLoading(true);
    socketRef.current.emit('room:create', { name, game: room.game, stake: room.stake || '', bestOf: room.bestOf, bot: room.bot, coinBet: room.coinBet || 0 });
  }

  function openRules() { setRulesOpen(true); }

  function leaveRoom() {
    stopCamera();
    socketRef.current?.emit('room:leave'); setRoom(null); setFinished(null); setRoundResults([]); setRoundMessage('');
    sessionRef.current = null; window.localStorage.removeItem('hand-games-session');
  }

  function primaryAction() {
    if (!room || !socketRef.current?.connected) return;
    const self = room.players[room.myIndex];
    if (room.status === 'lobby' && self && !self.accepted) return socketRef.current.emit('stake:accept', true);
    if (room.status === 'lobby') return socketRef.current.emit('room:ready', !self?.ready);
  }

  function play(move) {
    const currentRoom = roomRef.current;
    if (!socketRef.current?.connected || currentRoom?.status !== 'playing') return;
    committedRef.current = `${currentRoom.code}-${currentRoom.round}`;
    socketRef.current?.emit('round:move', move);
    setShotFlash(true);
    window.clearTimeout(shotFlashTimerRef.current);
    shotFlashTimerRef.current = window.setTimeout(() => setShotFlash(false), 350);
    setRoundMessage('Сонголтоо нууцаллаа. Найзыгаа хүлээж байна…');
  }

  function stopCamera() {
    cameraAttemptRef.current += 1;
    cameraLockRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    window.clearTimeout(shotFlashTimerRef.current);
    setShotFlash(false);
    animationRef.current = null;
    landmarkerRef.current?.close(); landmarkerRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    candidateRef.current = { id: null, since: 0 }; setDetectedMove(null); setCameraOn(false); setCameraBusy(false); setHandVisible(false);
  }

  async function startCamera() {
    if (cameraLockRef.current || cameraOn) return;
    cameraLockRef.current = true;
    const attempt = ++cameraAttemptRef.current;
    let streamAcquired = false;
    setCameraBusy(true); setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Камер ашиглахын тулд HTTPS холболт эсвэл localhost шаардлагатай.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
      if (attempt !== cameraAttemptRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamAcquired = true;
      streamRef.current = stream;
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', () => {
        if (attempt !== cameraAttemptRef.current) return;
        setCameraError('Камерын холболт тасарлаа. Камераа дахин асаана уу.'); stopCamera();
      }, { once: true });
      if (!videoRef.current) throw new Error('Камерын дүрс нээгдсэнгүй.');
      videoRef.current.srcObject = stream; await videoRef.current.play();
      if (attempt !== cameraAttemptRef.current) return;
      setCameraOn(true);
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.2/wasm');
      const options = { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.62, minHandPresenceConfidence: 0.62, minTrackingConfidence: 0.62 };
      let model;
      try { model = await HandLandmarker.createFromOptions(vision, options); }
      catch { model = await HandLandmarker.createFromOptions(vision, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } }); }
      if (attempt !== cameraAttemptRef.current) { model.close(); return; }
      landmarkerRef.current = model;
      let lastVideoTime = -1;
      const recognize = () => {
        const video = videoRef.current, model = landmarkerRef.current, currentRoom = roomRef.current;
        if (!video || !model || !streamRef.current) return;
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          try {
            const result = model.detectForVideo(video, performance.now());
            const points = result.landmarks?.[0];
            const roundKey = currentRoom ? `${currentRoom.code}-${currentRoom.round}` : '';
            const playerState = currentRoom?.players[currentRoom.myIndex];
            const readyToMove = socketRef.current?.connected && currentRoom?.status === 'playing' && !playerState?.hasPlayed && !playerState?.eliminated && committedRef.current !== roundKey;
            const mayPreview = currentRoom && !playerState?.hasPlayed && !playerState?.eliminated;
            const recognizedMove = mayPreview ? classifyHand(points, currentRoom.game, result.worldLandmarks?.[0]) : null;
            const canvas = canvasRef.current;
            if (canvas) {
              const rect = canvas.getBoundingClientRect();
              const ratio = window.devicePixelRatio || 1;
              if (canvas.width !== Math.round(rect.width * ratio) || canvas.height !== Math.round(rect.height * ratio)) {
                canvas.width = Math.round(rect.width * ratio); canvas.height = Math.round(rect.height * ratio);
              }
              const ctx = canvas.getContext('2d');
              ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
              ctx?.clearRect(0, 0, rect.width, rect.height);
              if (ctx && points) {
                const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
                ctx.lineWidth = Math.max(2, rect.width / 180); ctx.lineCap = 'round';
                for (const [from, to] of links) {
                  const recognizedFinger = fingerMoves.findIndex(finger => finger.id === recognizedMove?.id);
                  const isCandidateFinger = recognizedFinger === 0 ? from >= 1 && to <= 4 : recognizedFinger > 0 && from >= 5 && Math.floor((from - 5) / 4) === recognizedFinger - 1;
                  ctx.strokeStyle = isCandidateFinger ? '#f4ffd9' : '#b8f36b';
                  ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = isCandidateFinger ? 12 : 8;
                  ctx.beginPath(); ctx.moveTo(points[from].x * rect.width, points[from].y * rect.height); ctx.lineTo(points[to].x * rect.width, points[to].y * rect.height); ctx.stroke();
                }
                ctx.shadowBlur = 12; ctx.fillStyle = '#f4ffd9';
                for (const point of points) { ctx.beginPath(); ctx.arc(point.x * rect.width, point.y * rect.height, Math.max(2, rect.width / 150), 0, Math.PI * 2); ctx.fill(); }
              }
            }
            const visible = Boolean(points);
            setHandVisible(current => current === visible ? current : visible);
            if (recognizedMove && readyToMove) {
              const now = performance.now();
              if (candidateRef.current.id !== recognizedMove.id) candidateRef.current = { id: recognizedMove.id, since: now, lastUpdate: 0 };
              const progress = Math.min(100, Math.round((now - candidateRef.current.since) / 11));
              if (now - candidateRef.current.lastUpdate > 65) {
                candidateRef.current.lastUpdate = now;
                setDetectedMove({ ...recognizedMove, progress });
              }
              if (now - candidateRef.current.since >= 1100) {
                play(recognizedMove.id);
                candidateRef.current = { id: null, since: 0 };
                setDetectedMove({ ...recognizedMove, sent: true, progress: 100 });
              }
            } else if (recognizedMove && mayPreview && currentRoom?.status === 'lobby') {
              const now = performance.now();
              if (candidateRef.current.id !== recognizedMove.id) candidateRef.current = { id: recognizedMove.id, since: now, lastUpdate: 0 };
              if (now - candidateRef.current.lastUpdate > 120) {
                candidateRef.current.lastUpdate = now;
                setDetectedMove({ ...recognizedMove, preview: true, progress: 0 });
              }
            } else if (committedRef.current !== roundKey) {
              candidateRef.current = { id: null, since: 0, lastUpdate: 0 };
              setDetectedMove(current => current && !current.sent && (current.progress !== 0 || !current.preview) ? { ...current, preview: true, progress: 0 } : current);
            }
          } catch { setCameraError('Гар таних явц алдаа гарлаа. Камераа дахин асаана уу.'); stopCamera(); return; }
        }
        animationRef.current = requestAnimationFrame(recognize);
      };
      recognize();
    } catch (error) {
      if (attempt !== cameraAttemptRef.current) return;
      streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
      let policyAllowsCamera = true;
      try { const policy = document.permissionsPolicy || document.featurePolicy; if (policy?.allowsFeature) policyAllowsCamera = policy.allowsFeature('camera'); } catch {}
      let browserPermission = 'unknown';
      try { browserPermission = (await navigator.permissions.query({ name: 'camera' })).state; } catch {}
      const cameraHelp = error.name === 'NotAllowedError' && !policyAllowsCamera
        ? 'Энэ хуудасны хамгаалалтын policy камерыг хааж байна. Серверийн Permissions-Policy header camera=(self) байгаа эсэхийг шалгаад хуудсаа дахин ачаална уу.'
        : error.name === 'NotAllowedError' && streamAcquired
          ? 'Камер зөвшөөрөгдсөн ч дүрсийг хөтөч тоглуулж чадсангүй. Хуудсыг нэг удаа дахин ачаалаад камерын товчийг дарна уу.'
          : error.name === 'NotAllowedError' && browserPermission === 'granted'
            ? 'Браузер камерыг зөвшөөрсөн байна. macOS/iOS-ийн системийн Camera privacy тохиргоонд ашиглаж буй хөтөч зөвшөөрөгдсөн, өөр апп камерыг эзлээгүй эсэхийг шалгаад дахин оролдоно уу.'
            : error.name === 'NotAllowedError'
              ? 'Хөтөч эсвэл төхөөрөмжийн систем камерыг хаасан байна. Сайтын тохиргоо болон төхөөрөмжийн Camera privacy тохиргоог шалгаад дахин оролдоно уу. Өөр төхөөрөмжөөс HTTP IP хаягаар холбогдвол HTTPS хэрэгтэй.'
        : error.name === 'NotFoundError' ? 'Энэ төхөөрөмжөөс камер олдсонгүй. Камер залгаатай эсэхийг шалгана уу.'
        : error.name === 'NotReadableError' ? 'Камерыг өөр апп ашиглаж байна. Тэр аппыг хаагаад дахин оролдоно уу.'
        : error.message || 'Камер нээж чадсангүй.';
      setCameraError(cameraHelp);
      streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
      setCameraOn(false);
    } finally {
      if (attempt === cameraAttemptRef.current) { cameraLockRef.current = false; setCameraBusy(false); }
    }
  }

  useEffect(() => () => {
    cameraAttemptRef.current += 1; cameraLockRef.current = false;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    window.clearTimeout(shotFlashTimerRef.current);
    landmarkerRef.current?.close(); streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  useEffect(() => {
    if (!room?.code || finished || !['lobby', 'playing'].includes(room.status) || cameraOn || cameraBusy || cameraError) return;
    void startCamera();
  }, [room?.code]);

  const self = room?.players[room.myIndex];
  const activeGame = room?.game || game;
  const availableMoves = room?.game === 'rps' ? rpsMoves : (room?.game === 'count' || room?.game === 'guess') ? countMoves : fingerMoves;
  const code = room?.code || '';

  return <div className="site-shell">
    <header className="topbar">
      <a className="brand" href="/" aria-label="Гарын тоглоом нүүр хуудас"><span className="brand-mark"><Hand size={18}/></span><span>ГАРЫН<span>ТОГЛООМ</span></span><small>ARENA 01</small></a>
      <nav className="top-nav"><a href="#games">{t('ТОГЛООМ', 'GAMES')}</a><a href="/learn">{t('ДОХИОНЫ ХЭЛ', 'SIGN LEARNING')}</a><a href="/conversation">{t('ЯРИЛЦАХ', 'CONVERSATION')}</a><button className="header-link" onClick={openRules}>{t('ДҮРЭМ', 'RULES')}</button><button className="language-toggle" onClick={() => setLanguage(value => value === 'mn' ? 'en' : 'mn')} aria-label="Change language">{language === 'mn' ? 'EN' : 'MN'} <span>⌄</span></button></nav>
      <div className="account-area">{account ? <><span className="wallet-pill"><Coins size={13}/>{account.coins} <small>COINS</small></span><button className="account-button" onClick={signOut}>{account.name} · SIGN OUT</button></> : <button className="account-button" onClick={() => { setAuthOpen(true); setAuthMessage(''); }}>{language === 'mn' ? 'НЭВТРЭХ / БҮРТГҮҮЛЭХ' : 'SIGN IN / SIGN UP'}</button>}</div>
    </header>
    <main className="page-wrap">
      {!room ? <>
        <section className="hero-banner">
          <div className="hero-copy">
            <div className="eyebrow"><span>ONLINE HAND DUELS</span><b>01 — 02</b></div>
            <h1>{language === 'mn' ? <>ГАРАА ГАРГА.<br/><span>ДУЭЛЬ ЭХЭЛ.</span></> : <>SHOW YOUR HAND.<br/><span>START A DUEL.</span></>}</h1>
            <p>{language === 'mn' ? 'Найзаа уриад нэгэн зэрэг дохиогоо гарга. Камер танина, сервер ялагчийг шийднэ.' : 'Invite a friend and throw your gesture together. Your camera reads it; the server scores the duel.'}</p>
            <a className="hero-action" href="#games">{language === 'mn' ? 'ТОГЛООМОО СОНГО' : 'CHOOSE A GAME'} <ArrowRight size={16}/></a>
          </div>
          <div className="hero-arena" aria-label="Хоёр тоглогчийн дуэль">
            <div className="arena-label"><Activity size={13}/> DUEL PREVIEW <span>ROUND READY</span></div>
            <div className="arena-duel"><div className="arena-player"><span>P1 / YOU</span><MoveMark game="huruudah" move="Долоовор"/><b>ТАНЫ ГАР</b></div><div className="arena-versus">VS</div><div className="arena-player opponent"><span>P2 / FRIEND</span><MoveMark game="rps" move="scissors"/><b>НАЙЗЫН ГАР</b></div></div>
            <div className="arena-footer"><span><i/> НУУЦ СОНГОЛТ</span><span>BEST OF 1</span></div>
            <div className="arena-gridline"/>
          </div>
        </section>
        <section className="lobby-section" id="games">
          <div className="section-heading"><div><span className="section-index">{t('ТОГЛООМЫН ТӨРӨЛ', 'PICK A GAME')}</span><h2>{t('Ямар тоглоом тоглох вэ?', 'What do you want to play?')}</h2></div><p>{t('Дохиогоо сонгоод найзтайгаа өрсөлд.', 'Choose a game, then invite a friend or play solo.')}</p></div>
          <Tabs value={game} onValueChange={setGame} className="game-tabs">
            <TabsList className="game-tab-list">
              <TabsTrigger value="huruudah" className="game-tab"><MoveMark game="huruudah" move="Долоовор"/><span className="tab-text"><b>{t('ХУРУУДАХ', 'FINGER CYCLE')}</b><small>{t('5 хуруу · мөчлөгт дүрэм', '5 gestures · cyclic rules')}</small></span><Check className="tab-check" size={16}/></TabsTrigger>
              <TabsTrigger value="rps" className="game-tab"><MoveMark game="rps" move="scissors"/><span className="tab-text"><b>{t('ЧУЛУУ · ДААВУУ · ХАЙЧ', 'ROCK · PAPER · SCISSORS')}</b><small>{t('Сонгодог гурван дохио', 'Classic three gestures')}</small></span><Check className="tab-check" size={16}/></TabsTrigger>
              <TabsTrigger value="count" className="game-tab"><MoveMark game="count" move="count-3"/><span className="tab-text"><b>{t('ХУРУУ ТООЛОХ', 'FINGER COUNT')}</b><small>{t('0–5 хуруу · их тоо ялна', '0–5 fingers · high count wins')}</small></span><Check className="tab-check" size={16}/></TabsTrigger>
              <TabsTrigger value="guess" className="game-tab"><MoveMark game="guess" move="count-4"/><span className="tab-text"><b>{t('ТОО ТААХ', 'NUMBER GUESS')}</b><small>{t('0–5 · нууц тоонд ойртуул', '0–5 · closest to the hidden number')}</small></span><Check className="tab-check" size={16}/></TabsTrigger>
            </TabsList>
            <TabsContent value="huruudah" className="game-hint px-4"><button onClick={openRules}>{t('ДҮРЭМ', 'RULES')} <ChevronRight size={13}/></button></TabsContent>
            <TabsContent value="rps" className="game-hint px-4"><button onClick={openRules}>{t('ДҮРЭМ', 'RULES')} <ChevronRight size={13}/></button></TabsContent>
            <TabsContent value="count" className="game-hint px-4"><button onClick={openRules}>{t('ДҮРЭМ', 'RULES')} <ChevronRight size={13}/></button></TabsContent>
            <TabsContent value="guess" className="game-hint px-4"><button onClick={openRules}>{t('ДҮРЭМ', 'RULES')} <ChevronRight size={13}/></button></TabsContent>
          </Tabs>
          <div className="content-grid">
            <Card className="panel create-panel"><div className="panel-heading"><div><span className="panel-heading-icon"><Plus size={16}/></span><div><div className="panel-kicker">{t('НАЙЗТАЙГАА ТОГЛОХ', 'PLAY WITH A FRIEND')}</div><h3>{t('ӨРӨӨ НЭЭХ', 'HOST A ROOM')}</h3></div></div></div>
              <label className="field-label" htmlFor="create-name">{t('ТОГЛОГЧИЙН НЭР', 'PLAYER NAME')}</label><Input id="create-name" className="text-field" maxLength={18} placeholder={account?.name || t('Нэрээ оруул', 'Enter your name')} autoComplete="nickname" value={playerName} onChange={event => setPlayerName(event.target.value)}/>
              <label className="field-label" htmlFor="best-of">{t('ТОГЛОЛТЫН УРТ', 'MATCH LENGTH')}</label><Select id="best-of" className="select-field" value={bestOf} onValueChange={setBestOf} options={[{ value: 1, label: t('Нэг үе · best of 1', 'One round · best of 1') }, { value: 3, label: t('Гурван үе · best of 3', 'Three rounds · best of 3') }, { value: 5, label: t('Таван үе · best of 5', 'Five rounds · best of 5') }]}/>
              <label className="bot-choice"><input type="checkbox" checked={playBot} onChange={event => { setPlayBot(event.target.checked); if (event.target.checked) { setStake(''); setCoinBet(0); } }}/><span><b>{t('ARENA BOT-ТАЙ ТОГЛОХ', 'PLAY THE ARENA BOT')}</b><small>{t('Найз хүлээхгүйгээр дадлага хий.', 'Practice without waiting for a friend.')}</small></span></label>
              <label className="field-label" htmlFor="coin-bet">{t('COIN БООЦОО', 'COIN STAKE')}</label><Select id="coin-bet" disabled={playBot || !account} value={playBot || !account ? 0 : coinBet} onValueChange={setCoinBet} options={(playBot || !account ? [0] : [0,10,25,50,100,250]).map(value => ({ value, label: value ? `${value} coins · ${value * 2} ${t('нийт шагнал', 'winner pot')}` : t('Бооцоогүй · үнэгүй тоглох', 'Free play · no stake') }))}/><p className="economy-note">{playBot ? t('Bot-той бооцоогүй дадлага хийнэ.', 'Bot practice has no stakes.') : !account ? t('Coin бооцоо тавихын тулд нэвтэрнэ үү.', 'Sign in to stake coins.') : t('Хоёр тоглогч ижил coin тавина. Ялагч нийт санг авна; тэнцвэл буцаана.', 'Both players stake equally. Winner takes the pot; a draw refunds both.')}</p>
              <label className={`field-label stake-label ${playBot ? 'field-disabled' : ''}`} htmlFor="create-stake">{t('НАЙРСАГ СОРИЛТ', 'FRIENDLY CHALLENGE')} <span className="optional">{playBot ? t('БОТТОЙ БОЛОМЖГҮЙ', 'NOT WITH BOT') : t('СОНГОЛТТОЙ', 'OPTIONAL')}</span></label><Input id="create-stake" className={`text-field ${playBot ? 'input-disabled' : ''}`} maxLength={120} disabled={playBot} placeholder={playBot ? t('Bot тоглолтод сорилт байхгүй', 'Challenges are off for bot matches') : t('Жишээ: кофе авч өгөх', 'Example: buy a coffee')} value={stake} onChange={event => setStake(event.target.value)}/>
              <Button className="button button-primary" disabled={loading} onClick={createRoom}><span>{loading ? t('ӨРӨӨ ҮҮСГЭЖ БАЙНА…', 'CREATING ROOM…') : t('ӨРӨӨ ҮҮСГЭХ', 'CREATE ROOM')}</span><ArrowRight size={17}/></Button><div className="trust-note"><LockKeyhole size={13}/> {t('МӨНГӨ ДАМЖУУЛАХГҮЙ · НУУЦ СОНГОЛТ', 'NO CASH · SECRET MOVES')}</div>
            </Card>
            <Card className="panel join-panel"><div className="panel-heading"><div><span className="panel-heading-icon panel-heading-icon-blue"><Users size={16}/></span><div><div className="panel-kicker">{t('НАЙЗЫН УРИЛГААР', 'JOIN A FRIEND')}</div><h3>{t('КОДООР НЭГДЭХ', 'JOIN WITH A CODE')}</h3></div></div></div>
              <label className="field-label" htmlFor="join-name">{t('ТОГЛОГЧИЙН НЭР', 'PLAYER NAME')}</label><Input id="join-name" className="text-field" maxLength={18} placeholder={account?.name || t('Нэрээ оруул', 'Enter your name')} autoComplete="nickname" value={joinName} onChange={event => setJoinName(event.target.value)}/><label className="field-label" htmlFor="join-code">{t('6 ОРОНТОЙ КОД', '6-DIGIT ROOM CODE')}</label><Input id="join-code" className="text-field code-input" inputMode="numeric" maxLength={6} placeholder="000000" value={joinCode} onChange={event => setJoinCode(event.target.value.replace(/\D/g, '').slice(0, 6))}/><Button variant="outline" className="button button-secondary" disabled={loading} onClick={joinRoom}><span>{loading ? t('ХОЛБОГДОЖ БАЙНА…', 'CONNECTING…') : t('ӨРӨӨНД НЭГДЭХ', 'JOIN ROOM')}</span><ArrowRight size={17}/></Button>
            </Card>
          </div>
          <div className="daily-coins"><Coins size={20}/><div><b>{t('ӨДӨР БҮР +100 COIN', '+100 COINS EVERY DAY')}</b><p>{t('Улаанбаатарын цагаар өдөрт нэг удаа нэвтрэхэд автоматаар авна. Алгассан өдрийн шагнал хуримтлагдахгүй. Coin нь бодит мөнгө биш; цэнэглэлт, татан авалт байхгүй.', 'Automatically credited on your first visit each day (Ulaanbaatar time). Missed days do not accumulate. Virtual coins only; no top-ups or withdrawals.')}</p></div></div><Card className="leaderboard-card"><div className="leaderboard-title"><span><small>GLOBAL LADDER</small><b>{language === 'mn' ? 'ТОГЛОГЧДЫН ЭРЭМБЭ' : 'PLAYER RANKINGS'}</b></span><span className="rank-caption">RATING / WINS</span></div>{leaderboard.length ? <div className="leaderboard-list">{leaderboard.slice(0,5).map(player => <div className="leaderboard-row" key={player.rank}><b className="leader-rank">{String(player.rank).padStart(2,'0')}</b><span>{player.name}</span><small>{player.wins} W</small><strong>{player.rating}</strong></div>)}</div> : <p className="leaderboard-empty">{language === 'mn' ? 'Эхний тоглолтууд дуусмагц чансаа энд гарна.' : 'Rankings appear after the first matches.'}</p>}</Card>
          <div className="lobby-foot"><span>{t('ӨРӨӨГӨӨ ҮҮСГЭЭД КОДЫГ НАЙЗДАА ИЛГЭЭ', 'CREATE A ROOM AND SHARE THE CODE WITH A FRIEND')}</span><button onClick={openRules}>{t('ТОГЛОХ ДҮРЭМ', 'HOW TO PLAY')} <ChevronRight size={13}/></button></div>
        </section>
      </> : <section className="room-view">
        <div className="room-topline"><Button variant="ghost" className="back-link" onClick={leaveRoom}><ArrowLeft size={15}/> {t('ГАРАХ', 'LEAVE')}</Button><div className="room-code-label">MATCH ID</div><Button variant="outline" className="room-code" onClick={() => navigator.clipboard?.writeText(code).then(() => notify(t('Өрөөний код хуулагдлаа.', 'Room code copied.'))).catch(() => notify(`${t('Код', 'Code')}: ${code}`))}><span>{code.slice(0,3)}-{code.slice(3)}</span><Copy size={15}/></Button></div>
        <div className={`room-heading ${room.status === 'playing' || room.status === 'countdown' || room.status === 'intermission' ? 'room-heading-active' : ''}`}><Badge className={`phase-badge ${room.status === 'playing' ? 'phase-playing' : ''} ${!socketConnected ? 'phase-disconnected' : ''}`}>{!socketConnected ? t('СЕРВЕРТЭЙ ДАХИН ХОЛБОГДОЖ БАЙНА', 'RECONNECTING TO SERVER') : room.status === 'starting' ? t('COIN ТҮГЖИЖ БАЙНА', 'RESERVING STAKES') : room.status === 'countdown' ? `${t('ЭХЛЭХЭД', 'STARTS IN')} ${room.countdown}` : room.status === 'settling' ? t('ШАГНАЛ ШИЛЖҮҮЛЖ БАЙНА', 'SETTLING POT') : room.status === 'lobby' ? t('ТОГЛОГЧ ХҮЛЭЭЖ БАЙНА', 'WAITING FOR PLAYER') : room.status === 'playing' ? `${t('ҮЕ', 'ROUND')} ${room.round}` : room.status === 'intermission' ? t('ҮЕИЙН ЗАВСАРЛАГА', 'ROUND BREAK') : t('ТОГЛОЛТ ДУУССАН', 'MATCH COMPLETE')}</Badge><h1>{finished ? (finished.reason === 'draw' ? t('ТЭНЦЛЭЭ', 'IT IS A DRAW') : `${finished.winnerName.toUpperCase()} ${t('ЯЛЛАА', 'WINS')}`) : room.status === 'lobby' ? t('НАЙЗАА УРЬ.', 'INVITE A FRIEND.') : room.status === 'playing' ? t('ДОХИОГОО ГАРГА.', 'SHOW YOUR MOVE.') : room.status === 'countdown' ? t('БЭЛДЭЭРЭЙ.', 'GET READY.') : room.status === 'intermission' ? t('ДАРААГИЙН ҮЕ УДАХГҮЙ ЭХЭЛНЭ', 'NEXT ROUND STARTING') : room.status === 'starting' ? t('ТОГЛОЛТ БЭЛДЭЖ БАЙНА', 'PREPARING MATCH') : room.status === 'settling' ? t('ҮР ДҮНГ БАТАЛГААЖУУЛЖ БАЙНА', 'FINALIZING RESULT') : room.winnerName}</h1><p>{!socketConnected ? t('Холболт сэргээгдэхэд тоглоом автоматаар үргэлжилнэ.', 'Your match will resume when the connection returns.') : room.status === 'starting' ? t('Хоёр тоглогчийн coin-ийг баталгаажуулж байна.', 'Reserving both players’ stakes securely.') : room.status === 'countdown' ? t('КАМЕРЫН ДЭЛГЭЦЭН ДЭЭРХ ТООГ ХАРААД ДОХИОГОО БЭЛДЭЭРЭЙ.', 'WATCH THE CAMERA STAGE AND GET YOUR GESTURE READY.') : room.status === 'intermission' ? t('ОНООГОО ХАРААРАЙ — 3 СЕКУНДЫН ТООЛОЛ УДАХГҮЙ ЭХЭЛНЭ.', 'CHECK THE SCORE — THE 3-SECOND COUNTDOWN STARTS SHORTLY.') : room.status === 'settling' ? t('Шагналыг дансанд шилжүүлж байна. Түр хүлээнэ үү.', 'Crediting the result to your wallet. Please wait.') : room.status === 'lobby' ? t('КОДОО НАЙЗДАА ИЛГЭЭ. ХОЁУЛАА БЭЛЭН БОЛ ДУЭЛЬ ЭХЭЛНЭ.', 'SHARE THE CODE. THE MATCH STARTS WHEN BOTH PLAYERS ARE READY.') : room.status === 'playing' ? t('КАМЕР ЛОКАЛААР ТАНИНА. ХОЁУЛАА СОНГОСНЫ ДАРАА ҮР ДҮН ГАРНА.', 'GESTURES ARE READ ON YOUR DEVICE. MOVES STAY HIDDEN UNTIL BOTH PLAYERS LOCK IN.') : t('ДАХИН ТОГЛОХЫН ТУЛД ШИНЭ ӨРӨӨ ҮҮСГЭ.', 'CREATE A NEW ROOM TO PLAY AGAIN.')}</p></div>
        <div className="match-layout">
          <div className="match-main">
            <Card className="match-roster"><div className="roster-label">{t('ТОГЛОГЧИД', 'PLAYERS')} · BEST OF {room.bestOf} <span>{room.players.length}/{room.maxPlayers}</span></div><div className="players">{room.players.map((player, index) => <div className={`player-card ${index === room.myIndex ? 'is-me' : ''} ${player.connected ? '' : 'disconnected'}`} key={`${player.name}-${index}`}><span className={`player-avatar avatar-${index % 4}`}>{String(index + 1).padStart(2,'0')}</span><span className="player-info"><b>{player.name}{player.isBot && <small> / BOT</small>}{index === room.myIndex && <small> / YOU</small>}</b><span>{room.status === 'finished' ? t('ТОГЛОЛТ ДУУССАН', 'MATCH COMPLETE') : !player.connected ? t('ХОЛБОЛТ ТАСАРСАН', 'DISCONNECTED') : room.status === 'lobby' ? player.accepted ? player.ready ? t('БЭЛЭН', 'READY') : t('БЭЛЭН БИШ', 'NOT READY') : t('СОРИЛТЫГ ЗӨВШӨӨРНӨ ҮҮ', 'ACCEPT THE CHALLENGE') : room.status === 'intermission' ? player.eliminated ? t('ХАСАГДСАН', 'ELIMINATED') : player.ready ? t('ДАРААГИЙН ҮЕД БЭЛЭН', 'READY FOR NEXT ROUND') : t('БЭЛЭН БИШ', 'NOT READY') : player.hasPlayed ? t('СОНГОЛТ ТҮГЖИГДСЭН', 'MOVE LOCKED') : player.eliminated ? t('ХАСАГДСАН', 'ELIMINATED') : t('ДОХИО ХҮЛЭЭЖ БАЙНА', 'WAITING FOR MOVE')}</span></span><strong className="player-score">{player.score}</strong><i className={player.connected ? 'player-online' : ''}/></div>)}</div></Card>
            {!finished && ['lobby', 'starting', 'countdown'].includes(room.status) && <Card className="match-action-card">
              <div className="match-action-copy"><span className="sidebar-kicker">{room.status === 'intermission' ? t('ДАРААГИЙН ҮЕ', 'NEXT ROUND') : t('ДУЭЛИЙН УДИРДЛАГА', 'MATCH CONTROL')}</span><b>{room.status === 'intermission' ? self?.ready ? t('Та дараагийн үед бэлэн', 'You are ready for the next round') : t('Дараагийн үе эхлүүлэх үү?', 'Ready for the next round?') : room.status === 'countdown' ? t('Бэлэн байгаарай!', 'Get ready!') : room.status === 'starting' ? t('Тоглолтоо бэлдэж байна', 'Preparing your match') : self?.ready ? t('Та бэлэн боллоо', 'You are ready') : t('Эхлэхэд бэлэн үү?', 'Ready to start?')}</b><small>{room.status === 'intermission' ? t('Хоёр тоглогч бэлэн болмогц 3 секундын тоолол эхэлнэ.', 'The 3-second countdown starts when both players are ready.') : room.status === 'countdown' ? t('Төвийн тоо дуусмагц сонголтоо гарга.', 'Show your move when the center countdown ends.') : room.status === 'starting' ? t('Тоглолт эхлэхийн өмнө coin бооцоог баталгаажуулж байна.', 'Confirm any coin stakes before the match begins.') : self?.ready ? t('Найз тань бэлэн болмогц эхлэх тоолол эхэлнэ.', 'The countdown starts as soon as your opponent is ready.') : t('Хоёулаа бэлэн болох үед гурван секундын тоолол эхэлнэ.', 'A three-second countdown starts when both players are ready.')}</small></div>
              {(room.status === 'lobby' || room.status === 'intermission') && <Button className={`ready-button ${self?.ready ? 'is-ready' : ''}`} disabled={!socketConnected || self?.eliminated} onClick={primaryAction}><span>{room.status === 'intermission' ? self?.ready ? t('БЭЛЭН БИШ БОЛОХ', 'NOT READY') : t('ДАРААГИЙН ҮЕД БЭЛЭН', 'READY FOR NEXT ROUND') : self?.accepted ? self?.ready ? t('БЭЛЭН БИШ БОЛОХ', 'CHANGE TO NOT READY') : t('БИ БЭЛЭН', 'I AM READY') : room.coinBet > 0 ? `${t('ЗӨВШӨӨРӨХ', 'ACCEPT')} · ${room.coinBet} COINS` : t('СОРИЛТЫГ ЗӨВШӨӨРӨХ', 'ACCEPT CHALLENGE')}</span>{self?.accepted ? <Check size={16}/> : <ArrowRight size={16}/>}</Button>}
            </Card>}
            {roundResults.length > 0 && <div className="round-results" aria-label={t('Үеийн үр дүн', 'Round results')}>{roundResults.map(round => <Card className="round-result" key={round.round}><span className="result-label">{t('ҮЕ', 'ROUND')} / {String(round.round).padStart(2, '0')}</span><div className="result-moves">{round.moves.map((move, index) => <span key={`${move.name}-${index}`}><b>{move.name}</b><MoveMark game={room.game} move={move.move}/><small>{moveLabel(room.game, move.move, language)}</small></span>)}</div>{Number.isInteger(round.target) && <p className="guess-reveal">{t('НУУЦ ТОО', 'HIDDEN NUMBER')} <b>{round.target}</b></p>}<strong>{round.outcome}</strong></Card>)}</div>}
            {finished && <Card className="postgame-card"><span className="section-index">{t('ТОГЛОЛТ ДУУСЛАА', 'MATCH COMPLETE')}</span><h2>{finished.reason === 'draw' ? t('Дахин нэг үе?', 'Run it back?') : t('Дахин тоглоход бэлэн үү?', 'Ready for another round?')}</h2><p>{t('Ижил тоглоом, ижил тохиргоогоор шинэ өрөө нээж, шинэ кодоо найздаа илгээнэ.', 'Open a fresh room with the same game settings and share its new code with your friend.')}</p>{finished.coinBet > 0 && <p className="economy-note">{finished.reason === 'draw' ? t('Бооцоог буцаалаа.', 'Stakes refunded.') : `${finished.pot} coins · ${finished.winnerName}`}</p>}<div className="postgame-actions"><Button className="button button-primary" disabled={!socketConnected} onClick={startRematch}><span><RotateCw size={15}/> {t('ДАХИН ТОГЛОХ · ШИНЭ ӨРӨӨ', 'REMATCH · NEW ROOM')}</span><ArrowRight size={17}/></Button><Button variant="outline" className="button button-secondary" onClick={leaveRoom}><span>{t('ӨӨР ТОГЛООМ СОНГОХ', 'CHOOSE ANOTHER GAME')}</span><ArrowLeft size={16}/></Button></div></Card>}
            {(finished || ['lobby', 'starting', 'countdown', 'intermission', 'playing'].includes(room.status)) && <Card className="move-panel">
              {!finished && <>
              <div className="move-tools"><div className="move-label"><span>CAM / INPUT</span><span>{cameraOn ? t('АСААЛТТАЙ', 'ACTIVE') : t('УНТРААЛТТАЙ', 'OFF')} <i className={cameraOn ? 'player-online' : ''}/></span></div></div>
              </>}
              <div className={`camera-box ${cameraOn ? 'camera-active' : ''}`}>
                <video ref={videoRef} muted playsInline className="camera-video"/>
                <canvas ref={canvasRef} className="hand-skeleton" aria-hidden="true"/>
                {!finished && <div className="camera-placeholder"><Camera size={26}/><b>{cameraBusy ? t('КАМЕР НЭЭГДЛЭЭ · ГАР ТАНИХ ЗАГВАР АЧААЛЖ БАЙНА', 'CAMERA ON · LOADING HAND DETECTION') : cameraOn ? room.status === 'lobby' ? t('КАМЕР БЭЛЭН · ТОГЛОЛТЫГ ХҮЛЭЭЖ БАЙНА', 'CAMERA READY · WAITING FOR MATCH') : t('ГАРАА КАДРТ ХАРУУЛ', 'SHOW YOUR HAND IN FRAME') : t('КАМЕРАА ЭНД НЭЭНЭ', 'OPEN YOUR CAMERA HERE')}</b><small>{t('Дүрс зөвхөн таны төхөөрөмж дээр үлдэнэ.', 'Video stays on your device.')}</small></div>}
                {finished && <div className="camera-match-result"><span>{t('ТОГЛОЛТ ДУУСЛАА', 'MATCH COMPLETE')}</span><b>{finished.reason === 'draw' ? t('ТЭНЦЭЭ', 'DRAW') : finished.winnerName === self?.name ? t('ТА ЯЛЛАА!', 'YOU WIN!') : t('ТА ХОЖИГДЛОО', 'YOU LOST')}</b><div>{room.players.map((player, index) => <span key={`${player.name}-${index}`}><small>{player.name}</small><strong>{player.score}</strong></span>)}</div></div>}
                {!finished && room.status === 'intermission' && roundResults.at(-1) && <div className="camera-round-result"><span>{t('ҮЕ', 'ROUND')} {roundResults.at(-1).round} · {roundResults.at(-1).outcome}</span><b>{roundResults.at(-1).scoreboard?.map(player => player.score).join(' : ') || room.players.map(player => player.score).join(' : ')}</b><small>{t('ОНОО · ДАРААГИЙН ҮЕД БЭЛЭН БОЛООРОЙ', 'SCORE · READY FOR THE NEXT ROUND')}</small></div>}
                {room.status === 'countdown' && <div className="camera-countdown" role="status" aria-live="assertive">{room.round > 1 && roundResults.at(-1)?.round === room.round - 1 && <small className="countdown-result">{roundResults.at(-1).outcome} · {roundResults.at(-1).scoreboard?.map(player => player.score).join(' : ') || room.players.map(player => player.score).join(' : ')}</small>}<span key={room.countdown} className="countdown-number">{room.countdown}</span><b>{t('БЭЛДЭЭРЭЙ', 'GET READY')}</b><small>{t('Тоолол дуусмагц дохиогоо гарга.', 'Show your move when the countdown ends.')}</small></div>}
                {cameraOn && !detectedMove && <div className="camera-status" aria-live="off"><i className="player-online"/><b>{cameraBusy ? t('КАМЕР АСААЛТТАЙ · ЗАГВАР АЧААЛЖ БАЙНА', 'CAMERA ON · LOADING MODEL') : handVisible ? t('ГАР ИЛЭРЛЭЭ · ДОХИОГОО ХАРУУЛНА УУ', 'HAND TRACKED · SHOW YOUR MOVE') : t('ГАРАА КАДРТ ОРУУЛНА УУ', 'PLACE YOUR HAND IN FRAME')}</b></div>}
                {detectedMove && <div className={`detected-gesture camera-gesture ${detectedMove.sent ? 'gesture-sent' : ''}`} aria-live="off"><MoveMark game={room.game} move={detectedMove.id}/><b>{detectedMove.sent ? `${moveLabel(room.game, detectedMove.id, language)} ${t('СОНГОЛТ ТҮГЖИГДЛЭЭ', 'MOVE LOCKED')}` : `${moveLabel(room.game, detectedMove.id, language)} ${t('ТАНИЛАА', 'DETECTED')}`}</b></div>}
                {shotFlash && <span className="camera-flash" aria-hidden="true"/>}
              </div>
              {!finished && <Button className={`camera-button ${cameraOn ? 'camera-stop' : ''}`} onClick={cameraOn ? stopCamera : startCamera} disabled={cameraBusy || (!cameraOn && (!socketConnected || self?.hasPlayed || self?.eliminated))}><span>{cameraBusy ? t('АЧААЛЖ БАЙНА…', 'LOADING…') : cameraOn ? t('КАМЕРЫГ УНТРААХ', 'TURN CAMERA OFF') : room.status === 'lobby' ? t('КАМЕРАА ШАЛГАХ', 'TEST CAMERA') : t('КАМЕР АСААЖ ТОГЛОХ', 'TURN CAMERA ON')}</span><Camera size={15}/></Button>}
              {!finished && cameraError && <div className="camera-error" role="alert">{cameraError}</div>}
              {!finished && <div className="commit-note">{room.status === 'lobby' ? t('ӨРӨӨНИЙ УДИРДЛАГА ДЭЭР БЭЛЭН БОЛОХ ТОВЧИЙГ ДАРНА УУ.', 'Mark yourself ready in Match Control above.') : room.status === 'starting' ? t('ТӨЛБӨР БАТАЛГААЖУУЛЖ БАЙНА.', 'CONFIRMING STAKES.') : room.status === 'countdown' ? t('ТООЛОЛ ДУУСАХАД ДОХИОГОО ГАРГАНА УУ.', 'SHOW YOUR MOVE WHEN THE COUNTDOWN ENDS.') : self?.eliminated ? t('ТА ХАСАГДСАН. БУСДЫН ТОГЛОЛТЫГ АЖИГЛА.', 'YOU ARE OUT. WATCH THE REST OF THE MATCH.') : self?.hasPlayed ? t('СОНГОЛТ ТҮГЖИГДСЭН · НУУЦ ХЭВЭЭР.', 'MOVE LOCKED · STILL HIDDEN.') : !cameraOn ? t('КАМЕР АСААХ ЭСВЭЛ СОНГОЛТОО ДООРООС ДАР.', 'TURN ON YOUR CAMERA OR CHOOSE A MOVE BELOW.') : roundMessage || t('ДОХИО 1 СЕКУНД ТОГТВОРТОЙ БАЙХАД СОНГОГДОНО.', 'HOLD A STEADY GESTURE FOR ONE SECOND TO LOCK IT.')}</div>}
              {!finished && room.status === 'playing' && <div className={`moves ${room.game === 'rps' ? '' : room.game === 'huruudah' ? 'finger-moves' : 'count-moves'}`}>{availableMoves.map((move, index) => <Button variant="outline" className="move-button" disabled={!socketConnected || self?.hasPlayed || self?.eliminated} onClick={() => play(move.id)} key={move.id}><MoveMark game={room.game} move={move.id}/><b><small>{String(index + 1).padStart(2,'0')}</small>{moveLabel(room.game, move.id, language)}</b></Button>)}</div>}
            </Card>}
          </div>
          <aside className="match-sidebar"><Card className="sidebar-card"><div className="sidebar-kicker">{t('ТОГЛОЛТ', 'MATCH')}</div>{room.coinBet > 0 && <div className="stake-box"><span>{t('COIN БООЦОО · ТОГЛОГЧ БҮР', 'COIN STAKE · PER PLAYER')}</span><b>{room.coinBet} coins</b><span>{t('ЯЛАГЧИЙН НИЙТ САН', 'WINNER POT')}: {room.pot} coins (2×)</span></div>}<div className="selected-game-title"><small>{t('СОНГОСОН ТОГЛООМ', 'GAME MODE')}</small><b>{t(gameTitle(room.game), room.game === 'guess' ? 'Number guess' : room.game === 'rps' ? 'Rock, paper, scissors' : room.game === 'count' ? 'Finger count' : 'Finger cycle')}</b></div>{room.stake && <div className="stake-box"><span>{t('СОРИЛТ', 'CHALLENGE')}</span><b>{room.stake}</b></div>}{finished && <p className="rematch-hint"><Sparkles size={14}/>{t('Дахин тоглохын тулд шинэ өрөө үүсгээд кодоо найздаа илгээнэ.', 'A fresh room gives you a new code to share with your friend.')}</p>}</Card><Card className="sidebar-card rules-card"><div className="sidebar-kicker">{t('ТОВЧ ДҮРЭМ', 'QUICK RULES')}</div><p>{room.game === 'guess' ? t('Нууц тоонд хамгийн ойр таасан нь ялна.', 'Closest guess to the hidden number wins.') : room.game === 'huruudah' ? t('Дараагийн хуруу л дийлнэ. Алгассан хуруу тэнцэнэ.', 'Only the next finger in the cycle wins. Skipped fingers tie.') : room.game === 'count' ? t('0–5 хуруу гаргана. Илүү олон хуруу гаргасан нь үе авна.', 'Show 0–5 fingers. Higher count wins the round.') : t('Чулуу хайчийг, хайч даавууг, даавуу чулууг дийлнэ.', 'Rock beats scissors, scissors beat paper, paper beats rock.')}</p><button onClick={openRules}>{t('БҮРЭН ДҮРЭМ', 'ALL GAME RULES')} <ChevronRight size={14}/></button><div className="safe-note"><ShieldCheck size={14}/> {t('СОНГОЛТ ХОЁУЛАА ИЛГЭЭХ ХҮРТЭЛ НУУЦ', 'MOVES STAY HIDDEN UNTIL BOTH LOCK IN')}</div></Card></aside>
        </div>
      </section>}
      {rulesOpen && <div className="dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setRulesOpen(false); }}><section className="rules-dialog" role="dialog" aria-modal="true" aria-labelledby="rules-title"><div className="dialog-head"><div><span className="section-index">{t('ТОГЛОЛТЫН ЗААВАР', 'GAME GUIDE')}</span><h2 id="rules-title">{t('Тоглоомын дүрэм', 'How to play')}</h2></div><button className="auth-close" onClick={() => setRulesOpen(false)} aria-label="Close rules"><X size={17}/></button></div><div className="rules-dialog-body">{activeGame === 'huruudah' && <article><h3>{t('Хуруудах', 'Finger cycle')}</h3><p>{t('Эрхий › Долоовор › Дунд › Ядам › Чигчий › Эрхий. Зөвхөн дараагийн хуруу дийлнэ. Хоёр ба түүнээс олон байр алгассан хос тэнцэнэ. 3–4 хүн тоглоход яг хоёр өөр хуруу гарвал ялагдсан хуруутай тоглогчид хасагдаж, бусад нь үргэлжлүүлнэ.', 'Thumb › Index › Middle › Ring › Pinky › Thumb. Each finger beats only the next one; non-neighboring fingers tie. With 3–4 players, when exactly two different fingers appear, players showing the losing finger are eliminated and the rest continue.')}</p></article>}{activeGame === 'rps' && <article><h3>{t('Чулуу · Даавуу · Хайч', 'Rock · Paper · Scissors')}</h3><p>{t('Чулуу хайчийг, хайч даавууг, даавуу чулууг дийлнэ. Ижил сонголт тэнцэнэ.', 'Rock beats scissors, scissors beat paper, and paper beats rock. Matching moves tie.')}</p></article>}{activeGame === 'guess' && <article><h3>{t('Тоо таах', 'Number guess')}</h3><p>{t('0–5-аас нэг тоо сонго. Бүгд сонгосны дараа сервер нууц тоог санамсаргүй гаргана. Хамгийн ойр таасан нь үе авна, ижил зайтай бол тэнцэнэ.', 'Pick 0–5. After both moves lock, the server draws a random hidden number. Closest wins; equal distances tie.')}</p></article>}{activeGame === 'count' && <article><h3>{t('Хуруу тоолох', 'Finger count')}</h3><p>{t('0–5 хуруугаа харуул. Илүү олон хуруу гаргасан нь үе авна; ижил тоо тэнцэнэ.', 'Show 0–5 fingers. The higher count wins a round; equal counts tie.')}</p></article>}<article><h3>{t('Нууц сонголт', 'Secret moves')}</h3><p>{t('Камер таны төхөөрөмж дээр гарын дүрсийг танина. Дохио тогтвортой илэрмэгц сонголт түгжигдэж, бүх тоглогч сонгосны дараа үр дүн нээгдэнэ.', 'Your device reads the hand locally. A steady gesture locks your move; results appear after everyone has chosen.')}</p></article><article><h3>{t('Цуврал тоглолт', 'Match series')}</h3><p>{t('Хоёр тоглогч Best of 1, 3 эсвэл 5 сонгоно. Bot санамсаргүй сонголтоор дадлага хийхэд тусална.', 'Two-player matches can be best of 1, 3, or 5. The bot picks randomly for practice.')}</p></article><article><h3>{t('Coin ба өдөр тутмын шагнал', 'Coins and daily reward')}</h3><p>{t('Өдөр бүр анх нэвтрэхэд +100 coin авна. Хоёр хүн ижил бооцоо тавьж, ялагч нийт санг авна. Жишээ: 50 + 50 = 100 coin. Үе тэнцвэл дахин тоглоно; тоглолт тэнцэж дуусвал coin буцаана. Coin нь бодит мөнгө биш, цэнэглэлт ба татан авалт байхгүй.', 'First visit each day earns 100 coins. Two players stake equally; the winner receives the pot. Example: 50 + 50 = 100 coins. Tied rounds replay; a drawn match refunds both. Coins have no cash value and cannot be topped up or withdrawn.')}</p></article><article><h3>{t('Сорилтын тохиргоо', 'Friendly challenge')}</h3><p>{t('Найзтайгаа тоглох өрөөнд мөнгөн бус сорилт санал болгож болно. Bot тоглолтод сорилт идэвхгүй. Бодит мөнгө тавих, дамжуулахгүй; coin нь виртуал оноо юм.', 'You can suggest a non-cash challenge in a room with a friend. Challenges are disabled against the bot. No real money is wagered or transferred; coins are virtual points.')}</p></article></div></section></div>}
      {authOpen && <div className="auth-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="auth-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={17}/></button><span className="section-index">PLAYER ACCOUNT / EMAIL OTP</span><h2 id="auth-title">{authSent ? (language === 'mn' ? 'Кодоо шалгана уу.' : 'Check your inbox.') : (language === 'mn' ? 'Тоглогчийн эрх нээ.' : 'Join the arena.')}</h2><p>{authSent ? (language === 'mn' ? `6 оронтой код ${authEmail} хаягт илгээгдлээ.` : `A six-digit code was sent to ${authEmail}.`) : (language === 'mn' ? 'Имэйлээрээ нэвтрэх эсвэл шинэ тоглогчийн бүртгэл үүсгэнэ. Нууц үг шаардахгүй.' : 'Sign in or create an account with email. No password needed.')}</p>{!authSent ? <><label className="field-label" htmlFor="auth-email">EMAIL ADDRESS</label><Input id="auth-email" className="text-field" type="email" autoComplete="email" placeholder="you@example.com" value={authEmail} onChange={event => setAuthEmail(event.target.value)}/><label className="field-label" htmlFor="auth-name">{language === 'mn' ? 'ТОГЛОГЧИЙН НЭР' : 'PLAYER NAME'}</label><Input id="auth-name" className="text-field" maxLength={18} autoComplete="nickname" placeholder={language === 'mn' ? 'Нэрээ оруул' : 'Choose a name'} value={authName} onChange={event => setAuthName(event.target.value)}/><Button className="button button-primary" disabled={authBusy || !authEmail} onClick={requestEmailCode}><span>{authBusy ? 'SENDING…' : language === 'mn' ? 'НЭВТРЭХ КОД ИЛГЭЭХ' : 'EMAIL ME A CODE'}</span><ArrowRight size={16}/></Button></> : <><label className="field-label" htmlFor="auth-code">6-DIGIT CODE</label><Input id="auth-code" className="text-field auth-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={authCode} onChange={event => setAuthCode(event.target.value.replace(/\D/g,'').slice(0,6))}/><Button className="button button-primary" disabled={authBusy || authCode.length !== 6} onClick={verifyEmailCode}><span>{authBusy ? 'VERIFYING…' : language === 'mn' ? 'БАТАЛГААЖУУЛЖ НЭВТРЭХ' : 'VERIFY & SIGN IN'}</span><ArrowRight size={16}/></Button><button className="auth-submit" disabled={authBusy} onClick={() => { setAuthSent(false); setAuthCode(''); }}>{language === 'mn' ? 'Өөр имэйл ашиглах' : 'Use a different email'}</button></>}{authMessage && <div className="auth-message" role="status">{authMessage}</div>}<small className="auth-footnote"><ShieldCheck size={13}/> {language === 'mn' ? 'Нэг удаагийн код 10 минут хүчинтэй. Виртуал coin нь бодит мөнгө биш.' : 'Codes expire in 10 minutes. Virtual coins have no cash value.'}</small></section></div>}
      <div className={`toast ${message ? 'show' : ''}`} role="status" aria-live="polite">{message}</div>
    </main>
    <footer className="site-footer"><span>HANDPLAY / ONLINE DUELS</span><button onClick={openRules}><CircleHelp size={14}/> {t('ДҮРЭМ', 'RULES')}</button></footer>
  </div>;
}
