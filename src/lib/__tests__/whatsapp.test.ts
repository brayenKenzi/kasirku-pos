import { describe, expect, it } from 'vitest';
import {
  buildPiutangReminderWaText,
  buildSaleReceiptWaText,
  normalizeIndoPhone,
} from '../whatsapp';
import type { Sale, StoreSettings } from '../../types/pos';

const settings: StoreSettings = {
  namaToko: 'Toko Berkah',
  alamat: 'Kotamobagu',
  telepon: '0851-5652-5848',
  footerStruk: 'Terima kasih telah berbelanja!',
  ukuranKertas: '58mm',
  pajakAktif: false,
  pajakPersen: 11,
};

const sampleSale: Sale = {
  id: 's1',
  faktur: 'PJL-123',
  tanggal: '2026-12-26',
  waktu: '14:00',
  jenisBayar: 'Kredit',
  metodeBayar: 'Kredit',
  nhari: 14,
  jatuhTempo: '2027-01-09',
  pelanggan: 'Warung Maju',
  sales: '-',
  items: [
    {
      productId: 'p1',
      kode: 'BRG1',
      nama: 'BERAS PREMIUM',
      satuan: 'KG',
      qty: 2.5,
      hargaBeli: 13000,
      hargaJual: 15500,
      diskonPersen: 0,
      total: 38750,
    },
  ],
  subtotal: 38750,
  diskonPersen: 0,
  diskonNominal: 0,
  pajakNominal: 0,
  total: 38750,
  bayar: 0,
  kembali: 0,
  terbayar: 10000,
  status: 'Belum Lunas',
  operator: 'Master',
};

describe('whatsapp helpers', () => {
  it('normalizes Indonesian phone numbers to 62 format', () => {
    expect(normalizeIndoPhone('0851-5652-5848')).toBe('6285156525848');
    expect(normalizeIndoPhone('+62 812 3456 7890')).toBe('6281234567890');
    expect(normalizeIndoPhone('85156525848')).toBe('6285156525848');
    expect(normalizeIndoPhone('-')).toBe('');
  });

  it('builds readable WhatsApp receipt text', () => {
    const text = buildSaleReceiptWaText(sampleSale, settings);
    expect(text).toContain('*TOKO BERKAH*');
    expect(text).toContain('PJL-123');
    expect(text).toContain('2.5 KG');
    expect(text).toContain('Rp 38.750');
  });

  it('builds WhatsApp piutang reminder with remaining balance', () => {
    const text = buildPiutangReminderWaText(sampleSale, settings);
    expect(text).toContain('Warung Maju');
    expect(text).toContain('2027-01-09');
    expect(text).toContain('Rp 28.750');
  });
});
