import { buildDictionaryAsync } from './recognition.js';
import { createLiveRecognizer } from './live-recognizer.js';
let engine=null,version=0;
self.onmessage=async({data})=>{
  const {type,generation}=data;
  try{
    if(type==='load'){
      const current=++version;engine=null;
      const dictionary=await buildDictionaryAsync(data.signs,()=>current===version);
      if(!dictionary)return;
      engine=createLiveRecognizer(dictionary);
      const {templates,...profile}=dictionary;
      self.postMessage({type:'loaded',generation,profile:{...profile,templateCount:templates.length,cycleCount:templates.filter(t=>t.source==='cycle').length},mode:'worker'});
    }else if(type==='reset'){engine?.reset();}
    else if(engine){
      const update=type==='finish'?engine.finish(data.aspect):engine.observe(data.frame,data.aspect);
      self.postMessage({type:'update',generation,update,requestId:data.requestId});
    }
  }catch{self.postMessage({type:'error',generation,message:'Дохио боловсруулахад алдаа гарлаа. Дохиогоо дахин ачаална уу.'});}
};
