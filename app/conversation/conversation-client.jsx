'use client';
import {serverUrl,fetchSignPages} from '@/lib/client-server';
import { useCallback, useEffect, useRef, useState, useReducer } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Camera, Check, Hand, MessageSquare, Pause, Play, RotateCcw, Send, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import { buildDictionaryAsync, recognizeSequence } from '@/lib/signs/recognition';
import { createLiveSession } from '@/lib/signs/live-session';
import { emptyTranscript,transcriptReducer } from '@/lib/signs/transcript';
import { useConversationCamera } from '@/components/use-conversation-camera';
import { useConversationRoom } from '@/components/use-conversation-room';

const apiUrl=serverUrl;
const guidance={ready:'Дохиогоо бүтнээр нь хийгээд төгсгөлд нь түр барина уу.',capturing:'Хөдөлгөөнийг уншиж байна… Төгсгөлд нь гараа түр барина уу.',release:'Текстэд нэмэгдлээ. Дараагийн дохиогоо хийгээрэй; ижил үгийг давтахдаа гараа түр холдуулна уу.',interrupted:'Гар харагдахаа больсон тул энэ оролдлогыг цуцаллаа. Дахин хийнэ үү.','no-hands':'Нэг эсвэл хоёр гараа камерт харуулна уу.',completed:'Хадгалсан дохионуудтай харьцууллаа.'};

export default function ConversationClient(){
  const identity=useRef(null),presentation=useRef(null),captions=useRef(null);
  const [mode,setMode]=useState('local'),[roomCode,setRoomCode]=useState(''),[sending,setSending]=useState(false),[presenting,setPresenting]=useState(false),[shownText,setShownText]=useState('');
  const remote=useConversationRoom(event=>setHistory(current=>[...current.slice(-49),{...event,speaker:'remote'}]));
  const dictionary=useRef(null),live=useRef(createLiveSession()),pending=useRef(false),lastMatch=useRef(null),mounted=useRef(true),refreshVersion=useRef(0);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[account,setAccount]=useState(null),[profile,setProfile]=useState(null);
  const [feedback,setFeedback]=useState(guidance.ready),[result,setResult]=useState(null),[language,setLanguage]=useState('mn');
  const [transcript,dispatchTranscript]=useReducer(transcriptReducer,undefined,emptyTranscript);
  const sentence=transcript.text,words=transcript.segments;
  const [history,setHistory]=useState([]),[reply,setReply]=useState('');
  const onStop=useCallback(()=>{live.current.reset();pending.current=false;lastMatch.current=null;setResult(null);setFeedback(guidance.ready);},[]);
  const processFrames=useCallback((frames,aspect)=>{
    if(!frames||!dictionary.current||pending.current)return;
    pending.current=true;
    try{
      const match=recognizeSequence(frames,dictionary.current,aspect);
      lastMatch.current=match;setResult(match);
      if(match.status==='candidate'){
        const text=language==='mn'?match.candidate.meaning:match.candidate.gloss||match.candidate.meaning;
        const eventId=`${refreshVersion.current}:${frames[0].timeMs}:${frames.at(-1).timeMs}`;
        dispatchTranscript({type:'append',text,eventId});
        setFeedback('Танигдсан үг текстэд шууд нэмэгдлээ.');
      }else if(match.status==='quality')setFeedback('Хөдөлгөөн тод харагдсангүй. Гараа бүтнээр харуулаад дахин хийнэ үү.');
      else if(match.status==='unknown')setFeedback('Тохирох хадгалсан дохио олдсонгүй. Дахин хийх эсвэл Learn дээр жишээ нэмнэ үү.');
      else setFeedback('Дохио тодорхойгүй байна. Текст нэмсэнгүй; хөдөлгөөнөө дахин хийнэ үү.');
    }finally{pending.current=false;}
  },[language]);
  const onFrame=useCallback((frame,aspect)=>{
    if(pending.current)return;
    const update=live.current.observe(frame,aspect);
    if(update.frames)processFrames(update.frames,aspect);
    else if(update.state!=='release'||lastMatch.current?.status==='candidate')setFeedback(current=>current===guidance[update.state]?current:guidance[update.state]||guidance.ready);
  },[processFrames]);
  const camera=useConversationCamera(onFrame,onStop);

  const clearPrivate=useCallback(()=>{
    remote.leave();setPresenting(false);setShownText('');setRoomCode('');identity.current=null;dictionary.current=null;setAccount(null);setProfile(null);setResult(null);dispatchTranscript({type:'reset'});setReply('');setHistory([]);
  },[remote.leave]);
  const refresh=useCallback(async()=>{
    const version=++refreshVersion.current;
    camera.stop();dictionary.current=null;setProfile(null);setLoading(true);setError('');
    try{
      const auth=await fetch(`${apiUrl}/api/auth/me`,{credentials:'include',cache:'no-store'});
      const authData=await auth.json();
      if(auth.status===401){if(mounted.current&&version===refreshVersion.current)clearPrivate();return;}
      if(!auth.ok)throw new Error(authData.error||'Бүртгэлээ шалгаж чадсангүй. Дахин оролдоно уу.');
      if(!mounted.current||version!==refreshVersion.current)return;
      if(!authData.account){clearPrivate();return;}
      if(identity.current&&identity.current!==authData.account.id)clearPrivate();
      const data=await fetchSignPages('/api/signs/mine','signs',50,{ownerId:authData.account.id,isCurrent:()=>mounted.current&&version===refreshVersion.current});
      if(!mounted.current||version!==refreshVersion.current)return;
      const built=await buildDictionaryAsync(data.signs,()=>mounted.current&&version===refreshVersion.current);
      if(!built)return;
      dictionary.current=built;identity.current=authData.account.id;setProfile(built);setAccount(authData.account);
    }catch(cause){if(mounted.current&&version===refreshVersion.current){clearPrivate();setError(cause.message);}}
    finally{if(mounted.current&&version===refreshVersion.current)setLoading(false);}
  },[camera.stop,clearPrivate]);
  useEffect(()=>{
    mounted.current=true;refresh();
    const verify=async()=>{
      if(document.hidden)return;
      try{
        const response=await fetch(`${apiUrl}/api/auth/me`,{credentials:'include',cache:'no-store'});
        const data=await response.json();
        if(!mounted.current)return;
        // A hidden page already stopped its camera. Never retain another account's templates.
        if(!response.ok||!data.account||data.account.id!==identity.current){camera.stop();clearPrivate();refresh();}
      }catch{camera.stop();clearPrivate();setError('Холболт тасарлаа. Дохиогоо дахин ачаална уу.');}
    };
    document.addEventListener('visibilitychange',verify);
    window.addEventListener('focus',verify);
    return ()=>{mounted.current=false;refreshVersion.current++;document.removeEventListener('visibilitychange',verify);window.removeEventListener('focus',verify);dictionary.current=null;};
    // Account changes are handled by visibility revalidation, without restarting refresh on setAccount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[refresh]);

  useEffect(()=>{if(captions.current)captions.current.scrollTop=captions.current.scrollHeight;},[sentence]);
  const undo=()=>dispatchTranscript({type:'undo'});
  const send=async(text,speaker)=>{
    if(!text.trim()||sending)return;
    setError('');setSending(true);
    const sender=identity.current,version=refreshVersion.current;
    try{
      if(mode==='online')await remote.send(text.trim());
      if(!mounted.current||sender!==identity.current||version!==refreshVersion.current)return;
      setHistory(current=>[...current.slice(-49),{id:crypto.randomUUID(),text:text.trim().slice(0,2000),speaker}]);
      if(speaker==='me')dispatchTranscript({type:'sent',text});else setReply(current=>current===text?'':current);
    }catch(cause){setError(cause.message);}finally{setSending(false);}
  };
  useEffect(()=>{
    if(presenting){camera.stop();presentation.current?.showModal();}
    else presentation.current?.close();
  },[presenting,camera.stop]);

  return <main className="site-shell conversation-shell">
    <header className="topbar"><Link className="brand" href="/" aria-label="Гарын тоглоом нүүр хуудас"><span className="brand-mark"><Hand size={18}/></span><span>ГАРЫН<span>ТОГЛООМ</span></span></Link><nav className="top-nav" aria-label="Үндсэн цэс"><Link href="/learn"><ArrowLeft size={14}/> Дохио хадгалах</Link><Link href="/">Тоглоом</Link></nav></header>
    <section className="conversation-intro"><div><p className="eyebrow">YOUR SIGNS. YOUR WORDS.</p><h1>Дохиогоор <span>ярилцъя.</span></h1><p>Өөрийн хадгалсан хөдөлгөөнөө үг болгон харуулж, хажуугийн хүнтэйгээ ярилцаарай.</p></div><span className="conversation-private"><ShieldCheck size={17}/> Камерын дүрс төхөөрөмж дээрээ үлдэнэ</span></section>
    <div className="conversation-modes" role="group" aria-label="Ярилцах хэлбэр"><button type="button" aria-pressed={mode==='local'} onClick={()=>{setMode('local');remote.leave();}}>Нэг төхөөрөмж дээр</button><button type="button" aria-pressed={mode==='online'} onClick={()=>setMode('online')}>Онлайнаар ярилцах</button></div>
    {account&&mode==='online'&&<section className="conversation-online" aria-label="Онлайн өрөө">{remote.room?<><div><b>Өрөө {remote.room.code}</b><p>{remote.room.members.length===2?'Хоёр хүн холбогдлоо. Илгээсэн текст нөгөө төхөөрөмжид харагдана.':'Энэ кодыг нөгөө хүндээ өгнө үү. Нэвтэрсэн бүртгэлээр нэгдэнэ.'}</p></div><button type="button" className="conversation-text-button" onClick={remote.leave}>Өрөөнөөс гарах</button></>:<><button type="button" className="button button-secondary" disabled={remote.busy} onClick={()=>remote.enter()}>Өрөө үүсгэх</button><form onSubmit={event=>{event.preventDefault();remote.enter(roomCode);}}><label htmlFor="conversation-code">Нэгдэх код</label><input id="conversation-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={roomCode} onChange={event=>setRoomCode(event.target.value.replace(/\D/g,''))} placeholder="6 оронтой код"/><button type="submit" className="button button-primary" disabled={remote.busy||roomCode.length!==6}>Нэгдэх</button></form></>}{remote.error&&<p role="alert">{remote.error}</p>}</section>}
    {loading?<div className="sign-empty" role="status">Таны дохионуудыг бэлдэж байна…</div>:!account?<section className="sign-empty"><Hand size={30}/><h2>{account?'Эхний дохиогоо хадгалаарай':'Эхлээд бүртгэлдээ нэвтэрнэ үү'}</h2><p>Learn дээр хөдөлгөөн болон Монгол, Англи утгаа хадгалсны дараа энд таньж харуулна.</p><Link className="button button-primary" href={account?'/learn':'/'}>{account?'Дохио хадгалах':'Нэвтрэх'} <ArrowRight size={16}/></Link></section>:<div className="conversation-grid">
      <section className="conversation-camera-panel" aria-label="Дохио таних камер">
        <div className="conversation-panel-heading"><h2><Camera size={18}/> Таны хөдөлгөөн</h2><span>{profile?.signCount||0} дохио бэлэн</span></div>
        {!profile?.signCount&&<p className="sign-help">Танд хадгалсан дохио алга. <Link href="/learn">Learn дээр дохиогоо хадгалах</Link> эсвэл доор бичгээр ярилцаарай.</p>}
        <div className="sign-camera" style={{aspectRatio:camera.aspect}}><video ref={camera.videoRef} className="sign-video" muted autoPlay playsInline aria-label="Ярилцах камер"/><canvas ref={camera.canvasRef} className="sign-canvas" aria-label="Гарын цэгүүд"/>
          {camera.state!=='on'&&<div className="sign-camera-placeholder"><Camera size={32}/><b>{camera.state==='loading'?'КАМЕР БЭЛДЭЖ БАЙНА…':'КАМЕРАА АСААГААД ЭХЭЛЬЕ'}</b><span>Дохио хийхэд нэг эсвэл хоёр гарыг автоматаар дагана.</span></div>}
          {camera.state==='on'&&<div className="conversation-live-captions" ref={captions} aria-label="Шууд танигдсан текст"><small>ШУУД ТЕКСТ</small><p>{sentence||'Дохиогоо хийгээрэй…'}</p></div>}
        </div>
        <p className="conversation-feedback" role="status">{camera.state==='on'?feedback:'Камераа асаагаад, хадгалсан дохиогоо хийнэ үү.'}</p>
        <div className="conversation-actions"><button type="button" className="button button-primary" disabled={camera.state==='loading'||!profile?.signCount} onClick={camera.state==='on'?camera.stop:camera.start}>{camera.state==='on'?<Pause size={16}/>:<Play size={16}/>} {camera.state==='on'?'Түр зогсоох':camera.state==='loading'?'Ачаалж байна…':'Камер асаах'}</button><button type="button" className="button button-secondary" disabled={camera.state!=='on'||pending.current} onClick={()=>processFrames(live.current.finish(),camera.aspect)}><Check size={15}/> Дохио дууссан</button></div>
        <details className="sign-diagnostics"><summary>Танилт хэрхэн ажиллах вэ?</summary><p>Энэ нь зөвхөн таны хадгалсан дохиотой харьцуулна. Ялгагдаж танигдсан үг шууд текстэд нэмэгдэнэ; тодорхойгүй хөдөлгөөнд үг нэмэхгүй. Дохиогоо хийгээд төгсгөлд нь түр барина уу. Дараагийн дохио руу хөдөлж шилжиж болно; ижил үгийг давтахдаа гараа түр холдуулна уу. Бүх дохионы хэлийг орчуулах загвар биш.</p><p>Сүүлийн 50 хувийн хадгалалтыг ашиглана. Хадгалалт бүрт олон өөр жишээ оруулах нь тустай. Яриа зөвхөн энэ хуудасны санах ойд байна.</p>{profile.skipped.length>0&&<p>{profile.skipped.length} дохионы жишээ танилтад тохирохгүй байна: {profile.skipped.map(s=>s.meaning).join(', ')}. Learn дээр гараа бүтнээр харуулж дахин хадгална уу.</p>}{camera.metrics&&<p>Хэмжсэн detection FPS: {camera.metrics.detectionFps.toFixed(1)} · MediaPipe: {camera.metrics.meanDetectionMs.toFixed(1)} ms</p>}{result&&<p>Харьцуулсан хугацаа: {result.latencyMs.toFixed(1)} ms{result.candidate?` · Зай: ${result.candidate.distance.toFixed(3)} (магадлал биш)`:''}</p>}</details>
      </section>
      <section className="conversation-text-panel" aria-label="Ярианы текст"><div className="conversation-panel-heading"><h2><MessageSquare size={18}/> Яриа</h2><label className="conversation-language">Үгийн хэл<select aria-label="Үг нэмэх хэл" value={language} onChange={event=>setLanguage(event.target.value)}><option value="mn">Монгол</option><option value="en">English</option></select></label></div>
        <div className="conversation-history" role="log" aria-label="Ярианы түүх" aria-live="polite">{history.length?history.map(entry=><article className={`conversation-bubble ${entry.speaker==='me'?'from-me':''}`} key={entry.id}><small>{entry.speaker==='me'?'Та':entry.name||'Хариулт'}</small><p>{entry.text}</p></article>):<div className="conversation-empty"><MessageSquare size={26}/><p>Таны үгс энд яриа болно.</p><span>Дохио → шууд текст → ярилцах</span></div>}</div>
        <form className="conversation-compose" onSubmit={event=>{event.preventDefault();send(sentence,'me');}}><label htmlFor="conversation-sentence">Таны өгүүлбэр · засаж болно</label><textarea id="conversation-sentence" value={sentence} maxLength={2000} onChange={event=>dispatchTranscript({type:'edit',text:event.target.value})} placeholder="Дохиогоо хийгээрэй, эсвэл энд бичээрэй…" rows={3}/><div className="conversation-actions"><button type="button" className="conversation-text-button" disabled={!words.length} onClick={undo}><Undo2 size={15}/> Буцаах</button><button type="button" className="conversation-text-button" disabled={!sentence.trim()} onClick={()=>{setShownText(sentence);setPresenting(true);}}>Хүнд харуулах</button><button type="submit" className="button button-primary" disabled={sending||!sentence.trim()||(mode==='online'&&(remote.busy||remote.room?.members.length!==2))}><Send size={15}/> Илгээх</button></div></form>
        {mode==='local'&&<form className="conversation-reply" onSubmit={event=>{event.preventDefault();send(reply,'other');}}><label htmlFor="conversation-reply">Хажуугийн хүн бичгээр хариулах</label><div><input id="conversation-reply" value={reply} maxLength={2000} onChange={event=>setReply(event.target.value)} placeholder="Хариултаа бичээрэй…"/><button type="submit" className="button button-secondary" disabled={!reply.trim()} aria-label="Хариулт илгээх"><Send size={16}/></button></div></form>}
        <button type="button" className="conversation-text-button conversation-clear" disabled={!history.length&&!sentence&&!reply&&!words.length&&!result} onClick={()=>{setHistory([]);dispatchTranscript({type:'reset'});setReply('');setShownText('');setResult(null);lastMatch.current=null;}}><Trash2 size={15}/> Яриаг цэвэрлэх</button>
      </section>
    </div>}
    {(error||camera.error)&&<p className="conversation-error" role="alert">{error||camera.error}</p>}
    <dialog className="conversation-present" aria-label="Танд хэлэх гэсэн нь" ref={presentation} onCancel={()=>setPresenting(false)}><p>Танд хэлэх гэсэн нь</p><div>{shownText}</div><button type="button" className="button button-primary" onClick={()=>setPresenting(false)}>Буцах</button></dialog>
    <footer className="conversation-footer"><Link href="/learn">Шинэ дохио хадгалах <ArrowRight size={14}/></Link><button type="button" className="conversation-text-button" disabled={loading} onClick={refresh}><RotateCcw size={14}/> Дохиогоо шинэчлэх</button></footer>
  </main>;
}
