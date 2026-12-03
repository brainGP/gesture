import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyTranscript,transcriptReducer as reduce } from '../lib/signs/transcript.js';
import { createLiveSession } from '../lib/signs/live-session.js';
import { motionFrames } from './fixtures/sign-motion.js';

test('recognized words append without confirmation, deduplicate events and support genuine repeated words',()=>{
 let state=emptyTranscript();state=reduce(state,{type:'append',text:'Сайн уу',eventId:'one'});
 assert.equal(state.text,'Сайн уу');const same=reduce(state,{type:'append',text:'Сайн уу',eventId:'one'});assert.equal(same,state);
 state=reduce(state,{type:'append',text:'Сайн уу',eventId:'two'});assert.equal(state.text,'Сайн уу Сайн уу');
 state=reduce(state,{type:'undo'});assert.equal(state.text,'Сайн уу');
 assert.equal(reduce(state,{type:'append',text:'Сайн уу',eventId:'two'}).text,'Сайн уу');
 state=reduce(state,{type:'edit',text:'Зассан'});assert.equal(reduce(state,{type:'undo'}).text,'Зассан');
 assert.equal(reduce(state,{type:'append',text:'',eventId:'empty'}),state);
 assert.equal(reduce(state,{type:'reset'}).text,'');
});
test('automatic words arriving during an online send are retained with working undo',()=>{
 let state=reduce(emptyTranscript(),{type:'append',text:'Hello',eventId:'a'});
 state=reduce(state,{type:'append',text:'world',eventId:'b'});
 state=reduce(state,{type:'sent',text:'Hello'});assert.equal(state.text,'world');
 assert.equal(reduce(state,{type:'undo'}).text,'');
 state=reduce(state,{type:'sent',text:'world'});assert.equal(state.text,'');
 const edited=reduce(state,{type:'edit',text:'An edited reply'});assert.equal(reduce(edited,{type:'sent',text:'Something else'}).text,'An edited reply');
 const full=reduce(state,{type:'edit',text:'a'.repeat(2000)});assert.equal(reduce(full,{type:'append',text:'word',eventId:'full'}).text.length,2000);
});
test('a new visible hand pose starts another gesture automatically, while a held pose emits once',()=>{
 const session=createLiveSession();
 const first=motionFrames({count:60,step:50}),second=motionFrames({count:60,step:50,shape:2});
 const results=[...first,...second.map(frame=>({...frame,timeMs:frame.timeMs+3000}))].map(frame=>session.observe(frame));
 assert.equal(results.filter(result=>result.state==='completed').length,2);
 const steady=createLiveSession();assert.equal(motionFrames({count:150,step:33.4}).map(frame=>steady.observe(frame)).filter(result=>result.state==='completed').length,1);
});
