import { buildDictionaryAsync } from './recognition.js';
import { createLiveRecognizer } from './live-recognizer.js';

// One frame in flight, one newest frame waiting. Never accumulate stale video.
// Reset/close invalidate results from a stopped camera or a previous account.
export function createRecognitionClient(onUpdate,{workerFactory=()=>new Worker(new URL('./recognition.worker.js',import.meta.url),{type:'module'})}={}){
  let worker=null,engine=null,generation=0,requestId=0,inFlight=null,queued=null,finishQueued=null,closed=false,loadWaiter=null,mode='worker',sentAt=0,ready=false;
  const clear=()=>{generation++;inFlight=null;queued=null;finishQueued=null;engine?.reset();worker?.postMessage({type:'reset',generation});};
  const publish=update=>{if(!closed)onUpdate(update);};
  function send(type,frame,aspect){
    const id=++requestId,started=performance.now(),epoch=generation;
    inFlight=id;sentAt=started;
    if(worker)worker.postMessage({type,generation,requestId:id,frame,aspect});
    else setTimeout(()=>{
      if(closed||epoch!==generation||!engine)return;
      receive({type:'update',generation:epoch,requestId:id,update:type==='finish'?engine.finish(aspect):engine.observe(frame,aspect)},started);
    },0);
  }
  function flush(){
    if(queued){const next=queued;queued=null;send('frame',next.frame,next.aspect);}
    else if(finishQueued!=null){const aspect=finishQueued;finishQueued=null;send('finish',null,aspect);}
  }
  function receive(data,started){
    if(closed||data.generation!==generation)return;
    if(data.type==='loaded'){ready=true;loadWaiter?.resolve({...data.profile,processingMode:mode});loadWaiter=null;return;}
    if(data.type==='error'){
      ready=false;inFlight=null;queued=null;finishQueued=null;
      if(loadWaiter){loadWaiter.reject(new Error(data.message));loadWaiter=null;}
      else publish({state:'error',message:data.message});return;
    }
    if(data.type==='update'&&data.requestId===inFlight){
      inFlight=null;
      publish({...data.update,processingMode:mode,roundTripMs:performance.now()-(started??sentAt)});flush();
    }
  }
  return {
    async load(signs){
      clear();loadWaiter?.reject(new Error('Loading cancelled.'));loadWaiter=null;
      worker?.terminate();worker=null;engine=null;closed=false;ready=false;mode='worker';const epoch=generation;
      return new Promise((resolve,reject)=>{
        loadWaiter={resolve,reject};
        const fallback=async()=>{
          if(closed||epoch!==generation)return;
          worker?.terminate();worker=null;mode='main-thread';
          try{const dictionary=await buildDictionaryAsync(signs,()=>!closed&&epoch===generation);if(!dictionary)return;engine=createLiveRecognizer(dictionary);const {templates,...profile}=dictionary;receive({type:'loaded',generation:epoch,profile:{...profile,templateCount:templates.length,cycleCount:templates.filter(t=>t.source==='cycle').length}});}
          catch{receive({type:'error',generation:epoch,message:'Дохионы санг бэлдэж чадсангүй. Дахин ачаална уу.'});}
        };
        try{
          worker=workerFactory();worker.onmessage=event=>receive(event.data);
          worker.onerror=event=>{event.preventDefault?.();if(loadWaiter)void fallback();else receive({type:'error',generation,message:'Дохио боловсруулах worker зогслоо. Дохиогоо дахин ачаална уу.'});};
          worker.postMessage({type:'load',generation,signs});
        }catch{void fallback();}
      });
    },
    observe(frame,aspect){if(closed||!ready||(!worker&&!engine))return;if(inFlight){queued={frame,aspect};return;}send('frame',frame,aspect);},
    finish(aspect){if(closed||!ready||(!worker&&!engine))return;if(inFlight){finishQueued=aspect;return;}send('finish',null,aspect);},
    reset(){clear();},
    close(){clear();closed=true;ready=false;worker?.terminate();worker=null;engine=null;loadWaiter?.reject(new Error('Loading cancelled.'));loadWaiter=null;}
  };
}
