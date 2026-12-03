import { deflate, inflate, brotliCompress, brotliDecompress, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { strict as assert } from 'node:assert';
import os from 'node:os';
import { encodeSampleV2 } from '../lib/signs/sample-v2.js';
import { encodeSampleV3 } from '../lib/signs/sample-v3.js';
const highRate=process.argv.includes('--high-rate');
import { motionFrames } from '../tests/fixtures/sign-motion.js';
const configurations=[['deflate-1',promisify(deflate),{level:1},promisify(inflate)],['deflate-3',promisify(deflate),{level:3},promisify(inflate)],['deflate-6',promisify(deflate),{level:6},promisify(inflate)],['brotli-4',promisify(brotliCompress),{params:{[constants.BROTLI_PARAM_QUALITY]:4}},promisify(brotliDecompress)]];
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model,source:'synthetic fixtures; not webcam data',schemaVersion:highRate?3:2}));
for(const hands of [1,2]){
 const frames=motionFrames({hands,movement:'wave',noise:.002,...(highRate?{count:150,step:1000/30}:{})});
 const sample=(highRate?encodeSampleV3:encodeSampleV2)(frames,{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:'2026-12-03T00:00:00Z',aspectRatio:4/3});
 const bytes=Buffer.from(sample.data,'base64');
 for(const [method,pack,options,unpack] of configurations){
  const encode=[],decode=[];let packed;
  for(let i=0;i<40;i++){
   let start=performance.now();packed=await pack(bytes,options);const a=performance.now()-start;
   start=performance.now();const restored=await unpack(packed);const b=performance.now()-start;
   assert.deepEqual(restored,bytes);if(i>=10){encode.push(a);decode.push(b);}
  }
  const percentile=(a,p)=>a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
  console.log(JSON.stringify({hands,method,bytes:bytes.length,storedBytes:packed.length,savedPercent:+(100*(1-packed.length/bytes.length)).toFixed(1),encodeP50:percentile(encode,.5),encodeP95:percentile(encode,.95),decodeP50:percentile(decode,.5),decodeP95:percentile(decode,.95)}));
 }
}
