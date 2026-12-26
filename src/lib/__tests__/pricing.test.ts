import { describe, expect, it } from 'vitest';
import {
  calcCartTotals,
  calcEarnedPoints,
  calcLineItem,
  findProductByCode,
  formatStockBreakdown,
  getProductUnits,
  getSaleItemNetQty,
  getSaleNetHpp,
  getSaleNetTotal,
  getSaleReturnedAmount,
  roundStock,
} from '../pricing';
import type { Product, PromoRule, Sale } from '../../types/pos';

const baseProduct: Product = {
  id: 'p1',
  kode: '8991001001',
  nama: 'INDOMIE GORENG SPESIAL 85G',
  kategori: 'MAKANAN',
  satuan: 'PCS',
  hargaBeli: 2700,
  hargaJual: 3500,
  hargaGrosir: 3100,
  minQtyGrosir: 10,
  satuanBesar: 'DUS',
  isiSatuanBesar: 40,
  stok: 200,
  stokMin: 24,
  diskonPersen: 0,
  suplier: 'Indofood',
  lokasi: 'Rak B-1',
  expired: '',
};

const today = '2026-12-25';

describe('calcLineItem', () => {
  it('calculates regular retail price', () => {
    const res = calcLineItem({ product: baseProduct, qty: 3, today });
    expect(res.unitPrice).toBe(3500);
    expect(res.unitLabel).toBe('PCS');
    expect(res.unitMultiplier).toBe(1);
    expect(res.stockUnits).toBe(3);
    expect(res.isGrosir).toBe(false);
    expect(res.total).toBe(10500);
  });

  it('automatically applies wholesale price when reaching minQtyGrosir', () => {
    const res = calcLineItem({ product: baseProduct, qty: 10, today });
    expect(res.isGrosir).toBe(true);
    expect(res.unitPrice).toBe(3100);
    expect(res.total).toBe(31000);
  });

  it('converts multi-unit DUS to PCS with wholesale unit price', () => {
    const res = calcLineItem({ product: baseProduct, qty: 2, unitMode: 'besar', today });
    expect(res.unitLabel).toBe('DUS');
    expect(res.unitMultiplier).toBe(40);
    expect(res.stockUnits).toBe(80);
    expect(res.isGrosir).toBe(true);
    expect(res.unitPrice).toBe(3100 * 40);
    expect(res.total).toBe(3100 * 40 * 2);
  });

  it('applies buy_x_get_y promo accurately', () => {
    const promos: PromoRule[] = [
      {
        id: 'pr1',
        nama: 'Beli 2 Gratis 1',
        tipe: 'buy_x_get_y',
        target: baseProduct.kode,
        minQty: 2,
        bonusQty: 1,
        mulaiTanggal: '2026-12-01',
        akhirTanggal: '2026-12-31',
        aktif: true,
      },
    ];
    const res = calcLineItem({ product: baseProduct, qty: 3, activePromos: promos, today });
    expect(res.promoLabel).toBe('Beli 2 Gratis 1');
    expect(res.promoDiscount).toBe(3500);
    expect(res.total).toBe(7000);
  });

  it('applies percent_category promo and ignores expired promos', () => {
    const promos: PromoRule[] = [
      {
        id: 'p-exp',
        nama: 'Promo Lama',
        tipe: 'percent_category',
        target: 'MAKANAN',
        diskonPersen: 50,
        mulaiTanggal: '2025-01-01',
        akhirTanggal: '2025-12-31',
        aktif: true,
      },
      {
        id: 'p-ok',
        nama: 'Makanan 10%',
        tipe: 'percent_category',
        target: 'MAKANAN',
        diskonPersen: 10,
        mulaiTanggal: '2026-12-01',
        akhirTanggal: '2026-12-31',
        aktif: true,
      },
    ];
    const res = calcLineItem({ product: baseProduct, qty: 2, activePromos: promos, today });
    expect(res.promoLabel).toBe('Makanan 10%');
    expect(res.promoDiscount).toBe(700);
    expect(res.total).toBe(6300);
  });

  it('applies member_discount only when isMember is true', () => {
    const promos: PromoRule[] = [
      {
        id: 'p-mem',
        nama: 'Member 5%',
        tipe: 'member_discount',
        diskonPersen: 5,
        mulaiTanggal: '2026-01-01',
        akhirTanggal: '2026-12-31',
        aktif: true,
      },
    ];
    const nonMem = calcLineItem({ product: baseProduct, qty: 2, activePromos: promos, isMember: false, today });
    const mem = calcLineItem({ product: baseProduct, qty: 2, activePromos: promos, isMember: true, today });
    expect(nonMem.promoDiscount).toBe(0);
    expect(mem.promoDiscount).toBe(350);
    expect(mem.total).toBe(6650);
  });
});

describe('calcCartTotals & calcEarnedPoints', () => {
  it('computes global discount, point redemption, PPN, and grand total', () => {
    const res = calcCartTotals({
      items: [{ total: 100000 }, { total: 50000 }],
      diskonPersen: 10, // 15.000
      diskonNominalInput: 5000, // total global disc = 20.000 -> after = 130.000
      poinDipakai: 100,
      nilaiTukarPoin: 100, // 10.000 -> after = 120.000
      pajakAktif: true,
      pajakPersen: 11, // 13.200
    });
    expect(res.subtotal).toBe(150000);
    expect(res.totalDiskonGlobal).toBe(20000);
    expect(res.potonganPoin).toBe(10000);
    expect(res.afterDisc).toBe(120000);
    expect(res.pajakNominal).toBe(13200);
    expect(res.grandTotal).toBe(133200);
  });

  it('caps global discount and points so total never goes negative', () => {
    const res = calcCartTotals({
      items: [{ total: 10000 }],
      diskonNominalInput: 50000,
      poinDipakai: 500,
      nilaiTukarPoin: 100,
    });
    expect(res.grandTotal).toBe(0);
  });

  it('calculates earned points only for named customers when enabled', () => {
    expect(calcEarnedPoints(55000, 10000, true, true)).toBe(5);
    expect(calcEarnedPoints(55000, 10000, true, false)).toBe(0);
    expect(calcEarnedPoints(55000, 10000, false, true)).toBe(0);
  });
});

describe('kelontong grosir multi-unit tiers', () => {
  const kelontongProduct: Product = {
    ...baseProduct,
    satuanJual: [
      { nama: 'RENCENG', isi: 10, hargaJual: 32000, barcode: '899100100110' },
      { nama: 'DUS', isi: 40, hargaJual: 120000, barcode: '899100100140' },
    ],
    stok: 95,
  };

  it('lists PCS, RENCENG, and DUS sorted by isi', () => {
    const units = getProductUnits(kelontongProduct);
    expect(units.map((u) => `${u.nama}:${u.isi}`)).toEqual([
      'PCS:1',
      'RENCENG:10',
      'DUS:40',
    ]);
  });

  it('computes exact tier price, stockUnits, and HPP unitCost for RENCENG and DUS', () => {
    const rc = calcLineItem({ product: kelontongProduct, qty: 2, selectedUnitName: 'RENCENG', today });
    expect(rc.unitLabel).toBe('RENCENG');
    expect(rc.unitMultiplier).toBe(10);
    expect(rc.stockUnits).toBe(20);
    expect(rc.unitPrice).toBe(32000);
    expect(rc.unitCost).toBe(2700 * 10);
    expect(rc.total).toBe(64000);

    const dus = calcLineItem({ product: kelontongProduct, qty: 1, selectedUnitName: 'DUS', today });
    expect(dus.unitLabel).toBe('DUS');
    expect(dus.unitMultiplier).toBe(40);
    expect(dus.stockUnits).toBe(40);
    expect(dus.unitPrice).toBe(120000);
    expect(dus.unitCost).toBe(2700 * 40);
    expect(dus.total).toBe(120000);
  });

  it('matches packaging barcodes and returns target unit name', () => {
    const foundDus = findProductByCode([kelontongProduct], '899100100140');
    expect(foundDus?.product.id).toBe(kelontongProduct.id);
    expect(foundDus?.unitName).toBe('DUS');

    const foundBase = findProductByCode([kelontongProduct], '8991001001');
    expect(foundBase?.product.id).toBe(kelontongProduct.id);
    expect(foundBase?.unitName).toBeUndefined();
  });

  it('formats stock breakdown into largest unit + remainder', () => {
    expect(formatStockBreakdown(kelontongProduct)).toBe('2 DUS + 15 PCS');
    expect(formatStockBreakdown({ ...kelontongProduct, stok: 80 })).toBe('2 DUS');
    expect(formatStockBreakdown({ ...kelontongProduct, stok: 12 })).toBeNull();
  });

  it('supports decimal quantities cleanly without float drift', () => {
    const rice: Product = { ...baseProduct, nama: 'BERAS PREMIUM', satuan: 'KG', hargaBeli: 13000, hargaJual: 15500, stok: 50 };
    const half = calcLineItem({ product: rice, qty: 0.5, today });
    expect(half.total).toBe(7750);
    expect(half.stockUnits).toBe(0.5);
    const quarter = calcLineItem({ product: rice, qty: 1.25, today });
    expect(quarter.total).toBe(19375);
    expect(roundStock(0.1 + 0.2)).toBe(0.3);
  });
});

describe('net-sale partial return accounting helpers', () => {
  const baseSale: Sale = {
    id: 's1',
    faktur: 'PJL-100',
    tanggal: '2026-12-26',
    waktu: '10:00',
    jenisBayar: 'Tunai',
    metodeBayar: 'Tunai',
    nhari: 0,
    jatuhTempo: '2026-12-26',
    pelanggan: 'Umum',
    sales: '-',
    items: [
      {
        productId: 'p1',
        kode: 'BRG1',
        nama: 'ITEM A',
        satuan: 'PCS',
        qty: 4,
        hargaBeli: 5000,
        hargaJual: 10000,
        diskonPersen: 0,
        returnedQty: 1,
        total: 40000,
      },
      {
        productId: 'p2',
        kode: 'BRG2',
        nama: 'ITEM B',
        satuan: 'PCS',
        qty: 2,
        hargaBeli: 10000,
        hargaJual: 15000,
        diskonPersen: 0,
        total: 30000,
      },
    ],
    subtotal: 70000,
    diskonPersen: 0,
    diskonNominal: 0,
    pajakNominal: 0,
    total: 70000,
    bayar: 70000,
    kembali: 0,
    terbayar: 70000,
    status: 'Retur Sebagian',
    operator: 'Master',
  };

  it('derives returnedAmount from returnedQty for legacy partial returns', () => {
    expect(getSaleItemNetQty(baseSale.items[0])).toBe(3);
    expect(getSaleReturnedAmount(baseSale)).toBe(10000);
    expect(getSaleNetTotal(baseSale)).toBe(60000);
    expect(getSaleNetHpp(baseSale)).toBe(3 * 5000 + 2 * 10000);
  });

  it('uses explicit returnedAmount when present and returns 0 on full Retur', () => {
    const withExplicit: Sale = { ...baseSale, returnedAmount: 12000 };
    expect(getSaleNetTotal(withExplicit)).toBe(58000);

    const fullRetur: Sale = { ...baseSale, status: 'Retur' };
    expect(getSaleReturnedAmount(fullRetur)).toBe(70000);
    expect(getSaleNetTotal(fullRetur)).toBe(0);
    expect(getSaleNetHpp(fullRetur)).toBe(0);
  });
});
