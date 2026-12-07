// Optional browser dependency lives outside the application. Uses fixture tracking,
// never a physical webcam. Build with `npm run build -- --webpack` first.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { normalizeCaptureSample } from '../lib/sign-contributions.js';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const port=18190,url=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:new URL('..',import.meta.url),stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url+'/learn')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL||undefined,timeout:30000});
 const page=await browser.newPage({viewport:{width:1280,height:960}});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.__cameraMode='denied';window.__handCount=1;
  const points=Array.from({length:21},(_,i)=>({x:.3+(i%4)*.025,y:.65-Math.floor(i/4)*.03,z:.01}));
  points[0]={x:.3,y:.7,z:0};points[9]={x:.32,y:.5,z:.01};points[5]={x:.25,y:.53,z:0};points[17]={x:.4,y:.54,z:.02};
  window.__fixtureVision={FilesetResolver:{forVisionTasks:async()=>({})},HandLandmarker:{createFromOptions:async()=>({close(){},detectForVideo(){const count=window.__handCount;return {landmarks:Array.from({length:count},()=>points),worldLandmarks:Array.from({length:count},()=>points.map(p=>({x:p.x*.1,y:p.y*.1,z:p.z*.1}))),handedness:Array.from({length:count},(_,i)=>[{categoryName:i?'Right':'Left',score:.98}])};}})}};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   if(window.__cameraMode==='denied')throw new DOMException('Denied','NotAllowedError');
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');
   const timer=setInterval(()=>{ctx.fillStyle='#17321b';ctx.fillRect(0,0,640,480);ctx.fillStyle='#b8f36b';ctx.fillText(String(Date.now()),20,20);},33);
   const stream=canvas.captureStream(30);window.__testStream=stream;stream.getTracks().forEach(t=>{const stop=t.stop.bind(t);t.stop=()=>{clearInterval(timer);stop();};});return stream;
  }});
 });
 await page.route('**/api/auth/me',r=>r.fulfill({json:{account:{id:'owner',name:'Capture tester',signReviewer:false}}}));
 await page.route('**/api/signs/lessons',r=>r.fulfill({json:{lessons:[]}}));
 let submitted;let ownSigns=[];
 await page.route('**/api/signs/mine',async r=>{if(r.request().method()==='GET')return r.fulfill({json:{signs:ownSigns,ownerId:'owner'}});submitted=r.request().postDataJSON();assert.ok(submitted.samples.every(sample=>normalizeCaptureSample(sample).quality.accepted));ownSigns=[{_id:'fixture',...submitted}];return r.fulfill({status:201,json:{id:'fixture'}});});
 // Test-only response substitution: exercise the production page with predictable
 // landmark outputs. No test hook or alternate model is added to app source.
 let patched=false;
 await page.route(/\/_next\/static\/(?:immutable\/)?chunks\/.*\.js(?:\?.*)?$/,async route=>{
  const response=await route.fetch();let body=await response.text();
  if(!body.includes('Camera preview could not be opened.')){await route.fulfill({response});return;}
  const expression=/(let\{FilesetResolver:\w+,HandLandmarker:\w+\}=)(await (?:Promise\.all\(\[.*?\]\)\.then\(\w+\.bind\(\w+,\d+\)\)|\w+\.A\(\d+\)))/;
  assert.match(body,expression,'Camera import shape changed: update browser fixture substitution.');
  body=body.replace(expression,'$1window.__fixtureVision');patched=true;
  await route.fulfill({response,body,headers:{...response.headers(),'content-type':'application/javascript'}});
 });
 await page.goto(url+'/learn', { waitUntil:'domcontentloaded', timeout:30000 });
 const viewport=page.locator('.learn-camera'),start=page.getByRole('button',{name:'START CAMERA'});
 const bounds=await viewport.boundingBox(),control=await start.boundingBox();
 assert.ok(Math.abs(bounds.x+bounds.width/2-control.x-control.width/2)<2);
 assert.ok(Math.abs(bounds.y+bounds.height/2-control.y-control.height/2)<2);
 assert.equal(await viewport.locator('video').count(),1);assert.equal(await viewport.locator('canvas').count(),1);
 await page.screenshot({path:'/tmp/hand-games-learn-camera-idle-desktop.png',fullPage:true});
 await start.click();
 await page.getByText(/Camera permission was denied/).waitFor();assert.ok(patched);
 await page.evaluate(()=>window.__cameraMode='allowed');await page.getByRole('button',{name:'START CAMERA'}).click();
 await page.getByRole('button',{name:'STOP CAMERA'}).waitFor();
 assert.equal(await page.locator('#sign-hands').count(),0);
 await page.locator('#sign-meaning').fill('Сайн уу');await page.locator('#sign-gloss').fill('Hello');
 await page.getByRole('button',{name:'RECORD GESTURE',exact:true}).click();
 const countdown=await page.locator('.studio-countdown').boundingBox(),camera=await viewport.boundingBox();
 assert.ok(countdown&&Math.abs(countdown.x+countdown.width/2-camera.x-camera.width/2)<2&&Math.abs(countdown.y+countdown.height/2-camera.y-camera.height/2)<2);
 await page.waitForTimeout(4300);await page.evaluate(()=>window.__handCount=2);
 await page.getByText('Recording ready.').first().waitFor({timeout:12000});
 await page.getByRole('button',{name:'SAVE GESTURE',exact:true}).waitFor();
 assert.equal(await page.locator('.learn-review-surface canvas').count(),1);
 assert.equal(await page.locator('input[type=range]').count(),0,'Landmark replay must not expose a slider.');
 assert.equal(await viewport.locator('video').count(),1,'Review must preserve the camera element.');
 await page.getByRole('button',{name:'Play sequence',exact:true}).click();
 await page.getByRole('button',{name:'Pause sequence',exact:true}).waitFor();
 await page.screenshot({path:'/tmp/hand-games-learn-camera-review-desktop.png',fullPage:true});
 await page.getByRole('button',{name:'RECORD AGAIN',exact:true}).click();
 await page.waitForTimeout(3200);await page.evaluate(()=>window.__handCount=0);
 await page.locator('.sign-repetition-list').locator('..').evaluate(el=>el.open=true);
 await page.getByText(/Previous take retained/).waitFor({timeout:12000});
 await page.evaluate(()=>window.__handCount=1);
 await page.getByRole('button',{name:'SAVE GESTURE',exact:true}).click();
 await page.getByText('Saved.').waitFor();
 assert.equal(submitted.samples.length,1);assert.equal(submitted.samples[0].configuration.requiredHands,'auto');assert.equal(submitted.gloss,'Hello');assert.equal(submitted.meaning,'Сайн уу');
 assert.equal(submitted.samples[0].schemaVersion,3);assert.ok(submitted.samples[0].frameCount>60,'High-rate capture must retain more than the old 60-frame ceiling.');assert.ok(submitted.samples[0].capture.trackedHz>12);
 await page.screenshot({path:'/tmp/hand-games-learn-simple-desktop.png',fullPage:true});
 await page.evaluate(()=>window.__testStream.getVideoTracks()[0].dispatchEvent(new Event('ended')));
 await page.getByText(/Camera connection ended/).waitFor();await page.getByRole('button',{name:'START CAMERA'}).waitFor();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'/tmp/hand-games-learn-simple-mobile.png',fullPage:true});
 await page.getByRole('button',{name:'START CAMERA'}).click();await page.getByRole('button',{name:'STOP CAMERA'}).waitFor();await page.getByRole('button',{name:'RECORD GESTURE',exact:true}).click();await page.getByRole('button',{name:'STOP CAMERA'}).click();await page.getByRole('button',{name:'START CAMERA'}).waitFor();
 assert.deepEqual(errors,[]);console.log('Browser fixtures passed: permission denied/retry, no hand selector, automatic one/two-hand capture, failed-retry retention, one-take private save with both meanings, camera-ended/countdown cancellation cleanup, mobile overflow, no runtime errors.');
 console.log('Environment: '+await browser.version()+', synthetic canvas stream and fixture landmarks. Not webcam accuracy or FPS evidence.');
}finally{await browser?.close();server.kill('SIGTERM');}
