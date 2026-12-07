import { createSampleCodec } from './sample-codec.js';
export const HIGH_RATE_ENCODING='hand-landmarks-float32-v3';
export const HIGH_RATE_MAX_FRAMES=180;
const codec=createSampleCodec({version:3,encoding:HIGH_RATE_ENCODING,maxFrames:HIGH_RATE_MAX_FRAMES,maxBase64:250000,qualityProfile:{maxFrames:180,highRate:true}});
export const encodeSampleV3=codec.encode,decodeSampleV3=codec.decode,normalizeSampleV3=codec.normalize;
