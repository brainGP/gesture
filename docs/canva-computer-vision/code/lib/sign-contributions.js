import { HIGH_RATE_ENCODING, decodeSampleV3, normalizeSampleV3 } from './signs/sample-v3.js';
import { SAMPLE_ENCODING, decodeSampleV2, normalizeSampleV2 } from './signs/sample-v2.js';
export const MAX_SIGN_SAMPLES = 5;
export const MAX_SAMPLE_FRAMES = 30;
export const MIN_SAMPLE_FRAMES = 8;
export const LANDMARK_COUNT = 21;
export const MAX_HANDS = 2;
export const LANDMARK_ENCODING = 'msl-landmarks-12bit-v1';
export const MAX_SIGN_REQUEST_BYTES = 1536 * 1024;
const BYTES_PER_POINT = 5;
const BYTES_PER_HAND = 1 + LANDMARK_COUNT * BYTES_PER_POINT;
function toBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(value) {
  if (typeof value !== 'string' || value.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Landmark sequence encoding is invalid.');
  }
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  if (toBase64(bytes) !== value) throw new Error('Landmark sequence encoding is invalid.');
  return bytes;
}

function quantize(point, axis) {
  const value = point[axis];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Landmark coordinates are invalid.');
  if (axis < 2 && (value < -0.5 || value > 1.5) || axis === 2 && Math.abs(value) > 1.5) {
    throw new Error('Landmark coordinates are outside the supported range.');
  }
  const normalized = axis === 2 ? Math.max(-1, Math.min(1, value)) * 0.5 + 0.5 : (value + 0.5) * 0.5;
  return Math.round(normalized * 4095);
}

function unquantize(value, axis) {
  const normalized = value / 4095;
  return axis === 2 ? (normalized - 0.5) * 2 : normalized * 2 - 0.5;
}

function writePoint(bytes, offset, point) {
  const x = quantize(point, 0);
  const y = quantize(point, 1);
  const z = quantize(point, 2);
  bytes[offset] = x & 0xff;
  bytes[offset + 1] = (x >> 8) | ((y & 0x0f) << 4);
  bytes[offset + 2] = (y >> 4) & 0xff;
  bytes[offset + 3] = z & 0xff;
  bytes[offset + 4] = (z >> 8) & 0x0f;
}

function readPoint(bytes, offset) {
  const x = bytes[offset] | ((bytes[offset + 1] & 0x0f) << 8);
  const y = (bytes[offset + 1] >> 4) | (bytes[offset + 2] << 4);
  const z = bytes[offset + 3] | ((bytes[offset + 4] & 0x0f) << 8);
  if ((bytes[offset + 4] & 0xf0) !== 0) throw new Error('Landmark sequence contains invalid packed coordinates.');
  return [unquantize(x, 0), unquantize(y, 1), unquantize(z, 2)];
}

function handCode(handedness) {
  if (handedness === 'Left') return 0;
  if (handedness === 'Right') return 1;
  if (handedness === 'Unknown' || handedness == null) return 2;
  throw new Error('Handedness is invalid.');
}

export function encodeLandmarkSample(frames) {
  if (!Array.isArray(frames) || frames.length < MIN_SAMPLE_FRAMES || frames.length > MAX_SAMPLE_FRAMES) {
    throw new Error(`Each repetition must contain between ${MIN_SAMPLE_FRAMES} and ${MAX_SAMPLE_FRAMES} hand frames.`);
  }
  let size = 0;
  let previousTime = 0;
  for (const [index, frame] of frames.entries()) {
    if (!frame || !Number.isFinite(frame.timeMs) || frame.timeMs < previousTime || !Array.isArray(frame.hands) || frame.hands.length < 1 || frame.hands.length > MAX_HANDS) {
      throw new Error('Hand frame is invalid.');
    }
    const delta = Math.round(frame.timeMs - previousTime);
    if (delta > 2000 || frame.timeMs > 12000) throw new Error('Hand frame timing is invalid.');
    for (const hand of frame.hands) {
      if (!Array.isArray(hand.points) || hand.points.length !== LANDMARK_COUNT) throw new Error(`Each hand must contain exactly ${LANDMARK_COUNT} landmarks.`);
      handCode(hand.handedness);
      for (const point of hand.points) {
        if (!Array.isArray(point) || point.length !== 3) throw new Error('Landmark coordinates are invalid.');
        for (let axis = 0; axis < 3; axis++) quantize(point, axis);
      }
    }
    size += 3 + frame.hands.length * BYTES_PER_HAND;
    previousTime = frame.timeMs;
    if (index === 0 && frame.timeMs !== 0) throw new Error('The first hand frame must start at zero.');
  }

  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let offset = 0;
  previousTime = 0;
  for (const frame of frames) {
    const delta = Math.round(frame.timeMs - previousTime);
    view.setUint16(offset, delta, true);
    offset += 2;
    bytes[offset++] = frame.hands.length;
    for (const hand of frame.hands) {
      bytes[offset++] = handCode(hand.handedness);
      for (const point of hand.points) {
        writePoint(bytes, offset, point);
        offset += BYTES_PER_POINT;
      }
    }
    previousTime = frame.timeMs;
  }
  return { encoding: LANDMARK_ENCODING, frameCount: frames.length, data: toBase64(bytes) };
}

export function decodeLandmarkSample(sample) {
  if (sample?.encoding === HIGH_RATE_ENCODING) return decodeSampleV3(sample);
  if (sample?.encoding === SAMPLE_ENCODING) return decodeSampleV2(sample);
  if (sample?.schemaVersion != null && sample.schemaVersion !== 1) throw new Error('Unsupported sample schema version.');
  if (!sample || sample.encoding !== LANDMARK_ENCODING || !Number.isInteger(sample.frameCount) || sample.frameCount < MIN_SAMPLE_FRAMES || sample.frameCount > MAX_SAMPLE_FRAMES) {
    throw new Error('Landmark sequence metadata is invalid.');
  }
  const bytes = fromBase64(sample.data);
  const maximumSize = sample.frameCount * (3 + MAX_HANDS * BYTES_PER_HAND);
  const minimumSize = sample.frameCount * (3 + BYTES_PER_HAND);
  if (bytes.length < minimumSize || bytes.length > maximumSize) throw new Error('Landmark sequence size is invalid.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = [];
  let offset = 0;
  let timeMs = 0;
  for (let index = 0; index < sample.frameCount; index++) {
    if (offset + 3 > bytes.length) throw new Error('Landmark sequence is truncated.');
    const delta = view.getUint16(offset, true);
    if (delta > 2000 || (index === 0 && delta !== 0)) throw new Error('Hand frame timing is invalid.');
    timeMs += delta;
    if (timeMs > 12000) throw new Error('Hand frame timing is invalid.');
    offset += 2;
    const handCount = bytes[offset++];
    if (handCount < 1 || handCount > MAX_HANDS) throw new Error('Hand count is invalid.');
    const hands = [];
    for (let handIndex = 0; handIndex < handCount; handIndex++) {
      if (offset + BYTES_PER_HAND > bytes.length) throw new Error('Landmark sequence is truncated.');
      const code = bytes[offset++];
      if (code > 2) throw new Error('Handedness is invalid.');
      const points = [];
      for (let pointIndex = 0; pointIndex < LANDMARK_COUNT; pointIndex++) {
        points.push(readPoint(bytes, offset));
        offset += BYTES_PER_POINT;
      }
      hands.push({ handedness: ['Left', 'Right', 'Unknown'][code], points });
    }
    frames.push({ timeMs, hands });
  }
  if (offset !== bytes.length) throw new Error('Landmark sequence has unexpected trailing data.');
  return frames;
}

function normalizeText(value, maxLength) {
  return typeof value === 'string' ? value.trim().normalize('NFC').slice(0, maxLength) : '';
}

export function normalizeSignContribution(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Contribution data is invalid.' };
  }

  const meaning = normalizeText(input.meaning, 80);
  const gloss = normalizeText(input.gloss, 100);
  const source = normalizeText(input.source, 300);
  if (!meaning) return { error: 'Enter the sign meaning in Mongolian.' };
  if (source && !/^https?:\/\/[^\s]+$/i.test(source)) return { error: 'Reference must be an HTTP or HTTPS URL.' };
  if (!Array.isArray(input.samples) || input.samples.length !== MAX_SIGN_SAMPLES) {
    return { error: `Record exactly ${MAX_SIGN_SAMPLES} separate repetitions.` };
  }

  const samples = [];
  try {
    for (const sample of input.samples) {
      if ([SAMPLE_ENCODING,HIGH_RATE_ENCODING].includes(sample?.encoding)) {
        const validated = normalizeCaptureSample(sample);
        if (!validated.quality.accepted) throw new Error(validated.quality.reasons.join(' '));
        if (!validated.reviewed) throw new Error('Review and confirm the complete sign in every repetition.');
        samples.push(validated);
        continue;
      }
      decodeLandmarkSample(sample);
      samples.push({ encoding: sample.encoding, frameCount: sample.frameCount, data: sample.data });
    }
  } catch (error) {
    return { error: error.message };
  }
  const configurations = samples.filter(sample => [2,3].includes(sample.schemaVersion)).map(sample => JSON.stringify([sample.schemaVersion,sample.configuration]));
  if (new Set(configurations).size > 1 || (configurations.length && configurations.length !== samples.length)) return { error: 'All five repetitions must use the same sample version and hand configuration.' };
  return { value: { meaning, gloss, source, samples } };
}

export function reviewerEmails(value = '') {
  return new Set(value.split(',').map(email => email.trim().toLowerCase()).filter(Boolean));
}

export function normalizeCaptureSample(sample){return sample?.encoding===HIGH_RATE_ENCODING?normalizeSampleV3(sample):normalizeSampleV2(sample);}
