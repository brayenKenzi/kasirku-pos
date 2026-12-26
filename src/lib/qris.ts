interface TlvTag {
  tag: string;
  value: string;
}

/**
 * Standard EMVCo CRC-16/CCITT-FALSE checksum
 * Polynomial: 0x1021, Initial: 0xFFFF, Output: 4 uppercase hex chars
 */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parseTlvTags(payload: string): TlvTag[] {
  const tags: TlvTag[] = [];
  let idx = 0;
  while (idx + 4 <= payload.length) {
    const tag = payload.slice(idx, idx + 2);
    const lenStr = payload.slice(idx + 2, idx + 4);
    const len = parseInt(lenStr, 10);
    if (isNaN(len) || len < 0 || idx + 4 + len > payload.length) break;
    const value = payload.slice(idx + 4, idx + 4 + len);
    tags.push({ tag, value });
    idx += 4 + len;
  }
  return tags;
}

function serializeTlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

export function isValidQrisPayload(rawPayload: string): boolean {
  const p = rawPayload.trim();
  if (!p.startsWith('000201') || p.length < 20) return false;

  const crcIdx = p.lastIndexOf('6304');
  if (crcIdx !== -1 && crcIdx + 8 === p.length) {
    const body = p.slice(0, crcIdx + 4);
    const expected = p.slice(crcIdx + 4).toUpperCase();
    return crc16Ccitt(body) === expected;
  }
  return crcIdx === -1;
}

export function parseQrisMerchantName(rawPayload: string): string | null {
  const p = rawPayload.trim();
  if (!p.startsWith('000201')) return null;
  const tags = parseTlvTags(p);
  const merchant = tags.find((t) => t.tag === '59');
  return merchant?.value.trim() || null;
}

/**
 * Convert a static EMVCo QRIS string into a dynamic QRIS string with exact Rupiah amount.
 * - Forces tag 01 (Point of Initiation) to '12' (dynamic)
 * - Injects/replaces tag 54 (Transaction Amount) before tag 58 (Country Code)
 * - Recomputes tag 63 (CRC-16/CCITT-FALSE)
 */
export function buildDynamicQris(staticPayload: string, amount: number): string {
  const clean = staticPayload.trim();
  const crcIdx = clean.lastIndexOf('6304');
  const withoutCrc = crcIdx !== -1 && crcIdx + 8 === clean.length ? clean.slice(0, crcIdx) : clean;

  const tags = parseTlvTags(withoutCrc);
  const nextTags: TlvTag[] = [];
  const amtInt = Math.round(amount);
  let insertedAmount = false;

  for (const t of tags) {
    if (t.tag === '63' || t.tag === '54') continue;
    if (t.tag === '01') {
      nextTags.push({ tag: '01', value: amtInt > 0 ? '12' : t.value });
      continue;
    }
    if (t.tag === '58' && amtInt > 0 && !insertedAmount) {
      nextTags.push({ tag: '54', value: String(amtInt) });
      insertedAmount = true;
    }
    nextTags.push(t);
  }

  if (amtInt > 0 && !insertedAmount) {
    nextTags.push({ tag: '54', value: String(amtInt) });
  }

  const body = nextTags.map((t) => serializeTlv(t.tag, t.value)).join('') + '6304';
  return body + crc16Ccitt(body);
}
