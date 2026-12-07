import {ImageResponse} from 'next/og';
export const alt='Handplay — Learn gestures. Speak with your hands. Play together.';
export const size={width:1200,height:630};
export const contentType='image/png';
export const dynamic='force-static';
export default function OpenGraphImage(){
  return new ImageResponse(<div style={{width:'100%',height:'100%',background:'#101e16',color:'#f2f7ed',display:'flex',flexDirection:'column',padding:'62px 70px',fontFamily:'sans-serif'}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><span style={{display:'flex',fontSize:32,fontWeight:700}}>Handplay<span style={{color:'#b8f36b'}}> /</span></span><span style={{fontSize:19,color:'#bbcfb6'}}>LEARN · TALK · PLAY</span></div>
    <div style={{display:'flex',flexDirection:'column',marginTop:60,fontWeight:700,fontSize:76,lineHeight:1.1,letterSpacing:'-3px'}}><span>Speak with</span><span style={{color:'#b8f36b'}}>your hands.</span></div>
    <div style={{display:'flex',marginTop:28,fontSize:25,color:'#b9cbb3'}}>Your gestures. Your words. Your next game.</div>
    <div style={{display:'flex',gap:16,marginTop:42}}>{['Learn gestures','Gesture → text','Play together'].map(text=><div key={text} style={{display:'flex',padding:'14px 24px',fontSize:21,color:'#dcebd4',border:'1px solid #3a503d',borderRadius:10}}>{text}</div>)}</div>
  </div>,size);
}
