import { describe, expect, it } from 'vitest';
import { buildDynamicQris, crc16Ccitt, isValidQrisPayload, parseQrisMerchantName } from '../qris';

function makeStaticSampleQris(): string {
  const body =
    '000201' +
    '010211' +
    '52045411' +
    '5303360' +
    '5802ID' +
    '5912KASIRKU MART' +
    '6007JAKARTA' +
    '6304';
  return body + crc16Ccitt(body);
}

describe('QRIS EMVCo helpers', () => {
  it('computes standard CRC-16/CCITT-FALSE checksum', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');
  });

  it('validates authentic and rejects corrupted QRIS payloads', () => {
    const valid = makeStaticSampleQris();
    expect(isValidQrisPayload(valid)).toBe(true);
    expect(isValidQrisPayload(valid.slice(0, -1) + '0')).toBe(false);
    expect(isValidQrisPayload('hello world')).toBe(false);
  });

  it('extracts merchant name from tag 59', () => {
    expect(parseQrisMerchantName(makeStaticSampleQris())).toBe('KASIRKU MART');
    expect(parseQrisMerchantName('invalid')).toBeNull();
  });

  it('converts static QRIS into valid dynamic QRIS with injected amount', () => {
    const staticQris = makeStaticSampleQris();
    const dynamicQris = buildDynamicQris(staticQris, 60000);
    expect(dynamicQris).toContain('010212');
    expect(dynamicQris).toContain('540560000');
    expect(dynamicQris.indexOf('540560000')).toBeLessThan(dynamicQris.indexOf('5802ID'));
    expect(isValidQrisPayload(dynamicQris)).toBe(true);
    expect(parseQrisMerchantName(dynamicQris)).toBe('KASIRKU MART');
  });
});
