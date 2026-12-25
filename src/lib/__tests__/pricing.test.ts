import { describe, expect, it } from 'vitest';
import { calcCartTotals, calcEarnedPoints, calcLineItem } from '../pricing';
import type { Product, PromoRule } from '../../types/pos';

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
