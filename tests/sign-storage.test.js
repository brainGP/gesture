import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { storeSample, readStoredSample, STORAGE_ENCODING, MAX_STORED_SAMPLE_BYTES } from '../lib/signs/storage.js';
import { encodeSampleV2, decodeSampleV2 } from '../lib/signs/sample-v2.js';
import { encodeLandmarkSample, decodeLandmarkSample } from '../lib/sign-contributions.js';
import { motionFrames } from './fixtures/sign-motion.js';

test('lossless storage restores every v2 byte and metadata, without changing the codec',async()=>{
 const sample=encodeSampleV2(motionFrames({hands:2,movement:'wave',noise:.001}),{configuration:{requiredHands:'auto',hand:'either'},durationMs:5000,completed:true,reviewed:true,variation:'natural',createdAt:new Date().toISOString(),aspectRatio:4/3});
 const saved=await storeSample(sample);
 assert.equal(saved.storageEncoding,STORAGE_ENCODING);assert.ok(saved.data.length<Buffer.from(sample.data,'base64').length);
 const restored=await readStoredSample(saved);assert.deepEqual(restored,sample);assert.deepEqual(decodeSampleV2(restored),decodeSampleV2(sample));
});
test('existing raw Buffer, BSON Binary and base64 v1/v2 remain readable without migration',async()=>{
 const old=encodeLandmarkSample(motionFrames({count:30}));
 for(const data of [old.data,Buffer.from(old.data,'base64'),{value:()=>Buffer.from(old.data,'base64')}])assert.deepEqual(await readStoredSample({...old,data}),old);
 const restored=await readStoredSample(await storeSample(old));assert.deepEqual(restored,old);assert.deepEqual(decodeLandmarkSample(restored),decodeLandmarkSample(old));
});
test('storage uses raw fallback and rejects corrupt, oversized or unknown compression',async()=>{
 const raw=randomBytes(1024),saved=await storeSample({data:raw.toString('base64')});assert.equal(saved.storageEncoding,undefined);assert.deepEqual(saved.data,raw);
 await assert.rejects(readStoredSample({data:Buffer.from('bad'),storageEncoding:STORAGE_ENCODING,originalBytes:100}));
 await assert.rejects(readStoredSample({data:deflateSync(Buffer.alloc(100000)),storageEncoding:STORAGE_ENCODING,originalBytes:50}));
 await assert.rejects(readStoredSample({data:deflateSync(Buffer.alloc(20)),storageEncoding:STORAGE_ENCODING,originalBytes:21}));
 await assert.rejects(readStoredSample({data:raw,storageEncoding:'future',originalBytes:1024}));
 await assert.rejects(storeSample({data:Buffer.alloc(MAX_STORED_SAMPLE_BYTES+1).toString('base64')}));
});
