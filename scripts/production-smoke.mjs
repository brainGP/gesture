import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';

const port = randomInt(35000, 41000);
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: new URL('..', import.meta.url),
  env: process.env,
  stdio: ['ignore', 'pipe', 'pipe']
});
let output = '';
server.stdout.on('data', chunk => { output += chunk.toString(); });
server.stderr.on('data', chunk => { output += chunk.toString(); });

try {
  let response;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Next server exited before responding.\n${output}`);
    try { response = await fetch(origin); break; }
    catch { await new Promise(resolve => setTimeout(resolve, 100)); }
  }
  assert.ok(response, `Next server did not respond.\n${output}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=()');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const html = await response.text();
  assert.match(html, /Handplay|ГАРЫН|ДУЭЛЬ/i);
  const rules = await fetch(`${origin}/rules`);
  assert.equal(rules.status, 200);
  assert.equal(rules.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=()');
  const learning = await fetch(`${origin}/learn`);
  assert.equal(learning.status, 200);
  assert.match(await learning.text(), /MONGOLIAN SIGN LANGUAGE/i);
  assert.equal(learning.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=()');
  console.log('Production HTTP smoke check passed: home, rules, MSL learning, camera Permissions-Policy, and security headers.');
} finally {
  server.kill('SIGTERM');
}
