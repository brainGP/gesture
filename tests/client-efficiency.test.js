import test from 'node:test';
import assert from 'node:assert/strict';
import {createReadClient} from '../lib/client-requests.js';
import {readRoomSession,saveRoomSession} from '../lib/browser-storage.js';
import {siteOrigin,pageMetadata} from '../lib/site-metadata.js';

const memory=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};};
test('private reads deduplicate in flight but always revalidate after completion',async()=>{
  let calls=0,release;
  const client=createReadClient({fetcher:()=>{calls++;return new Promise(resolve=>{release=()=>resolve(Response.json({account:{id:'one'}}));});}});
  const a=client.read('/api/auth/me');assert.equal(client.read('/api/auth/me'),a);assert.equal(calls,1);
  release();await a;
  const b=client.read('/api/auth/me');assert.equal(calls,2);release();await b;
});
test('public memory cache expires, force refresh bypasses it, and failures are not cached',async()=>{
  let calls=0,time=0,fail=false;
  const client=createReadClient({now:()=>time,fetcher:async()=>{calls++;return Response.json(fail?{error:'offline'}:{players:[]},{status:fail?503:200});}});
  const options={ttlMs:10};await client.read('/api/leaderboard',options);await client.read('/api/leaderboard',options);assert.equal(calls,1);
  time=11;await client.read('/api/leaderboard',options);assert.equal(calls,2);
  await client.read('/api/leaderboard',{...options,force:true});assert.equal(calls,3);
  client.invalidate();fail=true;await assert.rejects(client.read('/api/leaderboard',options),/offline/);
  fail=false;await client.read('/api/leaderboard',options);assert.equal(calls,5);
});
test('account invalidation rejects late old-account responses and guest 401 is valid',async()=>{
  let release;
  const client=createReadClient({fetcher:()=>new Promise(resolve=>{release=()=>resolve(Response.json({account:{id:'old'}}));})});
  const pending=client.read('/api/auth/me');client.invalidate();release();await assert.rejects(pending,/Account changed/);
  const guest=createReadClient({fetcher:async()=>Response.json({account:null},{status:401})});
  assert.deepEqual(await guest.read('/api/auth/me',{guest:true}),{account:null});
});
test('private reads bypass HTTP caches and do not persist account data',async()=>{
  const calls=[];const client=createReadClient({fetcher:async(...args)=>{calls.push(args);return Response.json({account:null});}});
  await client.read('/api/auth/me');assert.equal(calls[0][1].cache,'no-store');assert.equal(calls[0][1].credentials,'include');
});
test('room sessions expire, validate data and migrate legacy tokens without changing them',()=>{
  const storage=memory(),legacy=memory(),value={name:'Tester',code:'123456',playerKey:'a-secret-room-key'};
  legacy.setItem('hand-games-session',JSON.stringify(value));
  assert.deepEqual(readRoomSession({storage,legacy,now:100}),value);
  assert.equal(legacy.getItem('hand-games-session'),null);
  assert.deepEqual(readRoomSession({storage,legacy,now:101}),value);
  assert.equal(readRoomSession({storage,legacy,now:100+86400000}),null);
  assert.equal(saveRoomSession({name:'Tester',code:'bad'},{storage,now:100}),false);
  storage.setItem('hand-games-session','{broken');assert.equal(readRoomSession({storage,legacy}),null);
});
test('blocked tab storage preserves a valid legacy resume token and does not throw',()=>{
  const legacy=memory(),value={name:'Tester',code:'123456',playerKey:'token'};
  legacy.setItem('hand-games-session',JSON.stringify(value));
  const blocked={getItem:()=>null,setItem:()=>{throw new Error('QuotaExceeded');},removeItem:()=>{}};
  assert.deepEqual(readRoomSession({storage:blocked,legacy,now:100}),value);
  assert.ok(legacy.getItem('hand-games-session'));
});
test('metadata uses a safe deployment origin and route-specific canonical previews',()=>{
  assert.equal(siteOrigin({APP_ORIGIN:'https://custom.example.test/path'}),'https://custom.example.test');
  assert.equal(siteOrigin({APP_ORIGIN:'https://user:secret@example.test',VERCEL_PROJECT_PRODUCTION_URL:'production.example.test'}),'https://production.example.test');
  assert.equal(siteOrigin({APP_ORIGIN:'javascript:alert(1)'}),'https://gesture-red-pi.vercel.app');
  const metadata=pageMetadata('Learn','description','/learn');
  assert.equal(metadata.alternates.canonical,'/learn');assert.equal(metadata.openGraph.url,'/learn');assert.equal(metadata.twitter.card,'summary_large_image');
});
