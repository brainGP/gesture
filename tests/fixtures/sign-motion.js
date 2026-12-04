// Deterministic geometric fixtures, not recordings or evidence of recognition accuracy.
export function motionFrames({ count=50, hands=1, movement='still', shape=0, noise=0, scale=1, offset=0, step=100 }={}) {
  let seed=47;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296-.5;};
  return Array.from({length:count},(_,i)=>({timeMs:i*step,hands:Array.from({length:hands},(_,h)=>{
    const t=i/(count-1), dx=movement==='wave'?Math.sin(t*Math.PI*2)*.14:movement==='right'?t*.25:0;
    const points=Array.from({length:21},(_,j)=>[.36+(j%4)*.025,.65-Math.floor(j/4)*.03,.01]);
    points[0]=[.36,.7,0];points[9]=[.38,.5,.01];points[5]=[.31,.53,0];points[17]=[.46,.54,.02];
    for(let j=1;j<21;j++) if(j%4===0) {points[j][1]-=shape*.1;points[j][2]+=shape*.06;}
    const worldPoints=points.map(p=>p.map((v,k)=>(v-points[0][k])*.1));
    return {handedness:h?'Right':'Left',handednessScore:.98,worldPoints,points:points.map(p=>[.5+(p[0]-.5)*scale+dx+offset+h*.25+random()*noise,.5+(p[1]-.5)*scale+random()*noise,p[2]+random()*noise])};
  })}));
}

export function repeatedMotionFrames(count=5,hands=1){
  const one=motionFrames({count:31,step:1000/30,movement:'wave',hands,shape:.5});
  return Array.from({length:count*30+1},(_,i)=>({...one[i%30],timeMs:i*1000/30}));
}
