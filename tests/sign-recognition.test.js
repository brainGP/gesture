import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDictionary, buildDictionaryAsync, prepareSequence, recognizeSequence, dtwDistance } from '../lib/signs/recognition.js';
import { encodeSampleV2 } from '../lib/signs/sample-v2.js';
import { createLiveSession } from '../lib/signs/live-session.js';
import { motionFrames } from './fixtures/sign-motion.js';
const sample=frames=>encodeSampleV2(frames,{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3});
const sign=(id,frames)=>({_id:id,meaning:`Үг ${id}`,gloss:`Word ${id}`,samples:[sample(frames)]});

test('personal templates match static and dynamic samples with timing, translation and scale variation',()=>{
 const dictionary=buildDictionary([sign('static',motionFrames()),sign('wave',motionFrames({movement:'wave',shape:1}))]);
 const still=recognizeSequence(motionFrames({count:25,step:120,offset:.06,scale:.8}),dictionary);
 assert.equal(still.status,'candidate');assert.equal(still.candidate.id,'static');assert.equal(still.requiresConfirmation,false);
 const wave=recognizeSequence(motionFrames({count:40,step:110,movement:'wave',shape:1,noise:.001}),dictionary);
 assert.equal(wave.candidate?.id,'wave');assert.ok(wave.latencyMs>=0);assert.ok(!('confidence' in wave));
});
test('unknown, competing identical labels, anatomical hand differences and tracking gaps never force a word',()=>{
 const frames=motionFrames(),dictionary=buildDictionary([sign('a',frames),sign('b',frames)]);
 assert.equal(recognizeSequence(frames,dictionary).status,'uncertain');
 const one=buildDictionary([sign('a',frames)]);
 assert.equal(recognizeSequence(motionFrames({shape:4}),one).status,'unknown');
 assert.equal(recognizeSequence(motionFrames({hands:2}),one).status,'unknown');
 assert.equal(recognizeSequence(frames.map(f=>({...f,hands:f.hands.map(h=>({...h,handedness:'Right'}))})),one).status,'unknown');
 assert.equal(recognizeSequence(frames.map((f,i)=>i>10&&i<20?{...f,hands:[]}:f),one).status,'quality');
 assert.equal(recognizeSequence(frames.map(f=>({...f,hands:[]})),one).status,'quality');
 assert.equal(prepareSequence(frames.map((f,i)=>({...f,timeMs:i?0:f.timeMs}))),null);
});
test('two hand templates preserve relative position and unsupported samples are skipped',()=>{
 const frames=motionFrames({hands:2,movement:'wave'}),dictionary=buildDictionary([sign('two',frames),{_id:'broken',meaning:'Broken',samples:[{encoding:'future'}]}]);
 assert.equal(dictionary.skipped.length,1);assert.equal(recognizeSequence(frames,dictionary).candidate.id,'two');
 const a=prepareSequence(frames),b=prepareSequence(frames.map(f=>({...f,hands:f.hands.map(h=>h.handedness==='Right'?{...h,points:h.points.map(p=>[p[0]-.3,p[1],p[2]])}:h)})));
 assert.ok(dtwDistance(a,b)>.05);
});
test('live session emits a held sign once and requires release before repeating',()=>{
 const session=createLiveSession(),frames=motionFrames(),results=frames.map(f=>session.observe(f));
 assert.equal(results.filter(r=>r.state==='completed').length,1);
 assert.equal(results.at(-1).state,'release');
 for(let timeMs=5000;timeMs<=5700;timeMs+=100)session.observe({timeMs,hands:[]});
 assert.equal(motionFrames().map(f=>session.observe({...f,timeMs:f.timeMs+5800})).filter(r=>r.state==='completed').length,1);
 session.reset();assert.equal(session.finish(),null);
});
test('tracking interruptions abort unfinished gestures; finishing and reset do not duplicate output',()=>{
 const session=createLiveSession();motionFrames({count:8}).forEach(f=>session.observe(f));
 let result;for(let timeMs=800;timeMs<=1200;timeMs+=100)result=session.observe({timeMs,hands:[]});
 assert.notEqual(result.state,'completed');assert.equal(session.finish(),null);
 session.reset();motionFrames({count:11}).forEach(f=>session.observe(f));assert.equal(session.finish().length,11);assert.equal(session.finish(),null);
 session.reset();assert.equal(session.observe({timeMs:0,hands:[]}).state,'no-hands');
});
test('repeated saves with the same bilingual meaning form one label; async preparation cancels stale profiles',async()=>{
 const a=sign('first',motionFrames()),b={...a,_id:'again'};
 const dictionary=buildDictionary([a,b]);assert.equal(dictionary.signCount,1);assert.equal(dictionary.templates.length,2);assert.equal(recognizeSequence(motionFrames(),dictionary).status,'candidate');
 const prepared=await buildDictionaryAsync([a,b]);assert.equal(prepared.signCount,1);assert.equal(prepared.templates.length,2);
 assert.equal(await buildDictionaryAsync([a,b],()=>false),null);
});
