import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyHand } from '../lib/hand-recognition.js';

const point = (x, y, z = 0) => ({ x, y, z });

function hand(extended = []) {
  const points = Array.from({ length: 21 }, () => point(0, 0));
  points[0] = point(0, 0);

  if (extended.includes(0)) {
    points[1] = point(-0.18, 0.18);
    points[2] = point(-0.32, 0.22);
    points[3] = point(-0.46, 0.32);
    points[4] = point(-0.60, 0.42);
  } else {
    points[1] = point(-0.18, 0.18);
    points[2] = point(-0.22, 0.25);
    points[3] = point(-0.12, 0.32);
    points[4] = point(-0.04, 0.30);
  }

  [-0.12, -0.04, 0.04, 0.12].forEach((x, index) => {
    const [base, pip, dip, tip] = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]][index];
    points[base] = point(x, 0.38);
    if (extended.includes(index + 1)) {
      points[pip] = point(x, 0.55);
      points[dip] = point(x, 0.72);
      points[tip] = point(x, 0.89);
    } else {
      points[pip] = point(x, 0.55);
      points[dip] = point(x, 0.44);
      points[tip] = point(x, 0.37);
    }
  });
  return points;
}

function rotate(points, xAngle, yAngle, zAngle) {
  const cosX = Math.cos(xAngle), sinX = Math.sin(xAngle);
  const cosY = Math.cos(yAngle), sinY = Math.sin(yAngle);
  const cosZ = Math.cos(zAngle), sinZ = Math.sin(zAngle);
  return points.map(({ x, y, z = 0 }) => {
    const aroundX = [x, y * cosX - z * sinX, y * sinX + z * cosX];
    const aroundY = [aroundX[0] * cosY + aroundX[2] * sinY, aroundX[1], -aroundX[0] * sinY + aroundX[2] * cosY];
    return point(aroundY[0] * cosZ - aroundY[1] * sinZ, aroundY[0] * sinZ + aroundY[1] * cosZ, aroundY[2]);
  });
}

test('camera gestures map to every isolated finger', () => {
  const names = ['Эрхий', 'Долоовор', 'Дунд', 'Ядам', 'Чигчий'];
  for (let index = 0; index < names.length; index++) {
    const detected = classifyHand(hand([index]), 'huruudah');
    assert.equal(detected.id, names[index]);
    assert.ok(detected.confidence >= 50);
  }
});

test('3D world landmarks keep finger detection stable under hand rotation and camera foreshortening', () => {
  for (let finger = 0; finger < 5; finger++) {
    const worldLandmarks = rotate(hand([finger]), 1.35, -0.72, 0.91);
    const projectedLandmarks = worldLandmarks.map(({ x, y }) => point(x, y));
    assert.equal(classifyHand(projectedLandmarks, 'huruudah', worldLandmarks).id, ['Эрхий', 'Долоовор', 'Дунд', 'Ядам', 'Чигчий'][finger]);
  }

  const depthFacingHand = rotate(hand([2]), Math.PI / 2, 0, 0);
  const flatProjection = depthFacingHand.map(({ x, y }) => point(x, y));
  assert.equal(classifyHand(flatProjection, 'huruudah', depthFacingHand).id, 'Дунд');
});

test('finger classification tolerates landmark wobble but rejects flexed joints and bent fingertips', () => {
  for (const [finger, name, tip] of [[1, 'Долоовор', 8], [3, 'Ядам', 16]]) {
    const landmarks = hand([finger]);
    landmarks[tip] = point(landmarks[tip].x + 0.025, landmarks[tip].y + 0.015);
    const detected = classifyHand(landmarks, 'huruudah');
    assert.equal(detected.id, name);
    assert.ok(detected.confidence >= 50);

    landmarks[tip] = point(landmarks[tip].x, 0.58);
    assert.equal(classifyHand(landmarks, 'huruudah'), null);
  }
});

test('all 32 combinations of extended fingers produce the correct finger count', () => {
  for (let mask = 0; mask < 32; mask++) {
    const raised = Array.from({ length: 5 }, (_, finger) => finger).filter(finger => mask & (1 << finger));
    const detected = classifyHand(hand(raised), 'count');
    assert.equal(detected.id, `count-${raised.length}`, `Raised fingers: ${raised.join(',')}`);
  }
});

test('camera recognizes rock, paper, and scissors', () => {
  assert.equal(classifyHand(hand([]), 'rps').id, 'rock');
  assert.equal(classifyHand(hand([0, 1, 2, 3, 4]), 'rps').id, 'paper');
  assert.equal(classifyHand(hand([1, 2]), 'rps').id, 'scissors');
});

test('ambiguous, malformed, or unsupported hand inputs fail closed', () => {
  assert.equal(classifyHand(hand([1, 3]), 'rps'), null);
  assert.equal(classifyHand(hand([1, 3]), 'huruudah'), null);
  assert.equal(classifyHand([], 'rps'), null);
  assert.equal(classifyHand(hand().slice(0, 20), 'count'), null);
  const malformed = hand(); malformed[10] = { x: NaN, y: 0.5 };
  assert.equal(classifyHand(malformed, 'count'), null);
  assert.equal(classifyHand(hand(), 'unknown'), null);
});
