import { describe, expect, it } from 'vitest';
import { buildEscPosReceiptBytes, formatPlainReceipt } from '../receipt';
import type { Sale, StoreSettings } from '../../types/pos';

const settings: StoreSettings = {
  namaToko: 'KasirKu Mart',
  alamat: 'Jl. Merdeka No. 1',
  telepon: '0812-3456-7890',
  footerStruk: 'Terima kasih!',
  ukuranKertas: '58mm',
  pajakAktif: false,
  pajakPersen: 11,
  printMode: 'escpos',
  autoCutPaper: true,
  autoOpenDrawer: true,
};

const sale: Sale = {
  id: 's1',
  faktur: 'PJL-001',
  tanggal: '2026-12-25',
  waktu: '14:00',
  jenisBayar: 'Tunai',
  metodeBayar: 'Tunai',
  nhari: 0,
  jatuhTempo: '2026-12-25',
  pelanggan: 'Umum',
  sales: '-',
  items: [
    {
      productId: 'p1',
      kode: 'BRG1',
      nama: 'KOPI SUSU',
      satuan: 'CUP',
      qty: 2,
      hargaBeli: 7500,
      hargaJual: 18000,
      diskonPersen: 0,
      total: 36000,
    },
  ],
  subtotal: 36000,
  diskonPersen: 0,
  diskonNominal: 0,
  pajakNominal: 0,
  total: 36000,
  bayar: 50000,
  kembali: 14000,
  terbayar: 36000,
  status: 'Lunas',
  operator: 'Master',
};

describe('receipt formatter & ESC/POS builder', () => {
  it('formats 58mm plain receipt with key fields', () => {
    const text = formatPlainReceipt(sale, settings);
    expect(text).toContain('KASIRKU MART');
    expect(text).toContain('PJL-001');
    expect(text).toContain('KOPI SUSU');
    expect(text).toContain('Rp 36.000');
    expect(text).toContain('Rp 14.000');
  });

  it('builds ESC/POS raw bytes containing init, drawer kick, and paper cut', () => {
    const bytes = buildEscPosReceiptBytes(sale, settings, { openDrawer: true, autoCut: true });
    // ESC @ init at start
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);
    // ESC p drawer kick present
    expect(bytes[2]).toBe(0x1b);
    expect(bytes[3]).toBe(0x70);
    // GS V B 0 partial cut at end
    expect(bytes[bytes.length - 4]).toBe(0x1d);
    expect(bytes[bytes.length - 3]).toBe(0x56);
    expect(bytes[bytes.length - 2]).toBe(0x42);
    expect(bytes[bytes.length - 1]).toBe(0x00);
  });
});
