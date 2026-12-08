// Actual recognition worker + synthetic moving landmarks, never webcam accuracy.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {encodeSampleV3} from '../lib/signs/sample-v3.js';
import {motionFrames,repeatedMotionFrames} from '../tests/fixtures/sign-motion.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url='http://127.0.0.1:18223',cwd=process.env.CONTINUOUS_TEST_DIR||new URL('..',import.meta.url);
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','18223'],{cwd,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null'},stdio:['ignore','pipe','pipe']});
let browser,logs='';server.stdout.on('data',s=>logs+=s);server.stderr.on('data',s=>logs+=s);
const meta={configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-08T00:00:00Z',aspectRatio:4/3};
const a=motionFrames({count:31,step:1000/30,movement:'wave',shape:.5}),b=motionFrames({count:31,step:1000/30,movement:'wave',shape:2});
const recordedB=Array.from({length:151},(_,i)=>({...b[i%30],timeMs:i*1000/30}));
const signs=[{_id:'a',meaning:'Сайн уу',gloss:'Hello',samples:[encodeSampleV3(repeatedMotionFrames(),meta)]},{_id:'b',meaning:'Баярлалаа',gloss:'Thanks',samples:[encodeSampleV3(recordedB,meta)]}];
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(url+'/conversation')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,logs);
  browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const unknown=motionFrames({count:31,step:1000/30,movement:'wave',shape:4});
  await page.addInitScript(({stream,unknown})=>{
    window.__motionIndex=0;
    window.__fixtureVision={FilesetResolver:{forVisionTasks:async()=>({})},HandLandmarker:{createFromOptions:async()=>({close(){},detectForVideo(){
      window.__firstDetectAt??=performance.now();const i=window.__motionIndex++,frame=stream[i]||unknown[(i-stream.length)%unknown.length];
      const map=points=>points.map(p=>({x:p[0],y:p[1],z:p[2]}));
      return {landmarks:frame.hands.map(h=>map(h.points)),worldLandmarks:frame.hands.map(h=>map(h.worldPoints)),handedness:frame.hands.map(h=>[{categoryName:h.handedness,score:.98}])};
    }})}};
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');
      const timer=setInterval(()=>{ctx.fillStyle='#15301c';ctx.fillRect(0,0,640,480);ctx.fillStyle='#b8f36b';ctx.fillText(String(Date.now()),20,20);},33);
      const stream=canvas.captureStream(30);window.__testStream=stream;
      stream.getTracks().forEach(track=>{const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();};});return stream;
    }});
  },{stream:[...a,...b],unknown});
  await page.route('**/api/auth/me',r=>r.fulfill({json:{account:{id:'owner',name:'Tester'}}}));
  await page.route('**/api/signs/mine',r=>r.fulfill({json:{ownerId:'owner',signs}}));
  await page.route(/\/_next\/static\/(?:immutable\/)?chunks\/.*\.js(?:\?.*)?$/,async route=>{
    const response=await route.fetch();let body=await response.text();
    if(body.includes('Камерын хэсэг нээгдсэнгүй')){
      const pattern=/(let\{FilesetResolver:\w+,HandLandmarker:\w+\}=)(await (?:Promise\.all\(\[.*?\]\)\.then\(\w+\.bind\(\w+,\d+\)\)|\w+\.A\(\d+\)))/;
      assert.match(body,pattern);body=body.replace(pattern,'$1window.__fixtureVision');
    }
    await route.fulfill({response,body});
  });
  await page.goto(url+'/conversation');await page.getByRole('button',{name:'Камер асаах',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#conversation-sentence')?.value==='Сайн уу');
  const first=await page.evaluate(()=>({index:window.__motionIndex,wallMs:performance.now()-window.__firstDetectAt}));
  assert.ok(first.index<=42,'The first word must appear during the second moving gesture.');
  await page.waitForFunction(()=>document.querySelector('#conversation-sentence')?.value==='Сайн уу Баярлалаа');
  const second=await page.evaluate(()=>({index:window.__motionIndex,wallMs:performance.now()-window.__firstDetectAt}));
  assert.ok(second.index<=78,'A completed second word must not require holding the hands still.');
  await page.waitForTimeout(1200);assert.equal(await page.locator('#conversation-sentence').inputValue(),'Сайн уу Баярлалаа');
  assert.match(await page.locator('.sign-diagnostics').textContent(),/Танилт тусдаа worker/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'/tmp/handplay-continuous-mobile.png',fullPage:true});
  await page.getByRole('button',{name:'Түр зогсоох',exact:true}).click();
  assert.ok(await page.evaluate(()=>window.__testStream.getTracks().every(t=>t.readyState==='ended')));assert.deepEqual(errors,[]);
  console.log(JSON.stringify({result:'passed',first,second,context:'One execution per word, no holds or tracking release; actual worker, synthetic camera/model, mobile layout; not physical-camera accuracy.'}));
}finally{await browser?.close();server.kill('SIGTERM');}
