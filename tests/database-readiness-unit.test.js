import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createDatabaseReadiness} from '../lib/database-readiness.js';

function fixture() {
  const connection = new EventEmitter(), client = new EventEmitter();
  let connects = 0, pings = 0;
  connection.readyState = 0;
  connection.getClient = () => client;
  client.connect = async () => { connects++; };
  connection.db = {command: async () => { pings++; return {ok: 1}; }};
  return {connection, client, counts: () => ({connects, pings})};
}

test('healthy database takes the fast path without a probe', async () => {
  const f = fixture(); f.connection.readyState = 1;
  await createDatabaseReadiness(f.connection)();
  assert.deepEqual(f.counts(), {connects: 0, pings: 0});
});

test('stale callers share a probe and await a fresh heartbeat even after ping succeeds', async () => {
  const f = fixture(), ensure = createDatabaseReadiness(f.connection);
  const first = ensure(); assert.equal(ensure(), first);
  let settled = false; first.then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  assert.deepEqual(f.counts(), {connects: 1, pings: 1});
  f.connection.readyState = 1; f.client.emit('serverHeartbeatSucceeded');
  await first;
  assert.equal(f.client.listenerCount('serverHeartbeatSucceeded'), 0);
  assert.equal(f.connection.listenerCount('connected'), 0);
});

test('failed probe cleans up and a later request can retry', async () => {
  const f = fixture(), ensure = createDatabaseReadiness(f.connection);
  f.connection.db.command = async () => { throw new Error('database offline'); };
  await assert.rejects(ensure(), /database offline/);
  assert.equal(f.client.listenerCount('serverHeartbeatSucceeded'), 0);
  f.connection.db.command = async () => { f.connection.readyState = 1; f.connection.emit('connected'); return {ok: 1}; };
  await ensure();
  assert.equal(f.counts().connects, 2);
});

test('a successful ping alone cannot bypass readiness timeout', async () => {
  const f = fixture(), ensure = createDatabaseReadiness(f.connection, {timeoutMs: 15});
  await assert.rejects(ensure(), {code: 'DATABASE_RECOVERING'});
  assert.equal(f.connection.listenerCount('connected'), 0);
  assert.equal(f.client.listenerCount('serverHeartbeatSucceeded'), 0);
});
