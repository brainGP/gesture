import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { deploymentIssues } from '../lib/deployment-env.js';
import { fetchSignPages } from '../lib/client-server.js';

test('Vercel configuration requires secrets and same-origin URLs without exposing values',()=>{
 const valid={MONGODB_URI:'mongodb://localhost/fixture',AUTH_SECRET:'synthetic-auth-secret-of-at-least-32-chars',CRON_SECRET:'synthetic-cron-secret-of-at-least-32-chars',GMAIL_USER:'test@example.test',GMAIL_APP_PASSWORD:'abcd efgh ijkl mnop'};
 assert.deepEqual(deploymentIssues(valid),[]);assert.ok(deploymentIssues({...valid,AUTH_SECRET:'short'}).includes('AUTH_SECRET'));
 assert.ok(deploymentIssues({...valid,NEXT_PUBLIC_GAME_SERVER_URL:'http://localhost:3031'}).some(s=>s.startsWith('NEXT_PUBLIC')));
 assert.ok(deploymentIssues({...valid,APP_ORIGIN:'http://example.test'}).includes('APP_ORIGIN'));
 assert.ok(deploymentIssues({...valid,APP_ORIGIN:'https://example.test/'}).includes('APP_ORIGIN'));
 assert.deepEqual(deploymentIssues({...valid,APP_ORIGIN:'https://example.test'}),[]);
});
test('importing function backend does not listen or connect to a real database',async()=>{
 const child=spawn(process.execPath,['--input-type=module','-e',"const {default:server}=await import('./server.js'); if(server.listening)process.exit(2); console.log('lazy-backend-ok');"],{cwd:new URL('..',import.meta.url),env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',MONGODB_URI:'',VERCEL:'1'},stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',chunk=>output+=chunk);
 const code=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('Backend import did not finish.'));},8000);child.once('exit',code=>{clearTimeout(timer);resolve(code);});});assert.equal(code,0);assert.match(output,/lazy-backend-ok/);
});
test('a guest account check needs no database connection',async()=>{
 const source=`import assert from 'node:assert/strict';
 const {handleApi}=await import('./server.js');
 const res={writeHead(status,headers){assert.equal(status,401);assert.equal(headers['cache-control'],'no-store');},end(body){assert.deepEqual(JSON.parse(body),{account:null});}};
 await handleApi({method:'GET',url:'/api/auth/me',headers:{}},res);`;
 const child=spawn(process.execPath,['--input-type=module','-e',source],{cwd:new URL('..',import.meta.url),env:{...process.env,DOTENV_CONFIG_PATH:'/dev/null',MONGODB_URI:'',VERCEL:'1'},stdio:['ignore','ignore','pipe']});
 let error='';child.stderr.on('data',chunk=>error+=chunk);
 const result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Guest check waited for database.'));},8000);child.once('exit',code=>{clearTimeout(timer);resolve(code);});});
 assert.equal(result,0,error);
});
test('paged sign loading follows cursors, enforces owner identity and rejects loops',async t=>{
 let count=0;
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify(count++?{ownerId:'owner',signs:[{_id:'b'}],nextCursor:null}:{ownerId:'owner',signs:[{_id:'a'}],nextCursor:'012345678901234567890123'})));
 assert.equal((await fetchSignPages('/api/signs/mine','signs',50,{ownerId:'owner'})).signs.length,2);
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({ownerId:'other',signs:[]})));
 await assert.rejects(fetchSignPages('/api/signs/mine','signs',50,{ownerId:'owner'}),/Account changed/);
 t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({signs:[{}],nextCursor:'012345678901234567890123'})));
 await assert.rejects(fetchSignPages('/api/signs/mine','signs'),/pagination/);
 await assert.rejects(fetchSignPages('/api/signs/mine','signs',50,{isCurrent:()=>false}),/cancelled/);
});
