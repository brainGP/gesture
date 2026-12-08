const fingerNames = ['Эрхий', 'Долоовор', 'Дунд', 'Ядам', 'Чигчий'];
const fingerLandmarks = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const clamp = value => Math.max(0, Math.min(1, value));
const coordinates = point => [point.x, point.y, Number.isFinite(point.z) ? point.z : 0];

function subtract(a, b) {
  return a.map((value, index) => value - b[index]);
}

function dot(a, b) {
  return a.reduce((sum, value, index) => sum + value * b[index], 0);
}

function magnitude(vector) {
  return Math.hypot(...vector);
}

function distance(a, b) {
  return magnitude(subtract(a, b));
}

function angleAt(a, joint, b) {
  const first = subtract(a, joint), second = subtract(b, joint);
  const denominator = magnitude(first) * magnitude(second);
  if (denominator < 1e-6) return 0;
  const cosine = Math.max(-1, Math.min(1, dot(first, second) / denominator));
  return Math.acos(cosine) * 180 / Math.PI;
}

function validLandmarks(landmarks) {
  return Array.isArray(landmarks) && landmarks.length >= 21 &&
    landmarks.slice(0, 21).every(point =>
      Number.isFinite(point?.x) && Number.isFinite(point?.y) &&
      (point.z === undefined || Number.isFinite(point.z))
    );
}

function fingerExtension(points, [base, joint, dip, tip], palmAxis) {
  const firstLength = distance(points[base], points[joint]);
  const chainLength = firstLength + distance(points[joint], points[dip]) + distance(points[dip], points[tip]);
  if (firstLength < 1e-5 || chainLength < 1e-5) return { extended: false, confidence: 1 };

  const jointAngle = Math.min(
    angleAt(points[base], points[joint], points[dip]),
    angleAt(points[joint], points[dip], points[tip])
  );
  const forwardReach = dot(subtract(points[tip], points[base]), palmAxis) / chainLength;
  const angleConfidence = clamp((jointAngle - 115) / 40);
  const reachConfidence = clamp((forwardReach - 0.05) / 0.3);
  const extensionConfidence = Math.min(angleConfidence, reachConfidence);
  return {
    extended: jointAngle >= 145 && forwardReach >= 0.2,
    confidence: extensionConfidence
  };
}

function thumbExtension(points, palmCenter, palmScale) {
  const jointAngle = Math.min(
    angleAt(points[1], points[2], points[3]),
    angleAt(points[2], points[3], points[4])
  );
  const thumbReach = (distance(points[4], palmCenter) - distance(points[2], palmCenter)) / palmScale;
  const angleConfidence = clamp((jointAngle - 115) / 40);
  const reachConfidence = clamp((thumbReach - 0.02) / 0.22);
  const extensionConfidence = Math.min(angleConfidence, reachConfidence);
  return {
    extended: jointAngle >= 140 && thumbReach >= 0.12,
    confidence: extensionConfidence
  };
}

export function classifyHand(landmarks, game, worldLandmarks) {
  if (!validLandmarks(landmarks)) return null;
  const source = validLandmarks(worldLandmarks) ? worldLandmarks : landmarks;
  const points = source.slice(0, 21).map(coordinates);
  const palmDirection = subtract(points[9], points[0]);
  const palmLength = magnitude(palmDirection);
  if (palmLength < 1e-5) return null;
  const palmAxis = palmDirection.map(value => value / palmLength);
  const palmCenter = [0, 5, 9, 13, 17].reduce(
    (center, index) => center.map((value, axis) => value + points[index][axis] / 5),
    [0, 0, 0]
  );
  const palmScale = distance(points[0], points[9]);
  if (palmScale < 1e-5) return null;

  const thumb = thumbExtension(points, palmCenter, palmScale);
  const fingers = fingerLandmarks.map(indices => fingerExtension(points, indices, palmAxis));
  const extended = [thumb.extended, ...fingers.map(finger => finger.extended)];
  const confidence = Math.round(Math.min(...extended.map((isExtended, index) => {
    const extensionConfidence = index === 0 ? thumb.confidence : fingers[index - 1].confidence;
    return isExtended ? extensionConfidence : 1 - extensionConfidence;
  })) * 100);

  if (game === 'rps') {
    if (extended.every(value => !value)) return { id: 'rock', label: 'Чулуу', confidence };
    // The thumb can naturally rest open or folded in paper / a V-sign. It must
    // not delay those choices; it remains significant in finger/count games.
    const fingerConfidence=Math.round(Math.min(...fingers.map((finger,index)=>extended[index+1]?finger.confidence:1-finger.confidence))*100);
    if (extended.slice(1).every(Boolean)) return { id: 'paper', label: 'Даавуу', confidence:fingerConfidence };
    if (extended[1] && extended[2] && !extended[3] && !extended[4]) return { id: 'scissors', label: 'Хайч', confidence:fingerConfidence };
    return null;
  }
  if (game === 'count' || game === 'guess') {
    const count = extended.filter(Boolean).length;
    return { id: `count-${count}`, label: `${count} хуруу`, finger: count, confidence };
  }
  if (game !== 'huruudah') return null;
  const index = extended.indexOf(true);
  if (index < 0 || extended.lastIndexOf(true) !== index) return null;
  return { id: fingerNames[index], label: fingerNames[index], finger: index, confidence };
}
