/**
 * Edge-safe subset of Node's crypto API used by Realiza.ao.
 *
 * Password hashes remain byte-for-byte compatible with Node scryptSync defaults
 * (N=16384, r=8, p=1), while HMAC/SHA-256 and randomness use portable primitives.
 */
import { Buffer } from 'node:buffer';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { scrypt } from '@noble/hashes/scrypt';

type DigestEncoding = 'hex' | 'base64url';
type Input = string | Uint8Array;

function bytes(value: Input): Uint8Array {
  return typeof value === 'string' ? new TextEncoder().encode(value) : value;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

class DigestBuilder {
  private readonly chunks: Uint8Array[] = [];

  constructor(
    private readonly algorithm: 'sha256' | 'hmac-sha256',
    private readonly key?: Uint8Array,
  ) {}

  update(value: Input): this {
    this.chunks.push(bytes(value));
    return this;
  }

  digest(): Buffer;
  digest(encoding: DigestEncoding): string;
  digest(encoding?: DigestEncoding): Buffer | string {
    const input = concat(this.chunks);
    const result = this.algorithm === 'sha256'
      ? sha256(input)
      : hmac(sha256, this.key || new Uint8Array(), input);
    const output = Buffer.from(result);
    return encoding ? output.toString(encoding) : output;
  }
}

export function randomBytes(size: number): Buffer {
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError('Invalid random byte length');
  const output = new Uint8Array(size);
  for (let offset = 0; offset < size; offset += 65_536) {
    globalThis.crypto.getRandomValues(output.subarray(offset, Math.min(offset + 65_536, size)));
  }
  return Buffer.from(output);
}

export function randomUUID(): string {
  return globalThis.crypto.randomUUID();
}

export function randomInt(min: number, max: number): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max <= min) {
    throw new RangeError('Invalid random integer range');
  }
  const range = max - min;
  if (range > 0x1_0000_0000) throw new RangeError('Random integer range is too large');
  const limit = Math.floor(0x1_0000_0000 / range) * range;
  const sample = new Uint32Array(1);
  let value: number;
  do {
    globalThis.crypto.getRandomValues(sample);
    value = sample[0];
  } while (value >= limit);
  return min + (value % range);
}

export function scryptSync(password: string, salt: string, keyLength: number): Buffer {
  return Buffer.from(scrypt(bytes(password), bytes(salt), {
    N: 16_384,
    r: 8,
    p: 1,
    dkLen: keyLength,
  }));
}

export function createHash(algorithm: string): DigestBuilder {
  if (algorithm.toLowerCase() !== 'sha256') throw new Error('Unsupported hash algorithm');
  return new DigestBuilder('sha256');
}

export function createHmac(algorithm: string, key: Input): DigestBuilder {
  if (algorithm.toLowerCase() !== 'sha256') throw new Error('Unsupported HMAC algorithm');
  return new DigestBuilder('hmac-sha256', bytes(key));
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a[index] ^ b[index];
  }
  return difference === 0;
}
