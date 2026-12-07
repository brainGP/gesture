import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'.vercel/output');
const config=JSON.parse(await readFile(resolve(dir,'config.json'),'utf8'));
for(const path of ['/api/realtime/socket.io','/api/realtime/socket.io/']){
  const routes=config.routes.filter(r=>r.src&&new RegExp(r.src).test(path));
  assert.ok(!routes.some(r=>r.status>=300&&r.status<400),`${path} must not redirect before upgrade.`);
  assert.equal(routes.find(r=>r.dest&&!r.continue)?.dest,'/api/realtime.js','Native Node must receive the upgrade before the Next API catch-all.');
}
const fn=JSON.parse(await readFile(resolve(dir,'functions/api/realtime.js.func/.vc-config.json'),'utf8'));
assert.equal(fn.runtime,'nodejs24.x');assert.equal(fn.maxDuration,300);
console.log('Vercel output passed: both socket paths avoid redirects and route to the native Node24/300s function.');
