'use client';
import {CameraStage} from '@/components/studio/camera-stage';
import {PageHeader} from '@/components/studio/page-header';
import {fetchSignPages} from '@/lib/client-server';
import {readAccount,subscribeAccountChange} from '@/lib/client-requests';
import {usePageTitle} from '@/components/use-page-title';
import { useCallback, useEffect, useRef, useState, useReducer } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Camera, Check, Hand, MessageSquare, Pause, Play, RotateCcw, Send, Trash2, Undo2 } from 'lucide-react';
import { createRecognitionClient } from '@/lib/signs/recognition-client';
import { emptyTranscript,transcriptReducer } from '@/lib/signs/transcript';
import { useConversationCamera } from '@/components/use-conversation-camera';
import { useConversationRoom } from '@/components/use-conversation-room';

const guidance={ready:'Хадгалсан дохиогоо хийгээрэй.',capturing:'Дохиог уншиж байна…',release:'Дараагийн дохиогоо хийгээрэй.',interrupted:'Гар харагдахаа больсон тул энэ оролдлогыг цуцаллаа. Дахин хийнэ үү.','no-hands':'Нэг эсвэл хоёр гараа камерт харуулна уу.',completed:'Хадгалсан дохионуудтай харьцууллаа.'};

export default function ConversationClient(){
  const identity=useRef(null),presentation=useRef(null);
  const [mode,setMode]=useState('local'),[roomCode,setRoomCode]=useState(''),[sending,setSending]=useState(false),[presenting,setPresenting]=useState(false),[shownText,setShownText]=useState('');
  const remote=useConversationRoom(event=>setHistory(current=>[...current.slice(-49),{...event,speaker:'remote'}]));
  const recognizer=useRef(null),eventNumber=useRef(0),lastMatch=useRef(null),mounted=useRef(true),refreshVersion=useRef(0);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[account,setAccount]=useState(null),[profile,setProfile]=useState(null);
  const [feedback,setFeedback]=useState(guidance.ready),[result,setResult]=useState(null),[language,setLanguage]=useState('mn');
  const [draft,setDraft]=useState(null);
  const [transcript,dispatchTranscript]=useReducer(transcriptReducer,undefined,emptyTranscript);
  const sentence=transcript.text,words=transcript.segments;
  const [history,setHistory]=useState([]),[reply,setReply]=useState('');
  const onStop=useCallback(()=>{recognizer.current?.reset();lastMatch.current=null;setResult(null);setDraft(null);setFeedback(guidance.ready);},[]);
  const resultHandler=useRef(null);
  resultHandler.current=update=>{
    if(!mounted.current)return;
    if(update.state==='error'){camera.stop();setError(update.message);return;}
    if(update.previewChecked||update.result)setDraft(update.preview?.candidate||null);
    const match=update.result;
    if(match){
      lastMatch.current=match;setResult({...match,roundTripMs:update.roundTripMs});
      if(match.status==='candidate'){
        const text=language==='mn'?match.candidate.meaning:match.candidate.gloss||match.candidate.meaning;
        dispatchTranscript({type:'append',text,eventId:`${refreshVersion.current}:${++eventNumber.current}`});
        setFeedback('Текстэд нэмэгдлээ.');
      }else if(match.status==='quality')setFeedback('Хөдөлгөөн тод харагдсангүй. Гараа бүтнээр харуулаад дахин хийнэ үү.');
      else if(match.status==='unknown')setFeedback('Тохирох хадгалсан дохио олдсонгүй. Дахин хийх эсвэл Learn дээр жишээ нэмнэ үү.');
      else setFeedback('Дохио тодорхойгүй байна. Текст нэмсэнгүй; хөдөлгөөнөө дахин хийнэ үү.');
    }else if(update.state!=='release'||lastMatch.current?.status==='candidate')setFeedback(current=>current===guidance[update.state]?current:guidance[update.state]||guidance.ready);
  };
  const onFrame=useCallback((frame,aspect)=>recognizer.current?.observe(frame,aspect),[]);
  const camera=useConversationCamera(onFrame,onStop);
  usePageTitle(camera.state==='on'?'Дохио → текст · Шууд':'Дохио → текст');

  const clearPrivate=useCallback(()=>{
    remote.leave();setPresenting(false);setShownText('');setRoomCode('');identity.current=null;recognizer.current?.close();recognizer.current=null;setAccount(null);setProfile(null);setResult(null);setDraft(null);dispatchTranscript({type:'reset'});setReply('');setHistory([]);
  },[remote.leave]);
  const refresh=useCallback(async()=>{
    const version=++refreshVersion.current;
    camera.stop();recognizer.current?.close();recognizer.current=null;setProfile(null);setLoading(true);setError('');
    try{
      const authData=await readAccount();
      if(!mounted.current||version!==refreshVersion.current)return;
      if(!authData.account){clearPrivate();return;}
      if(identity.current&&identity.current!==authData.account.id)clearPrivate();
      const data=await fetchSignPages('/api/signs/mine','signs',50,{ownerId:authData.account.id,isCurrent:()=>mounted.current&&version===refreshVersion.current});
      if(!mounted.current||version!==refreshVersion.current)return;
      const client=createRecognitionClient(update=>resultHandler.current?.(update));recognizer.current=client;
      const built=await client.load(data.signs);
      if(!mounted.current||version!==refreshVersion.current){client.close();return;}
      identity.current=authData.account.id;setProfile(built);setAccount(authData.account);
    }catch(cause){if(mounted.current&&version===refreshVersion.current){clearPrivate();setError(cause.message);}}
    finally{if(mounted.current&&version===refreshVersion.current)setLoading(false);}
  },[camera.stop,clearPrivate]);
  useEffect(()=>{
    mounted.current=true;refresh();
    let verifying=false;
    const verify=async()=>{
      if(document.hidden||verifying)return;
      verifying=true;
      const version=refreshVersion.current;
      try{
        const data=await readAccount();
        if(!mounted.current||version!==refreshVersion.current)return;
        // A hidden page already stopped its camera. Never retain another account's templates.
        if(!data.account){camera.stop();clearPrivate();}
        else if(data.account.id!==identity.current){camera.stop();clearPrivate();refresh();}
      }catch{if(mounted.current&&version===refreshVersion.current){camera.stop();clearPrivate();setError('Холболт тасарлаа. Дохиогоо дахин ачаална уу.');}}
      finally{verifying=false;}
    };
    const unsubscribe=subscribeAccountChange(()=>{refreshVersion.current++;camera.stop();clearPrivate();refresh();});
    document.addEventListener('visibilitychange',verify);
    window.addEventListener('focus',verify);
    return ()=>{mounted.current=false;refreshVersion.current++;unsubscribe();document.removeEventListener('visibilitychange',verify);window.removeEventListener('focus',verify);recognizer.current?.close();recognizer.current=null;};
    // Account changes are handled by visibility revalidation, without restarting refresh on setAccount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[refresh]);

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
    <PageHeader title="Дохио → текст" backHref="/learn" backLabel="Learn" nextHref="/" nextLabel="Нүүр"/>
    <section className="conversation-intro"><div><h1>Дохиогоор ярь.</h1><p>Дохио бүрийг нэг удаа хийгээд дараагийнх руу үргэлжлүүлээрэй.</p></div>
      {account&&<label className="conversation-language"><span>Текстийн хэл</span><select aria-label="Үг нэмэх хэл" value={language} onChange={event=>setLanguage(event.target.value)}><option value="mn">Монгол</option><option value="en">English</option></select></label>}
    </section>
    {loading?<div className="sign-empty" role="status">Таны дохионуудыг бэлдэж байна…</div>:!account?<section className="sign-empty"><Hand size={30}/><h2>Эхлээд бүртгэлдээ нэвтэрнэ үү</h2><p>Learn дээр хадгалсан Монгол, Англи утгатай дохионуудаа энд ашиглана.</p><Link className="button button-primary" href="/">Нэвтрэх <ArrowRight size={16}/></Link></section>:<>
      {!profile?.signCount&&<p className="conversation-note">Танд хадгалсан дохио алга. <Link href="/learn">Learn дээр эхний дохиогоо хадгалаарай.</Link></p>}
      <div className="conversation-grid">
        <section className="conversation-camera-panel" aria-label="Дохио таних камер">
          <div className="conversation-panel-heading"><h2><Camera size={17}/> Камер</h2><span>{profile?.signCount||0} дохио бэлэн</span></div>
          <CameraStage videoRef={camera.videoRef} canvasRef={camera.canvasRef} active={camera.state==='on'} busy={camera.state==='loading'} onStart={camera.start} onStop={camera.stop} startDisabled={!profile?.signCount} startLabel="Камер асаах" stopLabel="Түр зогсоох" loadingLabel="Ачаалж байна…" aspect={camera.aspect} videoLabel="Ярилцах камер" canvasLabel="Гарын цэгүүд"/>
          <p className="conversation-feedback" role="status">{camera.state==='on'?feedback:'Камераа асаагаад, хадгалсан дохиогоо хийгээрэй.'}</p>
        </section>
        <section className="conversation-text-panel" aria-label="Ярианы текст">
          <div className="conversation-panel-heading"><h2>Таны өгүүлбэр</h2><span>Шууд текст</span></div>
          <label htmlFor="conversation-sentence" className="sr-only">Таны өгүүлбэр · засаж болно</label>
          <textarea id="conversation-sentence" value={sentence} maxLength={2000} onChange={event=>dispatchTranscript({type:'edit',text:event.target.value})} placeholder="Таны хэлэх үгс энд гарна…" rows={3}/>
          {draft&&<p className="conversation-draft" role="status" aria-label="Түр танигдсан үг">{language==='mn'?draft.meaning:draft.gloss||draft.meaning}<span aria-hidden="true">…</span></p>}
          <p className="sr-only" aria-live="polite" aria-label="Шууд танигдсан текст">{sentence}</p>
          <p className="conversation-edit-hint">Үгс автоматаар нэмэгдэнэ. Хүсвэл энд дарж засаж болно.</p>
          <div className="conversation-actions"><button type="button" className="conversation-text-button" disabled={!words.length} onClick={undo}><Undo2 size={16}/> Буцаах</button><button type="button" className="conversation-text-button" disabled={!history.length&&!sentence&&!reply&&!result} onClick={()=>{recognizer.current?.reset();setDraft(null);setHistory([]);dispatchTranscript({type:'reset'});setReply('');setShownText('');setResult(null);lastMatch.current=null;}}><Trash2 size={16}/> Яриаг цэвэрлэх</button><button type="button" className="button button-primary" disabled={!sentence.trim()} onClick={()=>{setShownText(sentence);setPresenting(true);}}>Хүнд харуулах <ArrowRight size={16}/></button></div>
        </section>
      </div>
      <details className="conversation-extras"><summary>Бичгээр болон онлайнаар ярилцах</summary><div className="conversation-extra-body">
        <div className="conversation-modes" role="group" aria-label="Ярилцах хэлбэр"><button type="button" aria-pressed={mode==='local'} onClick={()=>{setMode('local');remote.leave();}}>Нэг төхөөрөмж дээр</button><button type="button" aria-pressed={mode==='online'} onClick={()=>setMode('online')}>Онлайнаар ярилцах</button></div>
        {mode==='online'&&<section className="conversation-online" aria-label="Онлайн өрөө">{remote.room?<><div><b>Өрөө {remote.room.code}</b><p>{remote.room.members.length===2?'Хоёр хүн холбогдлоо. Илгээсэн текст нөгөө төхөөрөмжид харагдана.':'Энэ кодыг нөгөө хүндээ өгнө үү. Нэвтэрсэн бүртгэлээр нэгдэнэ.'}</p></div><button type="button" className="conversation-text-button" onClick={remote.leave}>Өрөөнөөс гарах</button></>:<><button type="button" className="button button-secondary" disabled={remote.busy} onClick={()=>remote.enter()}>Өрөө үүсгэх</button><form onSubmit={event=>{event.preventDefault();remote.enter(roomCode);}}><label htmlFor="conversation-code">Нэгдэх код</label><input id="conversation-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={roomCode} onChange={event=>setRoomCode(event.target.value.replace(/\D/g,''))} placeholder="6 оронтой код"/><button type="submit" className="button button-primary" disabled={remote.busy||roomCode.length!==6}>Нэгдэх</button></form></>}{remote.error&&<p role="alert">{remote.error}</p>}</section>}
        <div className="conversation-history" role="log" aria-label="Ярианы түүх" aria-live="polite">{history.length?history.map(entry=><article className={`conversation-bubble ${entry.speaker==='me'?'from-me':''}`} key={entry.id}><small>{entry.speaker==='me'?'Та':entry.name||'Хариулт'}</small><p>{entry.text}</p></article>):<p className="conversation-empty">Илгээсэн өгүүлбэр болон хариултууд энд харагдана.</p>}</div>
        <form className="conversation-send" onSubmit={event=>{event.preventDefault();send(sentence,'me');}}><span>Дээрх өгүүлбэрээ ярианд нэмэх</span><button type="submit" className="button button-primary" disabled={sending||!sentence.trim()||(mode==='online'&&(remote.busy||remote.room?.members.length!==2))}><Send size={15}/> Илгээх</button></form>
        {mode==='local'&&<form className="conversation-reply" onSubmit={event=>{event.preventDefault();send(reply,'other');}}><label htmlFor="conversation-reply">Хажуугийн хүн бичгээр хариулах</label><div><input id="conversation-reply" value={reply} maxLength={2000} onChange={event=>setReply(event.target.value)} placeholder="Хариултаа бичээрэй…"/><button type="submit" className="button button-secondary" disabled={!reply.trim()} aria-label="Хариулт илгээх"><Send size={16}/></button></div></form>}
      </div></details>
      <details className="sign-diagnostics"><summary>Тусламж ба танилтын мэдээлэл</summary><div className="conversation-extra-body"><p>Хадгалсан дохио бүрээ нэг удаа бүтнээр нь хийгээд гараа буулгалгүй дараагийнх руу шилжиж болно. Ижил үгийг давтахдаа хөдөлгөөнөө дахин бүтнээр нь хийнэ. Нэг байрлалд барьсан гар үгийг давхар нэмэхгүй. Тодорхойгүй эсвэл дутуу хөдөлгөөнд үг нэмэхгүй.</p><button type="button" className="conversation-text-button" disabled={camera.state!=='on'} onClick={()=>recognizer.current?.finish(camera.aspect)}><Check size={15}/> Дохио дууссан</button><p>{profile.processingMode==='worker'?'Танилт тусдаа worker дээр ажиллаж байна.':'Worker боломжгүй тул үндсэн thread дээр ажиллаж байна.'} Давталтаас ялгасан {profile.cycleCount||0} хөдөлгөөн.</p>{profile.skipped.length>0&&<p>{profile.skipped.length} дохионы жишээ танилтад тохирохгүй байна: {profile.skipped.map(s=>s.meaning).join(', ')}. Learn дээр дахин хадгална уу.</p>}{camera.metrics&&<p>Detection FPS: {camera.metrics.detectionFps.toFixed(1)} · MediaPipe: {camera.metrics.meanDetectionMs.toFixed(1)} ms</p>}{result&&<p>Харьцуулалт: {result.latencyMs.toFixed(1)} ms · Ажигласан хөдөлгөөн: {result.observedMs?.toFixed(0)} ms</p>}</div></details>
    </>}
    {(error||camera.error)&&<p className="conversation-error" role="alert">{error||camera.error}</p>}
    <dialog className="conversation-present" aria-label="Танд хэлэх гэсэн нь" ref={presentation} onCancel={()=>setPresenting(false)}><p>Танд хэлэх гэсэн нь</p><div>{shownText}</div><button type="button" className="button button-primary" onClick={()=>setPresenting(false)}>Буцах</button></dialog>
    <footer className="conversation-footer"><Link href="/learn">Дохио нэмэх <ArrowRight size={14}/></Link><button type="button" className="conversation-text-button" disabled={loading} onClick={refresh}><RotateCcw size={14}/> Дохиогоо шинэчлэх</button></footer>
  </main>;
}
