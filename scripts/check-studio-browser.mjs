// Local UI + standalone Socket.IO fixture. No Atlas, real email or real camera.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {io} from 'socket.io-client';
import {WebSocket} from 'ws';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url='http://127.0.0.1:18193',backendUrl='http://127.0.0.1:18194',cwd=new URL('..',import.meta.url);
const frontend=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','18193'],{cwd,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',MONGODB_URI:''},stdio:['ignore','pipe','pipe']});
const backend=spawn(process.execPath,['server.js'],{cwd,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',MONGODB_URI:'',PORT:'18194',APP_ORIGIN:url,VERCEL:'',REALTIME_MODE:''},stdio:['ignore','pipe','pipe']});
let logs='',browser,peer;for(const child of [frontend,backend]){child.stdout.on('data',c=>logs+=c);child.stderr.on('data',c=>logs+=c);}
const waitFor=async target=>{for(let i=0;i<80;i++){try{await fetch(target,{signal:AbortSignal.timeout(800)});return;}catch{}await new Promise(r=>setTimeout(r,150));}throw new Error('Server did not start: '+logs);};
try{
 await Promise.all([waitFor(url),waitFor(backendUrl)]);
 browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined,timeout:30000});const page=await browser.newPage({viewport:{width:1280,height:960}});page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Page runtime error:',e.message);});
 await page.addInitScript(()=>{
  localStorage.setItem('handplay-language','en');window.__cameraAllowed=false;window.__cameraRequests=0;
  window.__fixtureVision={FilesetResolver:{forVisionTasks:async()=>({})},HandLandmarker:{createFromOptions:async()=>({close(){},detectForVideo(){return {landmarks:[],handedness:[]};}})}};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   window.__cameraRequests++;if(!window.__cameraAllowed)throw new DOMException('Denied','NotAllowedError');
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');
   const timer=setInterval(()=>{ctx.fillStyle='#19351c';ctx.fillRect(0,0,640,480);ctx.fillText(String(Date.now()),12,12);},33);
   const stream=canvas.captureStream(30);window.__testStream=stream;stream.getTracks().forEach(t=>{const stop=t.stop.bind(t);t.stop=()=>{clearInterval(timer);stop();};});return stream;
  }});
 });
 let signedIn=false;const account={id:'fixture',name:'Tester',coins:100};
 await page.route('**/api/auth/me',r=>r.fulfill({json:{account:signedIn?account:null}}));
 await page.route('**/api/leaderboard',r=>r.fulfill({json:{players:[]}}));
 await page.route('**/api/auth/request-code',r=>r.fulfill({json:{ok:true}}));
 await page.route('**/api/auth/verify-code',r=>{signedIn=true;return r.fulfill({json:{account}});});
 await page.route('**/api/auth/logout',r=>{signedIn=false;return r.fulfill({json:{ok:true}});});
 await page.routeWebSocket('**/socket.io**',route=>{
  const u=new URL(route.url()),upstream=new WebSocket(`ws://127.0.0.1:18194${u.pathname.replace('/api/realtime/socket.io','/socket.io')}${u.search}`,{headers:{origin:url}}),queue=[];
  upstream.on('error',()=>route.close()); // A deliberate client reconnect may close an unfinished bridge handshake.
  route.onMessage(m=>upstream.readyState===WebSocket.OPEN?upstream.send(m):queue.push(m));upstream.addEventListener('open',()=>queue.splice(0).forEach(m=>upstream.send(m)));upstream.addEventListener('message',e=>route.send(e.data));upstream.addEventListener('close',()=>route.close());route.onClose(()=>upstream.close());
 });
 await page.route(/\/_next\/static\/(?:immutable\/)?chunks\/.*\.js(?:\?.*)?$/,async route=>{
  const response=await route.fetch();let body=await response.text();
  if(body.includes('minHandDetectionConfidence')&&body.includes('Permissions-Policy header')){
   const pattern=/(let\{FilesetResolver:\w+,HandLandmarker:\w+\}=)(await (?:Promise\.all\(\[.*?\]\)\.then\(\w+\.bind\(\w+,\d+\)\)|\w+\.A\(\d+\)))/;
   assert.match(body,pattern);body=body.replace(pattern,'$1window.__fixtureVision');
  }
  await route.fulfill({response,body});
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Play together.'}).waitFor();
 assert.equal(await page.locator('input[type=range]').count(),0);
 await page.getByRole('button',{name:'Rules',exact:true}).first().click();await page.getByRole('dialog',{name:'How to play'}).waitFor();await page.getByRole('button',{name:'Close rules'}).click();
 await page.locator('.account-button').click();await page.locator('#auth-email').fill('fixture@example.test');await page.locator('#auth-name').fill('Tester');await page.getByRole('button',{name:'EMAIL ME A CODE'}).click();await page.locator('#auth-code').fill('123456');await page.getByRole('button',{name:'VERIFY & SIGN IN'}).click();await page.locator('.wallet-pill').waitFor();
 await page.locator('.account-button').click();await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
 await page.getByRole('tab',{name:/Rock · Paper · Scissors/}).click();await page.locator('#create-name').fill('Camera tester');
 await page.locator('#best-of').click();await page.getByRole('option',{name:'Three rounds · best of 3',exact:true}).click();await page.locator('#best-of').click();await page.getByRole('option',{name:'One round · best of 1',exact:true}).click();
 await page.locator('.bot-choice input').check();await page.locator('.stake-options summary').click();assert.equal(await page.locator('#coin-bet').isDisabled(),true);assert.equal(await page.locator('#create-stake').isDisabled(),true);await page.locator('.stake-options summary').click();
 await page.screenshot({path:'/tmp/handplay-home-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/tmp/handplay-home-mobile.png',fullPage:true});await page.setViewportSize({width:1280,height:960});
 await page.getByRole('button',{name:'CREATE ROOM',exact:true}).click();await page.locator('.game-camera-stage').waitFor();
 assert.equal(await page.evaluate(()=>window.__cameraRequests),0,'Entering a room must not automatically request camera access.');
 const stage=page.locator('.game-camera-stage'),start=page.getByRole('button',{name:'Start camera',exact:true});
 const a=await stage.boundingBox(),b=await start.boundingBox();assert.ok(Math.abs(a.x+a.width/2-b.x-b.width/2)<2&&Math.abs(a.y+a.height/2-b.y-b.height/2)<2);
 await start.click();await page.getByRole('alert').filter({hasText:'камер'}).waitFor();await page.evaluate(()=>window.__cameraAllowed=true);await start.click();await page.getByRole('button',{name:'Stop camera',exact:true}).waitFor();
 const oldCode=await page.locator('.room-code').textContent();await page.locator('.ready-button').click();await page.locator('.studio-countdown b').waitFor();
 const c=await page.locator('.studio-countdown').boundingBox(),d=await stage.boundingBox();assert.ok(Math.abs(c.x+c.width/2-d.x-d.width/2)<2&&Math.abs(c.y+c.height/2-d.y-d.height/2)<2);
 await page.screenshot({path:'/tmp/handplay-match-countdown.png',fullPage:true});
 for(let i=0;i<25;i++){
  await page.waitForFunction(()=>document.querySelector('.postgame-card')||document.querySelector('.manual-input .move-button:not(:disabled)'));
  if(await page.locator('.postgame-card').count())break;
  await page.locator('.manual-input').evaluate(el=>el.open=true);await page.locator('.manual-input .move-button').first().click();
  await page.waitForTimeout(850);
 }
 await page.locator('.postgame-card').waitFor();assert.equal(await page.evaluate(()=>window.__testStream.getVideoTracks()[0].readyState),'ended');
 await page.getByRole('button',{name:/REMATCH · NEW ROOM/}).click();await page.waitForFunction(old=>document.querySelector('.room-code')&&document.querySelector('.room-code').textContent!==old,oldCode);await page.getByRole('button',{name:'LEAVE',exact:true}).click();await page.getByRole('heading',{name:'Play together.'}).waitFor();
 peer=io(backendUrl,{transports:['websocket'],reconnection:false,extraHeaders:{origin:url}});await new Promise((resolve,reject)=>{peer.once('connect',resolve);peer.once('connect_error',reject);});
 const created=new Promise(resolve=>peer.once('room:joined',resolve));peer.emit('room:create',{name:'Friend',game:'huruudah'});const {code}=await created;
 await page.locator('#join-name').fill('Visitor');await page.locator('#join-code').fill(code);await page.getByRole('button',{name:'JOIN ROOM',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.player-card').length===2);await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:'/tmp/handplay-match-mobile.png',fullPage:true});await page.getByRole('button',{name:'LEAVE',exact:true}).click();
 await page.goto(url+'/rules');await page.getByRole('heading',{name:'Дүрэм',exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.getByRole('button',{name:'Change language'}).click();await page.getByText('Number guess',{exact:true}).click();await page.getByText(/After both choices lock/).waitFor();await page.screenshot({path:'/tmp/handplay-rules-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('Studio browser passed: desktop/mobile Home, dropdowns, bot-disabled stakes, mocked OTP/sign-out, help dialog, explicit centered camera permission/retry, centered match countdown, real standalone bot game/result/rematch, friend join/leave, camera cleanup, bilingual Rules, no sliders/overflow/runtime errors.');
 console.log('Environment: '+await browser.version()+'. Synthetic camera/model, mocked email/account; no live-provider or webcam accuracy claim.');
}catch(error){console.error('Studio fixture server logs:',logs);if(browser){for(const context of browser.contexts())for(const page of context.pages()){console.error('UI status:',await page.locator('.toast').textContent().catch(()=>''));await page.screenshot({path:'/tmp/handplay-studio-failure.png',fullPage:true}).catch(()=>{});}}throw error;}
finally{peer?.close();await browser?.close();for(const child of [frontend,backend])child.kill('SIGTERM');}
