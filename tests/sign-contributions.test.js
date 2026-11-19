import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDMARK_COUNT,
  MAX_HANDS,
  MAX_SIGN_SAMPLES,
  decodeLandmarkSample,
  encodeLandmarkSample,
  normalizeSignContribution,
  reviewerEmails
} from '../lib/sign-contributions.js';

const makeFrames = (frameCount = 10, handCount = 1) => Array.from({ length: frameCount }, (_, frameIndex) => ({
  timeMs: frameIndex * 100,
  hands: Array.from({ length: handCount }, (_, handIndex) => ({
    handedness: handIndex === 0 ? 'Left' : 'Right',
    points: Array.from({ length: LANDMARK_COUNT }, (_, pointIndex) => [
      0.15 + frameIndex / 100 + pointIndex / 1000,
      0.2 + pointIndex / 200,
      -0.3 + frameIndex / 200
    ])
  }))
}));

const makeContribution = () => ({
  meaning: 'Сайн байна уу',
  gloss: 'Hello',
  source: 'https://example.org/sign-reference',
  samples: Array.from({ length: MAX_SIGN_SAMPLES }, () => encodeLandmarkSample(makeFrames()))
});

test('packs and restores timed one- and two-hand landmark sequences', () => {
  for (const handCount of [1, MAX_HANDS]) {
    const original = makeFrames(10, handCount);
    const encoded = encodeLandmarkSample(original);
    const decoded = decodeLandmarkSample(encoded);
    assert.equal(decoded.length, original.length);
    assert.deepEqual(decoded.map(frame => frame.timeMs), original.map(frame => frame.timeMs));
    assert.deepEqual(decoded[0].hands.map(hand => hand.handedness), original[0].hands.map(hand => hand.handedness));
    for (let frameIndex = 0; frameIndex < decoded.length; frameIndex++) {
      for (let handIndex = 0; handIndex < handCount; handIndex++) {
        for (let pointIndex = 0; pointIndex < LANDMARK_COUNT; pointIndex++) {
          for (let axis = 0; axis < 3; axis++) {
            assert.ok(Math.abs(decoded[frameIndex].hands[handIndex].points[pointIndex][axis] - original[frameIndex].hands[handIndex].points[pointIndex][axis]) <= 0.00025);
          }
        }
      }
    }
  }
});

test('packed sequences are substantially smaller than landmark JSON', () => {
  const frames = makeFrames(30, MAX_HANDS);
  const packed = encodeLandmarkSample(frames);
  const rawJson = JSON.stringify(frames);

  assert.ok(packed.data.length < rawJson.length / 5);
  assert.ok(Buffer.from(packed.data, 'base64').length < 7_000);
});

test('rejects malformed, truncated, oversized, and invalid-timing sequences', () => {
  assert.throws(() => encodeLandmarkSample(makeFrames(7)), /between 8 and 30/);
  assert.throws(() => encodeLandmarkSample(makeFrames(31)), /between 8 and 30/);

  const invalidCoordinates = makeFrames();
  invalidCoordinates[0].hands[0].points[0][0] = 4;
  assert.throws(() => encodeLandmarkSample(invalidCoordinates), /outside the supported range/);

  const invalidGap = makeFrames();
  for (let index = 1; index < invalidGap.length; index++) invalidGap[index].timeMs += 2100;
  assert.throws(() => encodeLandmarkSample(invalidGap), /timing is invalid/);

  const encoded = encodeLandmarkSample(makeFrames());
  assert.throws(() => decodeLandmarkSample({ ...encoded, data: encoded.data.slice(0, -4) }), /size is invalid|truncated/);
  const withTrailingByte = { ...encoded, data: Buffer.concat([Buffer.from(encoded.data, 'base64'), Buffer.from([0])]).toString('base64') };
  assert.throws(() => decodeLandmarkSample(withTrailingByte), /size is invalid|unexpected trailing data/);
  assert.throws(() => decodeLandmarkSample({ ...encoded, frameCount: 31 }), /metadata is invalid/);
});

test('normalizes contribution text and validates exactly five packed sequences', () => {
  const input = makeContribution();
  input.meaning = ' Сайн байна уу ';
  const result = normalizeSignContribution(input);

  assert.equal(result.error, undefined);
  assert.equal(result.value.meaning, 'Сайн байна уу');
  assert.equal(result.value.samples.length, MAX_SIGN_SAMPLES);
  assert.equal(result.value.samples[0].frameCount, 10);

  input.samples.pop();
  assert.match(normalizeSignContribution(input).error, /exactly 5/);
});

test('rejects empty meanings and unsafe sources; parses a normalized reviewer allowlist', () => {
  const emptyMeaning = makeContribution();
  emptyMeaning.meaning = '   ';
  assert.match(normalizeSignContribution(emptyMeaning).error, /meaning in Mongolian/);
  const unsafeSource = makeContribution();
  unsafeSource.source = 'javascript:alert(1)';
  assert.match(normalizeSignContribution(unsafeSource).error, /HTTP or HTTPS/);
  assert.deepEqual([...reviewerEmails(' REVIEWER@example.com, ,other@example.com ')], ['reviewer@example.com', 'other@example.com']);
});
