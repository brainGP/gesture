import { createSampleCodec } from './sample-codec.js';
export { LANDMARK_FORMAT } from './sample-codec.js';
export const SAMPLE_ENCODING = 'hand-landmarks-float32-v2';
export const SAMPLE_SCHEMA_VERSION = 2;
const codec=createSampleCodec({version:2,encoding:SAMPLE_ENCODING,maxFrames:60,maxBase64:85000});
export const encodeSampleV2=codec.encode,decodeSampleV2=codec.decode,normalizeSampleV2=codec.normalize;
