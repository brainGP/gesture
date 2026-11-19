import test from 'node:test';
import assert from 'node:assert/strict';
import { beats, cleanName, cleanStake, fingerNames, isCashStake, isValidGame, isValidMove } from '../lib/game-rules.js';

test('all supported game names are explicit', () => {
  for (const game of ['rps', 'huruudah', 'count']) assert.equal(isValidGame(game), true);
  for (const game of ['', 'unknown', null, 1]) assert.equal(isValidGame(game), false);
});

test('rock paper scissors has the complete cyclic matchup', () => {
  assert.equal(beats('rps', 'rock', 'scissors'), 1);
  assert.equal(beats('rps', 'scissors', 'paper'), 1);
  assert.equal(beats('rps', 'paper', 'rock'), 1);
  for (const [winner, loser] of [['rock', 'scissors'], ['scissors', 'paper'], ['paper', 'rock']]) {
    assert.equal(beats('rps', loser, winner), -1);
  }
  for (const move of ['rock', 'paper', 'scissors']) assert.equal(beats('rps', move, move), 0);
  assert.equal(beats('rps', 'invalid', 'rock'), 0);
});

test('finger cycle has adjacent wins, reverse losses, and skipped-finger ties', () => {
  let wins = 0, losses = 0, ties = 0;
  for (let a = 0; a < fingerNames.length; a++) for (let b = a + 1; b < fingerNames.length; b++) {
    const result = beats('huruudah', fingerNames[a], fingerNames[b]);
    const reverse = beats('huruudah', fingerNames[b], fingerNames[a]);
    assert.equal(result === 0 ? reverse === 0 : result === -reverse, true, `${fingerNames[a]} vs ${fingerNames[b]}`);
    if (result === 0) ties++;
    else if (result === 1) wins++;
    else losses++;
  }
  assert.deepEqual({ wins, losses, ties }, { wins: 4, losses: 1, ties: 5 });
  assert.equal(beats('huruudah', fingerNames[0], fingerNames[2]), 0);
  assert.equal(beats('huruudah', fingerNames[2], fingerNames[0]), 0);
  assert.equal(beats('huruudah', 'invalid', fingerNames[0]), 0);
});

test('finger wins wrap from pinky to thumb', () => {
  assert.equal(beats('huruudah', 'Чигчий', 'Эрхий'), 1);
  assert.equal(beats('huruudah', 'Эрхий', 'Чигчий'), -1);
});

test('finger count compares only valid integer gestures from zero to five', () => {
  assert.equal(beats('count', 'count-5', 'count-0'), 1);
  assert.equal(beats('count', 'count-1', 'count-4'), -1);
  assert.equal(beats('count', 'count-3', 'count-3'), 0);
  for (let n = 0; n <= 5; n++) assert.equal(isValidMove('count', `count-${n}`), true);
  for (const move of ['count-6', 'count--1', 'count-1.5', 'count-foo', 2]) assert.equal(isValidMove('count', move), false);
});

test('moves cannot cross game boundaries or inject arbitrary values', () => {
  assert.equal(isValidMove('rps', 'rock'), true);
  assert.equal(isValidMove('rps', 'Эрхий'), false);
  assert.equal(isValidMove('huruudah', 'Долоовор'), true);
  assert.equal(isValidMove('huruudah', 'rock'), false);
  assert.equal(isValidMove('unknown', 'rock'), false);
});

test('names and challenge text are bounded and strip markup/control characters', () => {
  assert.equal(cleanName('  <Admin>\u0000  '), 'Admin');
  assert.equal(cleanName('x'.repeat(40)).length, 18);
  assert.equal(cleanName(null), '');
  assert.equal(cleanStake('  <coffee>\u0001  '), 'coffee');
  assert.equal(cleanStake('x'.repeat(140)).length, 120);
  assert.equal(cleanStake(42), '');
});

test('cash and cryptocurrency are rejected while ordinary friendly dares are allowed', () => {
  for (const value of ['₮500', '$2', '5 USD', '300 MNT', '10 tugrik', 'pay cash', 'bitcoin wager', 'мөнгөөр бооцоо']) assert.equal(isCashStake(value), true, value);
  for (const value of ['', 'buy a coffee', 'do 10 pushups', 'sing a song']) assert.equal(isCashStake(value), false, value);
});

test('number guessing compares distance from a hidden 0–5 target', () => {
  assert.equal(isValidGame('guess'), true);
  assert.equal(isValidMove('guess', 'count-5'), true);
  assert.equal(isValidMove('guess', 'count-6'), false);
  for (let target = 0; target <= 5; target++) {
    assert.equal(beats('guess', `count-${target}`, `count-${(target + 1) % 6}`, target), 1);
  }
  assert.equal(beats('guess', 'count-1', 'count-3', 2), 0);
  assert.equal(beats('guess', 'count-1', 'count-3', null), 0);
});
