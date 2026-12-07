// Боловсролын үзүүлэн: production drawing.js-тэй ижил topology.
export const links = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
export function drawLandmarks(canvas, hands) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for (const points of hands) {
    ctx.strokeStyle='#76edaa'; ctx.lineWidth=3;
    for(const [a,b] of links){
      ctx.beginPath();ctx.moveTo(points[a].x*canvas.width,points[a].y*canvas.height);
      ctx.lineTo(points[b].x*canvas.width,points[b].y*canvas.height);ctx.stroke();
    }
    points.forEach((p,i)=>{
      const x=p.x*canvas.width,y=p.y*canvas.height;
      ctx.fillStyle='#f4fff8';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
      ctx.font='bold 14px Arial';ctx.fillText(String(i),x+6,y-6);
    });
  }
}
