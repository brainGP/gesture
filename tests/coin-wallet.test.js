import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { spawn } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { io } from 'socket.io-client';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { coinDay, createCoinWallet } from '../lib/coin-wallet.js';

test('daily grant uses Ulaanbaatar midnight', () => {
  assert.equal(coinDay(Date.parse('2026-11-12T15:59:59Z')), '2026-11-12');
  assert.equal(coinDay(Date.parse('2026-11-12T16:00:00Z')), '2026-11-13');
});

test('coin wallet transactions prevent duplicate grants, overspending, and duplicate payouts', { timeout: 180000 }, async t => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(() => replica.stop());
  const connection = await mongoose.createConnection(replica.getUri()).asPromise();
  t.after(() => connection.close());
  const Account = connection.model('WalletAccount', new mongoose.Schema({ coins: { type: Number, default: 0 }, dailyGrantDay: String }));
  const CoinPot = connection.model('WalletPot', new mongoose.Schema({ _id: String, state: String, amount: Number, accounts: [mongoose.Schema.Types.ObjectId], winnerId: mongoose.Schema.Types.ObjectId, settledAt: Date }));
  await Promise.all([Account.init(), CoinPot.init()]);
  const wallet = createCoinWallet({ Account, CoinPot, connection, isConnected: () => true });
  const [a, b] = await Account.create([{}, {}]);
  const players = [{ accountId: a._id }, { accountId: b._id }];
  const balance = async id => (await Account.findById(id)).coins;
  await Promise.all(Array.from({ length: 10 }, () => wallet.grantDaily(a._id)));
  await wallet.grantDaily(b._id);
  assert.equal(await balance(a._id), 100);
  const room = { coinBet: 50 };
  await wallet.reservePot(room, players);
  assert.equal(await balance(a._id), 50);
  assert.equal(await balance(b._id), 50);
  await Promise.all([wallet.settlePot(room.potId, a._id), wallet.settlePot(room.potId, a._id)]);
  assert.equal(await balance(a._id), 150);
  assert.equal(await balance(b._id), 50);
  await assert.rejects(wallet.reservePot({ coinBet: 1000 }, players), /enough coins/);
  assert.equal(await balance(a._id), 150, 'Failed reservation rolls every debit back.');
  const rooms = [{ coinBet: 40 }, { coinBet: 40 }];
  const attempts = await Promise.allSettled(rooms.map(room => wallet.reservePot(room, players)));
  assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
  const held = rooms.find(room => room.potId);
  await wallet.settlePot(held.potId);
  await wallet.settlePot(held.potId);
  assert.equal(await balance(a._id), 150);
  assert.equal(await balance(b._id), 50, 'Draw or restart refund happens once.');
  await assert.rejects(wallet.reservePot({ coinBet: 10 }, [players[0], players[0]]), /different/);
  const offlineWallet = createCoinWallet({ Account, CoinPot, connection, isConnected: () => false });
  await assert.rejects(offlineWallet.reservePot({ coinBet: 10 }, players), /disconnected/);
  assert.equal(await balance(a._id), 150);
  await wallet.grantDaily(a._id, undefined, Date.now() + 86400000);
  await wallet.grantDaily(a._id);
  assert.equal(await balance(a._id), 250, 'A previous date cannot grant another reward.');

  // Exercise the actual HTTP/session/Socket.IO routes against the isolated database.
  const ids = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  const tokens = ['wallet-fixture-alice', 'wallet-fixture-bob'];
  await connection.collection('accounts').insertMany(ids.map((_id, i) => ({ _id, email: `fixture${i}@example.test`, displayName: `Player ${i}`, coins: 0, wins: 0, losses: 0, rating: 1000 })));
  await connection.collection('accountsessions').insertMany(ids.map((accountId, i) => ({ accountId, tokenHash: createHash('sha256').update(tokens[i]).digest('hex'), expiresAt: new Date(Date.now() + 60000) })));
  const port = randomInt(41000, 45000), origin = 'http://localhost:3000';
  const child = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DOTENV_CONFIG_PATH: '/dev/null', PORT: String(port), APP_ORIGIN: origin, MONGODB_URI: replica.getUri(), AUTH_SECRET: 'wallet-fixture-secret-with-at-least-32-characters' }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => {
    if (child.exitCode !== null) return;
    await new Promise(resolve => { const timeout = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 1500); child.once('exit', () => { clearTimeout(timeout); resolve(); }); child.kill('SIGTERM'); });
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Wallet server startup timed out.')), 30000);
    child.stdout.on('data', chunk => { if (chunk.toString().includes('coin wallet ready')) { clearTimeout(timeout); resolve(); } });
    child.once('exit', code => { clearTimeout(timeout); reject(new Error(`Wallet server exited ${code}`)); });
  });
  const url = `http://127.0.0.1:${port}`;
  const me = i => fetch(`${url}/api/auth/me`, { headers: { cookie: `hand_session=${tokens[i]}` } }).then(r => r.json());
  const initial = await Promise.all([me(0), me(0), me(1)]);
  assert.ok(initial.every(result => result.account.coins === 100));
  assert.equal((await fetch(`${url}/api/topup`, { method: 'POST', headers: { cookie: `hand_session=${tokens[0]}` } })).status, 404);
  const clients = await Promise.all(tokens.map(token => new Promise((resolve, reject) => {
    const client = io(url, { transports: ['websocket'], reconnection: false, extraHeaders: { origin, cookie: `hand_session=${token}` } });
    t.after(() => client.close()); client.once('connect', () => resolve(client)); client.once('connect_error', reject);
  })));
  const event = (client, name) => new Promise((resolve, reject) => { const timeout = setTimeout(() => reject(new Error(`Missing ${name}`)), 5000); client.once(name, data => { clearTimeout(timeout); resolve(data); }); });
  const hosted = event(clients[0], 'room:joined');
  clients[0].emit('room:create', { name: 'Alice', game: 'rps', coinBet: 25 });
  const hostedRoom = await hosted;
  const joined = event(clients[1], 'room:joined');
  clients[1].emit('room:join', { name: 'Bob', code: hostedRoom.code }); await joined;
  clients[1].emit('stake:accept', true);
  const started = event(clients[0], 'match:started');
  clients[0].emit('room:ready', true); clients[1].emit('room:ready', true); await started;
  assert.equal((await me(0)).account.coins, 75);
  assert.equal((await me(1)).account.coins, 75);
  const finished = event(clients[0], 'match:finished');
  clients[0].emit('round:move', 'rock'); clients[1].emit('round:move', 'scissors');
  const result = await finished;
  assert.equal(result.pot, 50); assert.equal(result.coinBet, 25);
  assert.equal((await me(0)).account.coins, 125);
  assert.equal((await me(1)).account.coins, 75);

});
