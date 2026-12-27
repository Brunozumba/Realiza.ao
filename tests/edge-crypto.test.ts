import assert from 'node:assert/strict';
import { scryptSync as nodeScryptSync, createHmac as nodeCreateHmac } from 'node:crypto';
import { test } from 'node:test';
import {
  createHmac,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from '../src/server/crypto.ts';

test('Edge scrypt implementation preserves existing Node password hashes', () => {
  const password = 'Realiza-compatibility-test-2026';
  const salt = 'existing-user-salt';
  const expected = nodeScryptSync(password, salt, 64).toString('hex');
  const actual = scryptSync(password, salt, 64).toString('hex');
  assert.equal(actual, expected);
});

test('Edge HMAC implementation matches Node SHA-256 signatures', () => {
  const key = 'test-signing-secret';
  const message = 'realiza-edge-auth';
  const expected = nodeCreateHmac('sha256', key).update(message).digest('base64url');
  const actual = createHmac('sha256', key).update(message).digest('base64url');
  assert.equal(actual, expected);
});

test('Edge randomness returns expected lengths and integer bounds', () => {
  assert.equal(randomBytes(32).length, 32);
  for (let i = 0; i < 100; i += 1) {
    const value = randomInt(10, 20);
    assert.ok(value >= 10 && value < 20);
  }
});

test('constant-time byte comparison handles equal and unequal values', () => {
  assert.equal(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2])), true);
  assert.equal(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3])), false);
  assert.equal(timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 2])), false);
});
