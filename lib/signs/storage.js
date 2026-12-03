// Server-only lossless wrapper. The client sample encoding remains unchanged.
import { deflate, inflate } from 'node:zlib';
import { promisify } from 'node:util';
const compress = promisify(deflate), decompress = promisify(inflate);
export const MAX_STORED_SAMPLE_BYTES = 192000;
export const STORAGE_ENCODING = 'zlib-deflate-v1';

function bufferData(data) {
  const value = Buffer.isBuffer(data) ? data : data?.value?.();
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value);
  if (typeof data === 'string' && data.length <= 256000 && data.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(data)) {
    const bytes = Buffer.from(data, 'base64');
    if (bytes.toString('base64') === data) return bytes;
  }
  throw new Error('Stored landmark payload is invalid.');
}

export async function storeSample(sample) {
  const raw = bufferData(sample.data);
  if (!raw.length || raw.length > MAX_STORED_SAMPLE_BYTES) throw new Error('Landmark payload exceeds storage limits.');
  const packed = await compress(raw, { level: 1 });
  const { storageEncoding, originalBytes, ...metadata } = sample;
  return packed.length < raw.length
    ? { ...metadata, storageEncoding: STORAGE_ENCODING, originalBytes: raw.length, data: packed }
    : { ...metadata, data: raw };
}

export async function readStoredSample(sample) {
  const { storageEncoding, originalBytes, ...metadata } = sample;
  let bytes = bufferData(sample.data);
  if (!bytes.length || bytes.length > MAX_STORED_SAMPLE_BYTES) throw new Error('Stored landmark payload exceeds limits.');
  if (storageEncoding != null) {
    if (storageEncoding !== STORAGE_ENCODING || !Number.isInteger(originalBytes) || originalBytes < 1 || originalBytes > MAX_STORED_SAMPLE_BYTES) throw new Error('Unsupported stored landmark compression.');
    bytes = await decompress(bytes, { maxOutputLength: originalBytes });
    if (bytes.length !== originalBytes) throw new Error('Stored landmark payload size does not match.');
  }
  return { ...metadata, data: bytes.toString('base64') };
}
