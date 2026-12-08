// Synthetic camera/landmarks + real standalone Socket.IO rooms. No real Atlas,
// email or webcam accuracy claim. Captures actual round:move packets and timing.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {WebSocket} from 'ws';
import {gameHandResult} from '../tests/fixtures/game-hand.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('..',import.meta.url),cwd=process.env.GAME_CAMERA_FRONTEND_DIR||root;
const url='http://127.0.0.1:18233',backend='http://127.0.0.1:18234';
const front=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','18233'],{cwd,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null'},stdio:['ignore','pipe','pipe']});
const back=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',MONGODB_URI:'',PORT:'18234',APP_ORIGIN:url,VERCEL:'',REALTIME_MODE:''},stdio:['ignore','pipe','pipe']});
let browser,logs='',started=null,round=0;const moves=[];
for(const child of [front,back]){child.stdout.on('data',s=>logs+=s);child.stderr.on('data',s=>logs+=s);}
const packet=value=>{try{const text=String(value);return text.startsWith('42')?JSON.parse(text.slice(2)):null;}catch{return null;}};
const ready=async target=>{for(let i=0;i<120;i++){try{await fetch(target);return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error(logs);};
try{
  await Promise.all([ready(url),ready(backend)]);browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    localStorage.setItem('handplay-language','en');window.__gesture=null;window.__cameraFrame=0;window.__jitter=false;
    window.__fixtureVision={FilesetResolver:{forVisionTasks:async()=>({})},HandLandmarker:{createFromOptions:async()=>({close(){},detectForVideo(){
      window.__cameraFrame++;return window.__jitter&&window.__cameraFrame%7===3?{landmarks:[]}:window.__gesture||{landmarks:[]};
    }})}};
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const ctx=canvas.getContext('2d');
      const timer=setInterval(()=>{ctx.fillStyle='#18351d';ctx.fillRect(0,0,640,480);ctx.fillText(String(Date.now()),10,10);},33);
      const stream=canvas.captureStream(30);window.__testStream=stream;
      stream.getTracks().forEach(t=>{const stop=t.stop.bind(t);t.stop=()=>{clearInterval(timer);stop();};});return stream;
    }});
  });
  await page.route('**/api/auth/me',r=>r.fulfill({status:401,json:{account:null}}));await page.route('**/api/leaderboard',r=>r.fulfill({json:{players:[]}}));
  await page.routeWebSocket('**/socket.io**',route=>{
    const incoming=new URL(route.url()),upstream=new WebSocket(`ws://127.0.0.1:18234${incoming.pathname.replace('/api/realtime/socket.io','/socket.io')}${incoming.search}`,{headers:{origin:url}}),queue=[];
    upstream.on('error',()=>route.close());
    route.onMessage(message=>{
      const data=packet(message);if(data?.[0]==='round:move')moves.push({move:data[1],round,afterStartMs:performance.now()-started});
      if(upstream.readyState===WebSocket.OPEN)upstream.send(message);else queue.push(message);
    });
    upstream.on('open',()=>queue.splice(0).forEach(m=>upstream.send(m)));
    upstream.on('message',message=>{const data=packet(message);if(data?.[0]==='match:started'){started=performance.now();round=data[1].round;}route.send(String(message));});
    upstream.on('close',()=>route.close());route.onClose(()=>upstream.close());
  });
  await page.route(/\/_next\/static\/(?:immutable\/)?chunks\/.*\.js(?:\?.*)?$/,async route=>{
    const response=await route.fetch();let body=await response.text();
    if(body.includes('minHandDetectionConfidence')&&body.includes('Permissions-Policy header')){
      const pattern=/(let\{FilesetResolver:\w+,HandLandmarker:\w+\}=)(await (?:Promise\.all\(\[.*?\]\)\.then\(\w+\.bind\(\w+,\d+\)\)|\w+\.A\(\d+\)))/;
      assert.match(body,pattern);body=body.replace(pattern,'$1window.__fixtureVision');
    }
    await route.fulfill({response,body});
  });
  await page.goto(url);await page.getByRole('heading',{name:'Play together.'}).waitFor();
  const cases=[['Rock · Paper · Scissors',[0,1,2,3,4],'paper',true],['Rock · Paper · Scissors',[],'rock'],['Rock · Paper · Scissors',[1,2],'scissors'],['Rock · Paper · Scissors',[0,1,2],'scissors'],['Rock · Paper · Scissors',[1,2,3,4],'paper'],...['Эрхий','Долоовор','Дунд','Ядам','Чигчий'].map((id,i)=>['Finger cycle',[i],id]),['Finger count',[0,1,2],'count-3'],['Number guess',[1,2],'count-2']];
  const results=[];
  for(const [tab,raised,id,jitter=false] of cases){
    await page.getByRole('tab',{name:new RegExp(tab.replaceAll(' · ',' . '))}).click();await page.locator('#create-name').fill('Camera tester');await page.locator('.bot-choice input').check();
    await page.evaluate(({result,jitter})=>{window.__gesture=result;window.__jitter=jitter;window.__cameraFrame=0;},{result:gameHandResult(raised),jitter});
    await page.getByRole('button',{name:'CREATE ROOM',exact:true}).click();await page.getByRole('button',{name:'Start camera',exact:true}).click();await page.getByRole('button',{name:'Stop camera',exact:true}).waitFor();
    const before=moves.length;await page.waitForTimeout(420);assert.equal(moves.length,before,'Lobby preview cannot pre-arm a move.');
    await page.locator('.ready-button').click();await page.locator('.studio-countdown b').waitFor();assert.equal(moves.length,before,'Countdown cannot send a move.');
    await page.locator('.gesture-sent').waitFor();
    assert.equal(moves.length,before+1);const sent=moves.at(-1);assert.equal(sent.move,id);assert.ok(sent.afterStartMs>=250&&sent.afterStartMs<1000,JSON.stringify(sent));
    await page.waitForTimeout(80);assert.equal(moves.length,before+1,'Each round submits only once.');results.push({...sent,jitter});
    await page.getByRole('button',{name:'LEAVE',exact:true}).click();await page.getByRole('heading',{name:'Play together.'}).waitFor();
    assert.ok(await page.evaluate(()=>window.__testStream.getTracks().every(t=>t.readyState==='ended')));
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify({result:'passed',cases:results,environment:'Mobile viewport; synthetic camera/model; real Socket.IO room and outgoing packets. Not physical-device accuracy.'}));
}catch(error){console.error(logs);throw error;}finally{await browser?.close();front.kill('SIGTERM');back.kill('SIGTERM');}
