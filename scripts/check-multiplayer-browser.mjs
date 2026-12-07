// Two independent browsers, mobile viewport and actual shared Socket.IO backend.
// Temporary Mongo replica set; mocked account reads; no physical camera or Atlas.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {MongoMemoryReplSet} from 'mongodb-memory-server';
import WebSocket from 'ws';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=new URL('..',import.meta.url),frontendDir=process.env.REALTIME_FRONTEND_DIR||root;
const url='http://127.0.0.1:18203',backend='http://127.0.0.1:18204';
const replica=await MongoMemoryReplSet.create({replSet:{count:1}});
const front=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','18203'],{cwd:frontendDir,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',MONGODB_URI:''},stdio:['ignore','pipe','pipe']});
const back=spawn(process.execPath,['--input-type=module','-e',"const {default:server}=await import('./api/realtime.js');server.listen(18204,'127.0.0.1');"],{cwd:root,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',VERCEL:'1',APP_ORIGIN:url,MONGODB_URI:replica.getUri()},stdio:['ignore','pipe','pipe']});
let logs='',browser;for(const c of [front,back]){c.stdout.on('data',x=>logs+=x);c.stderr.on('data',x=>logs+=x);}
const wait=async target=>{for(let i=0;i<150;i++){try{if((await fetch(target)).ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Startup: '+logs);};
try{
 await Promise.all([wait(url),wait(backend+'/health')]);
 browser=await chromium.launch({headless:true});
 const desktop=await browser.newContext({viewport:{width:1280,height:960}}),mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];
 const page=async(context,delay=0)=>{
  const p=await context.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>localStorage.setItem('handplay-language','en'));
  await p.route('**/api/auth/me',r=>r.fulfill({status:401,json:{account:null}}));await p.route('**/api/leaderboard',r=>r.fulfill({json:{players:[]}}));
  let first=true;
  await p.routeWebSocket('**/api/realtime/socket.io**',route=>{
   const queue=[];let ws;
   route.onMessage(m=>ws?.readyState===WebSocket.OPEN?ws.send(m):queue.push(m));route.onClose(()=>ws?.close());
   const open=()=>{
    const u=new URL(route.url());ws=new WebSocket(`ws://127.0.0.1:18204${u.pathname}${u.search}`,{headers:{origin:url}});
    ws.on('open',()=>queue.splice(0).forEach(m=>ws.send(m)));ws.on('message',(m,binary)=>route.send(binary?m:m.toString()));ws.on('close',()=>route.close());ws.on('error',()=>route.close());
   };
   if(first&&delay){first=false;setTimeout(open,delay);}else open();
  });return p;
 };
 const host=await page(desktop,2500),guest=await page(mobile);
 await host.goto(url,{waitUntil:'domcontentloaded'});await host.locator('#create-name').fill('Browser Host');
 await host.getByRole('tab',{name:/Finger count/}).click();await host.locator('.bot-choice input').check();
 await host.locator('#best-of').click();await host.getByRole('option',{name:'Three rounds · best of 3',exact:true}).click();
 await host.getByRole('button',{name:'CREATE ROOM',exact:true}).click();
 await host.locator('.room-code').waitFor();const botCode=await host.locator('.room-code').textContent();
 assert.match(botCode.replace(/\D/g,''),/^\d{6}$/);await host.getByRole('button',{name:'I AM READY',exact:true}).click();
 for(let i=0;i<12;i++){
  await host.waitForFunction(()=>document.querySelector('.postgame-card')||document.querySelector('.manual-input .move-button:not(:disabled)'));
  if(await host.locator('.postgame-card').count())break;
  await host.locator('.manual-input').evaluate(el=>el.open=true);await host.locator('.manual-input').getByRole('button',{name:/5 fingers/}).click();
  await host.waitForTimeout(900);
 }
 await host.locator('.postgame-card').waitFor();await host.getByRole('button',{name:/REMATCH · NEW ROOM/}).click();
 await host.waitForFunction(old=>document.querySelector('.room-code')?.textContent!==old,botCode);await host.getByRole('button',{name:'LEAVE',exact:true}).click();
 await host.getByRole('tab',{name:/Rock · Paper · Scissors/}).click();await host.locator('.bot-choice input').uncheck();
 await host.locator('#best-of').click();await host.getByRole('option',{name:'One round · best of 1',exact:true}).click();
 await host.getByRole('button',{name:'CREATE ROOM',exact:true}).click();await host.locator('.room-code').waitFor();const formattedCode=(await host.locator('.room-code').textContent()).trim(),code=formattedCode.replace(/\D/g,'');
 await guest.goto(url,{waitUntil:'domcontentloaded'});await guest.locator('#join-name').fill('Mobile Guest');await guest.locator('#join-code').evaluate((input,text)=>{const data=new DataTransfer();data.setData('text',text);input.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));},formattedCode);assert.equal(await guest.locator('#join-code').inputValue(),code);await guest.getByRole('button',{name:'JOIN ROOM',exact:true}).click();
 await guest.waitForFunction(()=>document.querySelectorAll('.player-card').length===2);await host.waitForFunction(()=>document.querySelectorAll('.player-card').length===2);
 assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // A phone reload must restore the saved seat instead of adding another player.
 await guest.reload({waitUntil:'domcontentloaded'});await guest.getByRole('button',{name:'I AM READY',exact:true}).waitFor();assert.equal(await guest.locator('.player-card').count(),2);
 assert.equal((await guest.locator('.room-code').textContent()).replace(/\D/g,''),code);
 await guest.screenshot({path:'/tmp/handplay-realtime-mobile-room.png',fullPage:true});
 await host.getByRole('button',{name:'I AM READY',exact:true}).click();await guest.getByRole('button',{name:'I AM READY',exact:true}).click();
 await Promise.all([host.waitForFunction(()=>document.querySelector('.manual-input .move-button:not(:disabled)')),guest.waitForFunction(()=>document.querySelector('.manual-input .move-button:not(:disabled)'))]);
 await host.locator('.manual-input').getByRole('button',{name:/Rock/}).click();await guest.locator('.manual-input').getByRole('button',{name:/Scissors/}).click();
 await Promise.all([host.locator('.postgame-card').waitFor(),guest.locator('.postgame-card').waitFor()]);
 assert.match(await guest.locator('.room-heading h1').textContent(),/Browser Host/);assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await guest.screenshot({path:'/tmp/handplay-realtime-mobile-finished.png',fullPage:true});
 await guest.getByRole('button',{name:'CHOOSE ANOTHER GAME',exact:true}).click();await guest.locator('#join-name').fill('Mobile Guest');await guest.locator('#join-code').fill('000000');await guest.getByRole('button',{name:'JOIN ROOM',exact:true}).click();
 await guest.locator('.toast.show').filter({hasText:'Өрөө олдсонгүй'}).waitFor();assert.equal(await guest.getByRole('button',{name:'JOIN ROOM',exact:true}).isEnabled(),true);
 assert.deepEqual(errors,[]);
 console.log('Browser multiplayer passed: delayed connection, bot best-of-three, rematch, independent desktop/mobile code join, phone reload/resume, real match, invalid code recovery, responsive layout. Mocked account reads; no physical-camera/Atlas/deployment proof.');
}finally{
 await browser?.close();for(const c of [front,back])c.kill('SIGTERM');await Promise.all([front,back].map(c=>c.exitCode!==null?null:new Promise(resolve=>{const timer=setTimeout(()=>{c.kill('SIGKILL');resolve();},2000);c.once('exit',()=>{clearTimeout(timer);resolve();});})));await replica.stop();
}
