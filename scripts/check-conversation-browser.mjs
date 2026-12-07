// External Playwright only; synthetic camera/tracker, never real recognition accuracy.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { encodeSampleV2 } from '../lib/signs/sample-v2.js';
import { motionFrames } from '../tests/fixtures/sign-motion.js';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as socketClient } from 'socket.io-client';
import { installConversationRooms } from '../lib/conversation-rooms.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=18191,url=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:process.env.CONVERSATION_TEST_DIR||new URL('..',import.meta.url),stdio:'ignore'});
let browser,remotePeer;
const remoteHttp=createServer(),remoteIo=new Server(remoteHttp,{addTrailingSlash:false,cors:{origin:url,credentials:true}});
const remoteRooms=installConversationRooms(remoteIo,async()=>({_id:'fixture-account',displayName:'Online tester'}));
try{
 await new Promise(resolve=>remoteHttp.listen(18192,'127.0.0.1',resolve));
 for(let i=0;i<100;i++){try{if((await fetch(url+'/conversation')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined,timeout:30000});
 const page=await browser.newPage({viewport:{width:1280,height:960}});page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const frames=motionFrames(),sample=encodeSampleV2(frames,{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3});
 await page.addInitScript(({points})=>{
  window.__cameraMode='denied';window.__handCount=1;window.__shape=0;window.__stopped=0;
  window.__fixtureVision={FilesetResolver:{forVisionTasks:async()=>({})},HandLandmarker:{createFromOptions:async()=>({close(){},detectForVideo(){window.__firstDetectAt??=performance.now();return {landmarks:window.__handCount?[points.map((p,j)=>({x:p[0],y:p[1]-(j>0&&j%4===0?window.__shape*.1:0),z:p[2]+(j>0&&j%4===0?window.__shape*.06:0)}))]:[],handedness:window.__handCount?[[{categoryName:'Left',score:.98}]]:[]};}})}};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   if(window.__cameraMode==='denied')throw new DOMException('Denied','NotAllowedError');
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');
   const timer=setInterval(()=>{ctx.fillStyle='#17321b';ctx.fillRect(0,0,640,480);ctx.fillStyle='#b8f36b';ctx.fillText(String(Date.now()),20,20);},33);
   const stream=canvas.captureStream(30);window.__testStream=stream;
   stream.getTracks().forEach(track=>{const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);window.__stopped++;stop();};});return stream;
  }});
 },{points:frames[0].hands[0].points});
 let signedIn=false,ambiguous=false;
 const byeSample=encodeSampleV2(motionFrames({shape:2}),{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3});
 await page.route('**/api/auth/me',route=>route.fulfill({status:signedIn?200:401,json:{account:signedIn?{id:'owner',name:'Tester'}:null}}));
 await page.route('**/api/signs/mine',route=>route.fulfill({json:{ownerId:'owner',signs:[{_id:'hello',meaning:'Сайн уу',gloss:'Hello',samples:[sample]},...(ambiguous?[{_id:'other',meaning:'Өөр үг',gloss:'Other',samples:[sample]}]:[{_id:'bye',meaning:'Баяртай',gloss:'Goodbye',samples:[byeSample]}])]}}));
 // Bridge the production websocket-only client to an isolated Socket.IO server.
 await page.routeWebSocket('**/socket.io**',route=>{
  const incoming=new URL(route.url());
  const upstream=new WebSocket(`ws://127.0.0.1:18192${incoming.pathname.replace('/api/realtime/socket.io','/socket.io')}${incoming.search}`),queued=[];
  route.onMessage(message=>{if(upstream.readyState===WebSocket.OPEN)upstream.send(message);else queued.push(message);});
  upstream.addEventListener('open',()=>queued.splice(0).forEach(message=>upstream.send(message)));
  upstream.addEventListener('message',event=>route.send(event.data));
  upstream.addEventListener('close',()=>route.close());
  route.onClose(()=>upstream.close());
 });
 let patched=false;
 await page.route(/\/_next\/static\/(?:immutable\/)?chunks\/.*\.js(?:\?.*)?$/,async route=>{
  const response=await route.fetch();let body=await response.text();
  if(!body.includes('Камерын хэсэг нээгдсэнгүй')){await route.fulfill({response});return;}
  const expression=/(let\{FilesetResolver:\w+,HandLandmarker:\w+\}=)(await (?:Promise\.all\(\[.*?\]\)\.then\(\w+\.bind\(\w+,\d+\)\)|\w+\.A\(\d+\)))/;
  assert.match(body,expression,'Camera import shape changed; adjust fixture substitution.');
  body=body.replace(expression,'$1window.__fixtureVision');patched=true;
  await route.fulfill({response,body,headers:{...response.headers(),'content-type':'application/javascript'}});
 });
 await page.goto(url+'/conversation',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'Эхлээд бүртгэлдээ нэвтэрнэ үү'}).waitFor();assert.equal(await page.getByRole('button',{name:'Камер асаах',exact:true}).count(),0);
 signedIn=true;await page.getByRole('button',{name:'Дохиогоо шинэчлэх'}).click();
 await page.getByRole('button',{name:'Камер асаах',exact:true}).click();await page.getByRole('alert').filter({hasText:'Камерын зөвшөөрөл'}).waitFor();assert.ok(patched);
 await page.evaluate(()=>{
  window.__cameraMode='allowed';
  const observer=new MutationObserver(()=>{
   const draft=document.querySelector('.conversation-draft');
   if(draft&&!window.__firstPreviewAt){window.__firstPreviewAt=performance.now();window.__firstPreviewText=draft.textContent;window.__textAtPreview=document.querySelector('#conversation-sentence').value;}
  });
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});
 });await page.getByRole('button',{name:'Камер асаах',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#conversation-sentence')?.value==='Сайн уу');
 const firstWordMs=await page.evaluate(()=>performance.now()-window.__firstDetectAt);
 const preview=await page.evaluate(()=>({at:window.__firstPreviewAt-window.__firstDetectAt,text:window.__firstPreviewText,committed:window.__textAtPreview}));
 assert.match(preview.text,/Сайн уу/);assert.equal(preview.committed,'');assert.ok(preview.at<firstWordMs);
 assert.equal(await page.locator('.conversation-draft').count(),0,'Stable output removes the provisional text.');
 assert.ok(firstWordMs<1200,`Synthetic static first-word latency ${firstWordMs}ms`);
 assert.match(await page.locator('.sign-diagnostics').textContent(),/Танилт тусдаа worker/);
 console.log(`Synthetic browser camera-start-to-preview: ${preview.at.toFixed(1)}ms; camera-start-to-word: ${firstWordMs.toFixed(1)}ms (worker active; not physical-camera latency).`);
 await page.waitForTimeout(1800);
 assert.equal(await page.locator('#conversation-sentence').inputValue(),'Сайн уу');assert.equal(await page.getByRole('button',{name:'Үгийг нэмэх'}).count(),0);
 await page.screenshot({path:'/tmp/hand-games-conversation-desktop.png',fullPage:true});
 await page.evaluate(()=>window.__shape=2);
 await page.waitForFunction(()=>document.querySelector('#conversation-sentence')?.value==='Сайн уу Баяртай');
 await page.waitForTimeout(1400);assert.equal(await page.locator('#conversation-sentence').inputValue(),'Сайн уу Баяртай');
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.ok((await page.locator('#conversation-sentence').boundingBox()).height<=200,'Phone sentence area should leave space for camera and controls.');
 await page.screenshot({path:'/tmp/hand-games-conversation-mobile.png',fullPage:true});await page.setViewportSize({width:1280,height:960});
 await page.getByRole('button',{name:'Буцаах',exact:true}).click();
 const release=async()=>{await page.evaluate(()=>window.__handCount=0);await page.waitForTimeout(850);await page.evaluate(()=>{window.__shape=0;window.__handCount=1;});};
 await release();await page.waitForFunction(()=>document.querySelector('#conversation-sentence')?.value==='Сайн уу Сайн уу');
 await page.getByRole('button',{name:'Буцаах',exact:true}).click();assert.equal(await page.locator('#conversation-sentence').inputValue(),'Сайн уу');
 assert.equal(await page.locator('.conversation-extras').getAttribute('open'),null);
 await page.getByText('Бичгээр болон онлайнаар ярилцах',{exact:true}).click();
 await page.locator('#conversation-sentence').fill('Зассан өгүүлбэр');await page.getByRole('button',{name:'Илгээх',exact:true}).click();await page.getByRole('log').getByText('Зассан өгүүлбэр').waitFor();
 await page.locator('#conversation-reply').fill('Сайн байна');await page.getByRole('button',{name:'Хариулт илгээх'}).click();await page.getByRole('log').getByText('Сайн байна').waitFor();
 await page.getByLabel('Үг нэмэх хэл').selectOption('en');await release();await page.waitForFunction(()=>document.querySelector('#conversation-sentence')?.value==='Hello');
 await page.getByRole('button',{name:'Хүнд харуулах',exact:true}).click();await page.getByRole('dialog').getByText('Hello',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.__testStream.getVideoTracks()[0].readyState),'ended');
 await page.getByRole('button',{name:'Буцах',exact:true}).click();
 await page.getByRole('button',{name:'Камер асаах',exact:true}).click();
 await page.getByRole('button',{name:'Түр зогсоох',exact:true}).click();assert.ok(await page.evaluate(()=>window.__stopped)>0);
 await page.getByRole('button',{name:'Камер асаах',exact:true}).click();await page.getByRole('button',{name:'Түр зогсоох',exact:true}).waitFor();
 await page.evaluate(()=>window.__testStream.getVideoTracks()[0].dispatchEvent(new Event('ended')));await page.getByRole('alert').filter({hasText:'Камерын холболт тасарлаа'}).waitFor();
 await page.getByRole('button',{name:'Яриаг цэвэрлэх'}).click();assert.equal(await page.locator('#conversation-sentence').inputValue(),'');assert.equal(await page.getByRole('log').locator('article').count(),0);
 await page.screenshot({path:'/tmp/hand-games-conversation-idle-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'/tmp/hand-games-conversation-idle-mobile.png',fullPage:true});
 await page.getByRole('button',{name:'Онлайнаар ярилцах'}).click();await page.getByRole('button',{name:'Өрөө үүсгэх',exact:true}).click();
 const roomLabel=page.locator('.conversation-online b');await roomLabel.waitFor();const code=(await roomLabel.textContent()).match(/\d{6}/)[0];
 remotePeer=socketClient('http://127.0.0.1:18192/conversation',{transports:['websocket'],reconnection:false});
 await new Promise((resolve,reject)=>{remotePeer.once('connect',resolve);remotePeer.once('connect_error',reject);});
 await new Promise((resolve,reject)=>remotePeer.timeout(2000).emit('conversation:join',{code},(error,data)=>error||data.error?reject(error||new Error(data.error)):resolve()));
 await page.getByText('Хоёр хүн холбогдлоо. Илгээсэн текст нөгөө төхөөрөмжид харагдана.').waitFor();
 const incoming=new Promise(resolve=>remotePeer.once('conversation:message',resolve));
 await page.locator('#conversation-sentence').fill('Онлайн мэндчилгээ');await page.getByRole('button',{name:'Илгээх',exact:true}).click();assert.equal((await incoming).text,'Онлайн мэндчилгээ');
 await new Promise((resolve,reject)=>remotePeer.timeout(2000).emit('conversation:message',{text:'Онлайн хариулт'},(error,data)=>error||data.error?reject(error||new Error(data.error)):resolve()));
 await page.getByRole('log').getByText('Онлайн хариулт').waitFor();
 await page.getByRole('button',{name:'Нэг төхөөрөмж дээр',exact:true}).click();remotePeer.disconnect();
 ambiguous=true;await page.getByRole('button',{name:'Дохиогоо шинэчлэх'}).click();await page.getByRole('button',{name:'Камер асаах',exact:true}).click();
 await page.getByRole('status').filter({hasText:'Дохио тодорхойгүй байна'}).waitFor();assert.equal(await page.getByRole('button',{name:'Үгийг нэмэх'}).count(),0);assert.equal(await page.locator('#conversation-sentence').inputValue(),'');
 await page.evaluate(()=>window.__shape=4);await page.getByRole('status').filter({hasText:'Тохирох хадгалсан дохио олдсонгүй'}).waitFor();assert.equal(await page.locator('#conversation-sentence').inputValue(),'');
 signedIn=false;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.getByRole('heading',{name:'Эхлээд бүртгэлдээ нэвтэрнэ үү'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('Conversation browser fixtures passed: auth gate, denied/retry, matched/unknown/ambiguous gestures, automatic append without confirmation, on-camera word transitions, release/repeat, undo/edit/send, typed reply, language, phone presentation, online create/join/text/reply/leave, pause/resume, track-ended, clear, account logout, mobile overflow, no runtime errors.');
 console.log('Environment: '+await browser.version()+'. Synthetic camera/tracker; not real webcam accuracy or performance.');
}finally{remotePeer?.disconnect();remoteRooms.close();await new Promise(resolve=>remoteIo.close(resolve));await browser?.close();server.kill('SIGTERM');}
