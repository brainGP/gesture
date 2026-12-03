export const emptyTranscript=()=>({text:'',segments:[],seen:[]});

// Session-only text. Duplicate completion events cannot append the same word
// again; a deliberate new gesture can still repeat the word.
export function transcriptReducer(state,action){
  if(action.type==='reset')return emptyTranscript();
  if(action.type==='edit')return {...state,text:action.text.slice(0,2000),segments:[]};
  if(action.type==='append'){
    const text=action.text?.trim();
    if(!text||!action.eventId||state.seen.includes(action.eventId))return state;
    const next=[state.text.trimEnd(),text].filter(Boolean).join(' ');
    const seen=[...state.seen.slice(-99),action.eventId];
    if(next.length>2000)return {...state,seen};
    return {text:next,seen,segments:[...state.segments.slice(-99),{before:state.text,after:next,text,eventId:action.eventId}]};
  }
  if(action.type==='undo'){
    const last=state.segments.at(-1);
    return last&&state.text===last.after?{...state,text:last.before,segments:state.segments.slice(0,-1)}:state;
  }
  if(action.type==='sent'){
    const sent=action.text.trim();
    if(state.text.trim()===sent)return {...state,text:'',segments:[]};
    // New gesture words may have arrived while an online send awaited its ACK.
    if(sent&&state.text.startsWith(sent+' ')){
      const remove=sent.length+1;
      return {...state,text:state.text.slice(remove),segments:state.segments.filter(segment=>segment.after.length>remove).map(segment=>({...segment,before:segment.before.slice(remove),after:segment.after.slice(remove)}))};
    }
  }
  return state;
}
