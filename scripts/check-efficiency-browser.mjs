// Production browser fixture: request counts, storage, titles and share metadata.
// No real credentials, Atlas account or camera data.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {encodeSampleV2} from '../lib/signs/sample-v2.js';
import {motionFrames} from '../tests/fixtures/sign-motion.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const cwd=process.env.EFFICIENCY_FRONTEND_DIR||new URL('..',import.meta.url),url='http://127.0.0.1:18213';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','18213'],{cwd,env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null'},stdio:['ignore','pipe','pipe']});
let logs='',browser;server.stdout.on('data',s=>logs+=s);server.stderr.on('data',s=>logs+=s);
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(url+'/learn')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready,logs);
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const counts={auth:0,lessons:0,mine:0};let signedIn=true;
  const sample=encodeSampleV2(motionFrames(),{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,variation:'natural',createdAt:new Date().toISOString(),aspectRatio:4/3});
  const sign={_id:'012345678901234567890123',meaning:'Сайн уу',gloss:'Hello',samples:[sample]};
  await page.route('**/api/auth/me',r=>{counts.auth++;return r.fulfill({status:signedIn?200:401,json:{account:signedIn?{id:'fixture',name:'Tester',coins:100}:null}});});
  await page.route('**/api/leaderboard',r=>r.fulfill({json:{players:[]}}));
  await page.route('**/api/signs/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/api/signs/lessons'){counts.lessons++;return r.fulfill({json:{lessons:[sign],nextCursor:null}});}
    if(path==='/api/signs/mine'){counts.mine++;return r.fulfill({json:{signs:[sign],ownerId:'fixture',nextCursor:null}});}
    return r.fulfill({json:{pending:[]}});
  });
  await page.goto(url+'/learn');await page.waitForFunction(()=>document.querySelector('.learn-library summary span')?.textContent==='1');
  const initial={...counts,hiddenLibraryCanvases:await page.locator('.learn-library canvas').count()};
  if(process.env.EFFICIENCY_BASELINE==='1'){console.log(JSON.stringify({baseline:initial}));}
  else{
    assert.equal(initial.lessons,0,'Closed Community should issue no request.');
    assert.equal(initial.hiddenLibraryCanvases,0,'Closed library should not decode/render samples.');
    await page.locator('.learn-library summary').filter({hasText:'Saved gestures'}).click();await page.locator('.learn-library canvas').waitFor();
    await page.locator('.sign-community summary').click();await page.locator('.sign-community').getByRole('heading',{name:'Сайн уу',exact:true}).waitFor();
    assert.equal(counts.lessons,1);await page.locator('.sign-community summary').click();await page.locator('.sign-community summary').click();assert.equal(counts.lessons,1);
    assert.match(await page.title(),/Дохио заах.*Handplay/);
    assert.match(await page.locator('meta[property="og:title"]').getAttribute('content'),/Дохио заах/);
    assert.equal(new URL(await page.locator('link[rel="canonical"]').getAttribute('href')).pathname,'/learn');
    await page.locator('.learn-footer a').click();await page.getByRole('heading',{name:'Дохиогоор ярь.'}).waitFor();
    await page.getByRole('button',{name:'Камер асаах',exact:true}).waitFor();
    assert.match(await page.title(),/Дохио → текст/);
    assert.match(await page.locator('meta[property="og:title"]').getAttribute('content'),/Дохио → текст/);
    assert.equal(new URL(await page.locator('link[rel="canonical"]').getAttribute('href')).pathname,'/conversation');
    // A same-origin tab account notification must discard the loaded dictionary.
    signedIn=false;await page.evaluate(()=>dispatchEvent(new StorageEvent('storage',{key:'handplay-auth-revision',newValue:'fixture-logout'})));
    await page.getByRole('heading',{name:'Эхлээд бүртгэлдээ нэвтэрнэ үү'}).waitFor();
    await page.goto(url+'/rules');assert.match(await page.title(),/Тоглох дүрэм/);
    assert.equal(new URL(await page.locator('link[rel="canonical"]').getAttribute('href')).pathname,'/rules');
    const image=await fetch(url+'/opengraph-image');assert.equal(image.status,200);assert.match(image.headers.get('content-type'),/image\/png/);
    const bytes=Buffer.from(await image.arrayBuffer());assert.equal(bytes.readUInt32BE(16),1200);assert.equal(bytes.readUInt32BE(20),630);
    writeFileSync('/tmp/handplay-og-preview.png',bytes);
    const asset=await fetch(url+'/gestures/hand-atlas.bf82c6144702.png');assert.match(asset.headers.get('cache-control'),/31536000.*immutable/);
    await page.goto(url);await page.getByRole('heading',{name:'Хамт тоглоё.'}).waitFor();
    await page.evaluate(()=>{localStorage.setItem('hand-games-session',JSON.stringify({name:'Resume tester',code:'123456',playerKey:'fixture-key'}));});
    await page.reload();await page.getByRole('heading',{name:'Хамт тоглоё.'}).waitFor();
    await page.waitForFunction(()=>sessionStorage.getItem('hand-games-session'));
    assert.equal(await page.evaluate(()=>localStorage.getItem('hand-games-session')),null);
    assert.ok(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('hand-games-session')).expiresAt>Date.now()));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({initial,final:counts,ogImageBytes:bytes.length,ogImage:'1200x630 PNG',result:'passed; mobile layout, lazy reads, metadata, cross-tab logout and room migration'}));
  }
}finally{await browser?.close();server.kill('SIGTERM');}
