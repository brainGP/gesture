import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { io } from 'socket.io-client';

const origin = 'http://localhost:3000';
const port = randomInt(42000, 58000);
const url = `http://127.0.0.1:${port}`;
let serverProcess;

function waitForServer(process, readStderr) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error(`Server did not start. Output: ${output}\n${readStderr()}`)), 30_000);
    process.stdout.on('data', chunk => {
      output += chunk.toString();
      if (output.includes(`localhost:${port}`)) { clearTimeout(timer); resolve(); }
    });
    process.once('error', error => { clearTimeout(timer); reject(error); });
    process.once('exit', code => { clearTimeout(timer); reject(new Error(`Server exited (${code}). Output: ${output}\n${readStderr()}`)); });
  });
}

function connectClient() {
  const client = io(url, { transports: ['websocket'], extraHeaders: { origin }, reconnection: false, timeout: 3000 });
  const connected = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Socket connection timed out')), 4000);
    client.once('connect', () => { clearTimeout(timer); resolve(); });
    client.once('connect_error', error => { clearTimeout(timer); reject(error); });
  });
  return connected.then(() => client).catch(error => { client.close(); throw error; });
}

function event(client, name, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { client.off(name, handler); reject(new Error(`Timed out waiting for ${name}`)); }, timeout);
    const handler = data => { clearTimeout(timer); resolve(data); };
    client.once(name, handler);
  });
}

function eventWhere(client, name, predicate, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { client.off(name, handler); reject(new Error(`Timed out waiting for ${name}`)); }, timeout);
    const handler = data => {
      if (!predicate(data)) return;
      clearTimeout(timer);
      client.off(name, handler);
      resolve(data);
    };
    client.on(name, handler);
  });
}

test('real Socket.IO rooms play a best-of series and accept a bot opponent', async t => {
  serverProcess = spawn(process.execPath, ['server.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(port), APP_ORIGIN: origin, DOTENV_CONFIG_PATH: '/dev/null', MONGODB_URI: '', AUTH_SECRET: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverErrors = '';
  serverProcess.stderr.on('data', chunk => { serverErrors += chunk.toString(); });
  t.after(async () => {
    if (!serverProcess || serverProcess.exitCode !== null) return;
    await new Promise(resolve => {
      const timeout = setTimeout(() => { serverProcess.kill('SIGKILL'); resolve(); }, 1500);
      serverProcess.once('exit', () => { clearTimeout(timeout); resolve(); });
      serverProcess.kill('SIGTERM');
    });
  });
  await waitForServer(serverProcess, () => serverErrors);
  const health = await fetch(`${url}/health`).then(response => response.json());
  assert.equal(health.ok, true);
  assert.equal(health.database, 'offline');

  const [alice, bob] = await Promise.all([connectClient(), connectClient()]);
  t.after(() => { alice.close(); bob.close(); });
  const joinedAlice = event(alice, 'room:joined');
  alice.emit('room:create', { name: 'Alice', game: 'rps', bestOf: 5, bot: false, stake: '' });
  const room = await joinedAlice;
  const joinedBob = event(bob, 'room:joined');
  bob.emit('room:join', { name: 'Bob', code: room.code });
  await joinedBob;

  bob.emit('stake:accept', true);
  alice.emit('room:ready', true);
  const started = event(bob, 'match:started');
  const countdown = [];
  const recordCountdown = ({ count }) => countdown.push(count);
  bob.on('match:countdown', recordCountdown);
  bob.emit('room:ready', true);
  await started;
  bob.off('match:countdown', recordCountdown);
  assert.deepEqual(countdown, [3, 2, 1], 'The server should synchronize a three-second match countdown.');

  const playRound = async (aliceMove, bobMove, expectedAliceScore, finalRound = false) => {
    const aliceResult = event(alice, 'round:result');
    const bobResult = event(bob, 'round:result');
    const aliceRoomUpdate = eventWhere(alice, 'room:update', update => update.status === 'intermission' || (finalRound && update.status === 'settling'));
    const started = finalRound ? null : event(alice, 'match:started', 7000);
    const countdown = [];
    const recordCountdown = ({ count }) => countdown.push(count);
    if (!finalRound) alice.on('match:countdown', recordCountdown);
    alice.emit('round:move', aliceMove);
    bob.emit('round:move', bobMove);
    const [result] = await Promise.all([aliceResult, bobResult]);
    const roomUpdate = await aliceRoomUpdate;
    assert.equal(roomUpdate.status, finalRound ? 'settling' : 'intermission', 'Non-final rounds pause for readiness; a final round ends the match.');
    assert.equal(Object.values(result.scores).reduce((sum, score) => sum + score, 0), expectedAliceScore);
    if (started) await started;
    if (!finalRound) {
      alice.off('match:countdown', recordCountdown);
      assert.deepEqual(countdown, [3, 2, 1], 'The next round countdown should start automatically after its result.');
    }
    return result;
  };

  const results = [];
  results.push(await playRound('rock', 'scissors', 1));
  results.push(await playRound('rock', 'paper', 2));
  results.push(await playRound('scissors', 'paper', 3));
  results.push(await playRound('rock', 'paper', 4));
  const finished = event(alice, 'match:finished');
  results.push(await playRound('paper', 'rock', 5, true));
  assert.deepEqual(results.map(result => result.round), [1, 2, 3, 4, 5], 'Best-of-five should broadcast every round result.');
  assert.equal((await finished).winnerName, 'Alice');

  const guessCreated = event(alice, 'room:joined');
  alice.emit('room:create', { name: 'Alice', game: 'guess' });
  const guessRoom = await guessCreated;
  const guessJoined = event(bob, 'room:joined');
  bob.emit('room:join', { name: 'Bob', code: guessRoom.code }); await guessJoined;
  bob.emit('stake:accept', true);
  const guessStarted = event(alice, 'match:started');
  alice.emit('room:ready', true); bob.emit('room:ready', true); await guessStarted;
  const guessResult = event(alice, 'round:result');
  const guessFinished = event(alice, 'match:finished');
  alice.emit('round:move', 'count-0'); bob.emit('round:move', 'count-5');
  const revealed = await guessResult;
  assert.ok(Number.isInteger(revealed.target) && revealed.target >= 0 && revealed.target <= 5);
  assert.equal((await guessFinished).winnerName, revealed.target <= 2 ? 'Alice' : 'Bob');
  const deniedCoins = event(alice, 'app:error');
  alice.emit('room:create', { name: 'Alice', game: 'rps', coinBet: 10 });
  assert.match((await deniedCoins).message, /sign-in/);


  const bot = await connectClient();
  t.after(() => bot.close());
  const joinedBot = event(bot, 'room:joined');
  const botLobby = event(bot, 'room:update');
  bot.emit('room:create', { name: 'Practice', game: 'count', bestOf: 1, bot: true, stake: 'buy coffee' });
  await joinedBot;
  assert.equal((await botLobby).stake, '', 'Bot rooms must not carry a challenge, even from a modified client.');
  const botStarted = event(bot, 'match:started');
  bot.emit('room:ready', true);
  await botStarted;

  let result;
  let botFinished;
  bot.on('match:finished',value=>{botFinished=value;});
  for (let attempt = 0; attempt < 10; attempt++) {
    const round = event(bot, 'round:result');
    bot.emit('round:move', 'count-0');
    result = await round;
    if (Object.values(result.scores).some(score => score > 0)) break;
    await event(bot,'match:started',8000);
  }
  assert.ok(Object.values(result.scores).some(score => score > 0), `Bot did not produce a scored round. ${serverErrors}`);
  assert.ok((botFinished||await event(bot,'match:finished',9000)).winnerName);

  const [host, guestOne, guestTwo] = await Promise.all([connectClient(), connectClient(), connectClient()]);
  t.after(() => { host.close(); guestOne.close(); guestTwo.close(); });
  const hosted = event(host, 'room:joined');
  host.emit('room:create', { name: 'Host', game: 'huruudah', bestOf: 5, bot: false, stake: '' });
  const fingerRoom = await hosted;
  const joinedOne = event(guestOne, 'room:joined');
  guestOne.emit('room:join', { name: 'Guest One', code: fingerRoom.code });
  await joinedOne;
  const joinedTwo = event(guestTwo, 'room:joined');
  guestTwo.emit('room:join', { name: 'Guest Two', code: fingerRoom.code });
  await joinedTwo;
  guestOne.emit('stake:accept', true); guestTwo.emit('stake:accept', true);
  host.emit('room:ready', true); guestOne.emit('room:ready', true);
  const multiplayerStarted = event(host, 'match:started');
  guestTwo.emit('room:ready', true);
  await multiplayerStarted;

  const retryRound = event(host, 'round:result');
  const nextMultiplayerRoundStarted = event(host, 'match:started', 7000);
  host.emit('round:move', 'Эрхий'); guestOne.emit('round:move', 'Долоовор'); guestTwo.emit('round:move', 'Дунд');
  assert.match((await retryRound).outcome, /Гурваас олон/);
  await nextMultiplayerRoundStarted;
  const multiplayerFinished = event(host, 'match:finished');
  const finalRound = event(host, 'round:result');
  host.emit('round:move', 'Эрхий'); guestOne.emit('round:move', 'Долоовор'); guestTwo.emit('round:move', 'Долоовор');
  assert.match((await finalRound).outcome, /хасагдлаа/);
  assert.equal((await multiplayerFinished).winnerName, 'Host');

  const [roomOwner, roomGuest] = await Promise.all([connectClient(), connectClient()]);
  t.after(() => { roomOwner.close(); roomGuest.close(); });
  const firstRoomCreated = event(roomOwner, 'room:joined');
  roomOwner.emit('room:create', { name: 'Room Owner', game: 'huruudah' });
  const firstRoom = await firstRoomCreated;
  const guestJoinedFirst = event(roomGuest, 'room:joined');
  const initialOldRoom = event(roomGuest, 'room:update');
  roomGuest.emit('room:join', { name: 'Room Guest', code: firstRoom.code });
  await Promise.all([guestJoinedFirst, initialOldRoom]);

  const oldRoomUpdated = event(roomGuest, 'room:update');
  const secondRoomCreated = event(roomOwner, 'room:joined');
  const initialSecondRoom = event(roomOwner, 'room:update');
  roomOwner.emit('room:create', { name: 'Room Owner', game: 'rps' });
  const secondRoom = await secondRoomCreated;
  const [oldRoom] = await Promise.all([oldRoomUpdated, initialSecondRoom]);
  assert.deepEqual(oldRoom.players.map(player => player.name), ['Room Guest'], 'Creating another room must release the socket from its old room.');

  // A queued initial room broadcast can arrive after room:joined.
  // Wait for the actual join transition instead of asserting on a stale snapshot.
  const ownerUpdated = eventWhere(roomOwner, 'room:update', update => update.code === secondRoom.code && update.players.length === 2);
  const guestJoinedSecond = event(roomGuest, 'room:joined');
  roomGuest.emit('room:join', { name: 'Room Guest', code: secondRoom.code });
  await guestJoinedSecond;
  assert.deepEqual((await ownerUpdated).players.map(player => player.name), ['Room Owner', 'Room Guest'], 'Joining another room must move the socket instead of leaving a ghost in the old room.');
});
