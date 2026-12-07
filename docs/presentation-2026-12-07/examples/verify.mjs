// Documentation/demo utilities only. Real webcam accuracy биш.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {evaluate} from './evaluate.mjs';
import {classifyHand} from './hand-recognition.snapshot.js';
import {beats} from './game-rules.snapshot.js';
import {baselineFingers} from './02-baseline.js';
let checks=0;
for(const [snapshot,source] of [['hand-recognition.snapshot.js','hand-recognition.js'],['game-rules.snapshot.js','game-rules.js']]){
 assert.equal(await readFile(new URL(snapshot,import.meta.url),'utf8'),await readFile(new URL('../../../lib/'+source,import.meta.url),'utf8'));checks++;
}
assert.equal(classifyHand([],'rps'),null);checks++;
for(const [a,b,result] of [['rock','scissors',1],['paper','rock',1],['scissors','paper',1],['rock','paper',-1],['paper','paper',0]]){assert.equal(beats('rps',a,b),result);checks++;}
const points=Array.from({length:21},()=>({x:.5,y:.5,z:0}));
for(const i of [8,12,16,20])points[i].y=.1;
assert.deepEqual(baselineFingers(points),[true,true,true,true]);checks++;
assert.deepEqual(baselineFingers(points.map(p=>({...p,y:1-p.y}))),[false,false,false,false]);checks++;
const sample=[{split:'validation',expected:'A',predicted:'A',latencyMs:'500'},{split:'validation',expected:'A',predicted:'B',latencyMs:'700'},{split:'validation',expected:'B',predicted:'unknown',latencyMs:'900'},{split:'validation',expected:'unknown',predicted:'A',latencyMs:'800'},{split:'train',expected:'A',predicted:'A',latencyMs:'1'}];
const m=evaluate(sample);assert.equal(m.attempts,4);assert.equal(m.excluded,1);assert.equal(m.accuracy,.25);assert.equal(m.unknownFalsePositiveRate,1);assert.equal(m.knownRejectionRate,1/3);assert.equal(m.latencyP50,700);assert.equal(m.latencyP95,900);assert.equal(m.perLabel.find(l=>l.label==='A').precision,.5);assert.equal(m.perLabel.find(l=>l.label==='A').recall,.5);checks+=9;
const empty=evaluate([]);assert.equal(empty.accuracy,null);assert.equal(empty.attempts,0);checks+=2;
console.log(JSON.stringify({utilityAssertions:checks,passed:true,note:'Synthetic utility tests; recognition accuracy биш.'}));
