import {readFile} from 'node:fs/promises';
// CSV: split,expected,predicted,latencyMs,device,condition
// Label дотор comma оруулахгүй. unknown = тольд байхгүй / татгалзсан.
export function evaluate(rows){
 const data=rows.filter(r=>r.split==='validation'&&r.expected&&r.predicted);
 const labels=[...new Set(data.map(r=>r.expected).filter(x=>x!=='unknown'))];
 const perLabel=labels.map(label=>{
  const tp=data.filter(r=>r.expected===label&&r.predicted===label).length;
  const fp=data.filter(r=>r.expected!==label&&r.predicted===label).length;
  const fn=data.filter(r=>r.expected===label&&r.predicted!==label).length;
  const precision=tp+fp?tp/(tp+fp):0,recall=tp+fn?tp/(tp+fn):0;
  return {label,tp,fp,fn,precision,recall,f1:precision+recall?2*precision*recall/(precision+recall):0};
 });
 const negatives=data.filter(r=>r.expected==='unknown'),known=data.filter(r=>r.expected!=='unknown');
 const latency=data.map(r=>r.latencyMs===''?NaN:Number(r.latencyMs)).filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);
 const avg=key=>perLabel.length?perLabel.reduce((s,r)=>s+r[key],0)/perLabel.length:null;
 const confusion={};for(const r of data){confusion[r.expected]??={};confusion[r.expected][r.predicted]=(confusion[r.expected][r.predicted]||0)+1;}
 return {note:'Зөвхөн оруулсан validation мөр. Webcam-ийг энэ script ажиллуулахгүй.',attempts:data.length,excluded:rows.length-data.length,accuracy:data.length?data.filter(r=>r.expected===r.predicted).length/data.length:null,macroPrecision:avg('precision'),macroRecall:avg('recall'),macroF1:avg('f1'),unknownFalsePositiveRate:negatives.length?negatives.filter(r=>r.predicted!=='unknown').length/negatives.length:null,knownRejectionRate:known.length?known.filter(r=>r.predicted==='unknown').length/known.length:null,latencyP50:latency.length?latency[Math.ceil(latency.length*.5)-1]:null,latencyP95:latency.length?latency[Math.ceil(latency.length*.95)-1]:null,perLabel,confusion};
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 if(!process.argv[2])throw new Error('CSV зам оруулна уу: node evaluate.mjs validation.csv');
 const lines=(await readFile(process.argv[2],'utf8')).trim().split(/\r?\n/),header=lines.shift().split(',');
 const rows=lines.filter(Boolean).map(line=>Object.fromEntries(line.split(',').map((v,i)=>[header[i],v.trim()])));
 console.log(JSON.stringify(evaluate(rows),null,2));
}
