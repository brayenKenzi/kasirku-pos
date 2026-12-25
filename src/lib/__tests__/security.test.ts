import { describe, expect, it } from 'vitest';
import { hashPin, isHashedPin, sha256Hex, verifyPin } from '../security';

describe('security / PIN hashing', () => {
  it('computes standard SHA-256 hex deterministically', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('hashes PINs with sha256 prefix and is idempotent', () => {
    const hashed = hashPin('123456');
    expect(isHashedPin(hashed)).toBe(true);
    expect(hashed.startsWith('sha256:')).toBe(true);
    expect(hashPin(hashed)).toBe(hashed);
    expect(hashed).not.toContain('123456');
  });

  it('verifies both hashed and legacy plaintext PINs', () => {
    const hashed = hashPin('123456');
    expect(verifyPin('123456', hashed)).toBe(true);
    expect(verifyPin('000000', hashed)).toBe(false);
    expect(verifyPin('111111', '111111')).toBe(true);
    expect(verifyPin('222222', '111111')).toBe(false);
  });
});
