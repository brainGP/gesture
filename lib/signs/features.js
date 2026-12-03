export const PREPROCESSING_VERSION = 'hand-shape-pose-v1';
export const validPoints = points => Array.isArray(points) && points.length === 21 && points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const length = v => Math.hypot(...v);
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = v => length(v) > 1e-6 ? v.map(x => x / length(v)) : null;

// Shape is wrist-relative; pose and image trajectories remain separate, unrotated channels.
export function handFeatures(hand, aspectRatio = 4/3) {
  if (!validPoints(hand?.points)) return null;
  const source = validPoints(hand.worldPoints) ? hand.worldPoints : hand.points.map(([x,y,z]) => [x * aspectRatio,y,z * aspectRatio]);
  const palm = sub(source[9], source[0]);
  const scale = length(palm), y = unit(palm);
  const across = sub(source[5], source[17]);
  const x = y && unit(sub(across, y.map(v => v * dot(across, y))));
  const z = x && y && unit(cross(x,y));
  if (scale < 1e-6 || !x || !z) return null;
  return {
    localShape: source.map(point => { const v = sub(point, source[0]); return [dot(v,x)/scale,dot(v,y)/scale,dot(v,z)/scale]; }),
    orientation: { x, y, normal: z },
    imageWrist: [...hand.points[0]],
    imagePalmScale: Math.hypot((hand.points[9][0]-hand.points[0][0])*aspectRatio, hand.points[9][1]-hand.points[0][1]),
    coordinateSource: source === hand.worldPoints ? 'world' : 'image-aspect-corrected'
  };
}

// Never match hands by the SDK array index; unknown or duplicate labels stay ambiguous.
export function associateHands(hands) {
  return [...hands].sort((a,b) => a.handedness.localeCompare(b.handedness));
}
