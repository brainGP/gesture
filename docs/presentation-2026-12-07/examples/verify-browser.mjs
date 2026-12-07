// Run with an already started demo server. Browser fixtures, no real webcam.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true});
const checks=[],errors=[];
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'text/javascript',body:`export const FilesetResolver={forVisionTasks:async()=>({})};export const HandLandmarker={createFromOptions:async()=>({close(){},detectForVideo(){return {landmarks:[],worldLandmarks:[]};}})};`}));
 await page.addInitScript(()=>{
  navigator.mediaDevices.getUserMedia=async()=>{
   if(window.__denyCamera)throw new DOMException('Denied','NotAllowedError');
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const context=canvas.getContext('2d');
   const timer=setInterval(()=>{context.fillStyle='#153425';context.fillRect(0,0,640,480);context.fillText(String(Date.now()),20,30);},30);
   const stream=canvas.captureStream(30);window.__stream=stream;
   const track=stream.getVideoTracks()[0],original=track.stop.bind(track);track.stop=()=>{clearInterval(timer);original();};return stream;
  };
 });
 await page.goto('http://127.0.0.1:8097',{waitUntil:'networkidle'});
 assert.equal(await page.locator('#start').isEnabled(),true);checks.push('initial controls');
 await page.locator('#start').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Гараа камерын'));
 assert.equal(await page.locator('#stop').isEnabled(),true);checks.push('start with simulated stream/model');
 await page.locator('#mode').selectOption('rps');assert.equal(await page.locator('#play').isDisabled(),true);checks.push('no hand disables bot');
 await page.locator('#stop').click();assert.equal(await page.evaluate(()=>window.__stream.getVideoTracks()[0].readyState),'ended');checks.push('stop releases camera');
 await page.evaluate(()=>window.__denyCamera=true);await page.locator('#start').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('нээгдсэнгүй'));assert.equal(await page.locator('#start').isEnabled(),true);checks.push('permission denial recovers controls');
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));checks.push('mobile no horizontal overflow');
 assert.equal((await page.request.get('http://127.0.0.1:8097/.env')).status(),404);checks.push('server excludes env');
 assert.deepEqual(errors,[]);checks.push('no uncaught browser error');
 const result={passed:true,checks,note:'Simulated browser fixtures. Real CDN/model download, permission popup, webcam recognition not validated.'};console.log(JSON.stringify(result));await writeFile(new URL('../evidence/demo-browser.json',import.meta.url),JSON.stringify(result,null,2));
}finally{await browser.close();}
