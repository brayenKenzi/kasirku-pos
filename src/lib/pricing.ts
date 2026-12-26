import type { Product, PromoRule, Sale, SaleItem } from '../types/pos';

export function roundStock(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function getSaleItemNetQty(item: SaleItem): number {
  return roundStock(Math.max(0, item.qty - (item.returnedQty || 0)));
}

export function getSaleReturnedAmount(sale: Sale): number {
  if (sale.status === 'Retur') return sale.total;
  if (sale.returnedAmount !== undefined) {
    return Math.min(sale.total, Math.max(0, sale.returnedAmount));
  }
  // Fallback for legacy partially-returned sales saved before returnedAmount existed
  const derived = sale.items.reduce((sum, i) => {
    const ret = i.returnedQty || 0;
    if (ret <= 0 || i.qty <= 0) return sum;
    return sum + Math.round((i.total / i.qty) * ret);
  }, 0);
  return Math.min(sale.total, Math.max(0, derived));
}

export function getSaleNetTotal(sale: Sale): number {
  return Math.max(0, sale.total - getSaleReturnedAmount(sale));
}

export function getSaleNetHpp(sale: Sale): number {
  if (sale.status === 'Retur') return 0;
  return sale.items.reduce(
    (sum, i) => sum + Math.round(i.hargaBeli * getSaleItemNetQty(i)),
    0
  );
}

export interface NormalizedUnit {
  nama: string;
  isi: number;
  hargaJual: number;
  barcode?: string;
  isBase: boolean;
}

export function getProductUnits(product: Product): NormalizedUnit[] {
  const units: NormalizedUnit[] = [
    {
      nama: product.satuan || 'PCS',
      isi: 1,
      hargaJual: product.hargaJual,
      barcode: product.kode,
      isBase: true,
    },
  ];

  const seen = new Set<string>([units[0].nama.trim().toUpperCase()]);

  if (Array.isArray(product.satuanJual)) {
    for (const u of product.satuanJual) {
      const nama = (u.nama || '').trim().toUpperCase();
      if (!nama || u.isi <= 1 || seen.has(nama)) continue;
      seen.add(nama);
      units.push({
        nama,
        isi: Math.round(u.isi),
        hargaJual: Math.max(0, Math.round(u.hargaJual || 0)),
        barcode: u.barcode?.trim() || undefined,
        isBase: false,
      });
    }
  }

  // Legacy fallback: satuanBesar / isiSatuanBesar
  if (product.satuanBesar && product.isiSatuanBesar && product.isiSatuanBesar > 1) {
    const legacyName = product.satuanBesar.trim().toUpperCase();
    if (!seen.has(legacyName)) {
      const perUnit = product.hargaGrosir || product.hargaJual;
      units.push({
        nama: legacyName,
        isi: Math.round(product.isiSatuanBesar),
        hargaJual: perUnit * Math.round(product.isiSatuanBesar),
        isBase: false,
      });
    }
  }

  return units.sort((a, b) => a.isi - b.isi);
}

export function findProductByCode(
  products: Product[],
  rawCode: string
): { product: Product; unitName?: string } | null {
  const q = rawCode.trim().toLowerCase();
  if (!q) return null;

  // 1. Exact base product barcode/kode match
  const exactBase = products.find((p) => p.kode.toLowerCase() === q);
  if (exactBase) return { product: exactBase };

  // 2. Exact packaging barcode match inside satuanJual (e.g., RENCENG / DUS barcode)
  for (const p of products) {
    if (!Array.isArray(p.satuanJual)) continue;
    for (const u of p.satuanJual) {
      if (u.barcode && u.barcode.trim().toLowerCase() === q) {
        return { product: p, unitName: u.nama.trim().toUpperCase() };
      }
    }
  }

  // 3. Exact product name match
  const exactName = products.find((p) => p.nama.toLowerCase() === q);
  if (exactName) return { product: exactName };

  return null;
}

export function formatStockBreakdown(product: Product): string | null {
  if (product.stok <= 0) return null;
  const nonBase = getProductUnits(product).filter((u) => !u.isBase && u.isi > 1);
  if (nonBase.length === 0) return null;

  const largest = nonBase[nonBase.length - 1];
  const whole = Math.floor(product.stok / largest.isi);
  const rem = product.stok % largest.isi;
  if (whole <= 0) return null;
  if (rem === 0) return `${whole} ${largest.nama}`;
  return `${whole} ${largest.nama} + ${rem} ${product.satuan}`;
}

export interface CalcLineItemParams {
  product: Product;
  qty: number;
  unitMode?: 'kecil' | 'besar';
  selectedUnitName?: string;
  manualDiscPct?: number;
  manualDiscNom?: number;
  activePromos?: PromoRule[];
  isMember?: boolean;
  today?: string;
}

export interface CalcLineItemResult {
  unitPrice: number;
  unitCost: number;
  unitLabel: string;
  unitMultiplier: number;
  stockUnits: number;
  isGrosir: boolean;
  promoLabel?: string;
  promoDiscount: number;
  total: number;
}

function isPromoValidToday(rule: PromoRule, today: string): boolean {
  if (!rule.aktif) return false;
  if (rule.mulaiTanggal && today < rule.mulaiTanggal) return false;
  if (rule.akhirTanggal && today > rule.akhirTanggal) return false;
  return true;
}

export function calcLineItem(params: CalcLineItemParams): CalcLineItemResult {
  const {
    product,
    qty,
    unitMode = 'kecil',
    selectedUnitName,
    manualDiscPct = 0,
    manualDiscNom = 0,
    activePromos = [],
    isMember = false,
    today = new Date().toISOString().slice(0, 10),
  } = params;

  const units = getProductUnits(product);
  let chosenUnit = units[0];

  if (selectedUnitName) {
    const match = units.find((u) => u.nama.toUpperCase() === selectedUnitName.trim().toUpperCase());
    if (match) chosenUnit = match;
  } else if (unitMode === 'besar' && units.length > 1) {
    chosenUnit = units[units.length - 1];
  }

  const unitMultiplier = chosenUnit.isi;
  const unitLabel = chosenUnit.nama;
  const stockUnits = roundStock(qty * unitMultiplier);
  const unitCost = Math.round(product.hargaBeli * unitMultiplier);

  let unitPrice = chosenUnit.hargaJual;
  let isGrosir = !chosenUnit.isBase;

  if (chosenUnit.isBase) {
    const qualifiesWholesale = Boolean(
      product.hargaGrosir && product.minQtyGrosir && stockUnits >= product.minQtyGrosir
    );
    if (qualifiesWholesale && product.hargaGrosir) {
      unitPrice = product.hargaGrosir;
      isGrosir = true;
    }
  }

  const grossLine = Math.round(unitPrice * qty);
  const afterManualPct = Math.round(grossLine * (1 - Math.min(100, Math.max(0, manualDiscPct)) / 100));
  const afterManual = Math.max(0, afterManualPct - Math.max(0, manualDiscNom));

  let bestPromoDiscount = 0;
  let bestPromoLabel: string | undefined;

  for (const rule of activePromos) {
    if (!isPromoValidToday(rule, today)) continue;

    let discount = 0;
    const targetLower = (rule.target || '').trim().toLowerCase();

    if (rule.tipe === 'buy_x_get_y') {
      const minQty = Math.max(1, rule.minQty || 0);
      const bonusQty = Math.max(1, rule.bonusQty || 0);
      const matchesProduct =
        !targetLower || product.kode.toLowerCase() === targetLower || product.id === rule.target;
      if (matchesProduct && qty >= minQty + bonusQty) {
        const bundleCount = Math.floor(qty / (minQty + bonusQty));
        const freeQty = bundleCount * bonusQty;
        discount = Math.round(freeQty * unitPrice * (1 - Math.min(100, Math.max(0, manualDiscPct)) / 100));
      }
    } else if (rule.tipe === 'percent_product') {
      const pct = Math.min(100, Math.max(0, rule.diskonPersen || 0));
      const matchesProduct = targetLower === product.kode.toLowerCase() || rule.target === product.id;
      if (matchesProduct && pct > 0) {
        discount = Math.round((afterManual * pct) / 100);
      }
    } else if (rule.tipe === 'percent_category') {
      const pct = Math.min(100, Math.max(0, rule.diskonPersen || 0));
      if (targetLower && product.kategori.toLowerCase() === targetLower && pct > 0) {
        discount = Math.round((afterManual * pct) / 100);
      }
    } else if (rule.tipe === 'member_discount') {
      const pct = Math.min(100, Math.max(0, rule.diskonPersen || 0));
      if (isMember && pct > 0) {
        discount = Math.round((afterManual * pct) / 100);
      }
    }

    if (discount > bestPromoDiscount) {
      bestPromoDiscount = discount;
      bestPromoLabel = rule.nama;
    }
  }

  const total = Math.max(0, afterManual - bestPromoDiscount);

  return {
    unitPrice,
    unitCost,
    unitLabel,
    unitMultiplier,
    stockUnits,
    isGrosir,
    promoLabel: bestPromoLabel,
    promoDiscount: bestPromoDiscount,
    total,
  };
}

export interface CalcCartTotalsParams {
  items: Pick<SaleItem, 'total'>[];
  diskonPersen?: number;
  diskonNominalInput?: number;
  pajakAktif?: boolean;
  pajakPersen?: number;
  poinDipakai?: number;
  nilaiTukarPoin?: number;
}

export interface CalcCartTotalsResult {
  subtotal: number;
  totalDiskonGlobal: number;
  potonganPoin: number;
  afterDisc: number;
  pajakNominal: number;
  grandTotal: number;
}

export function calcCartTotals(params: CalcCartTotalsParams): CalcCartTotalsResult {
  const {
    items,
    diskonPersen = 0,
    diskonNominalInput = 0,
    pajakAktif = false,
    pajakPersen = 11,
    poinDipakai = 0,
    nilaiTukarPoin = 100,
  } = params;

  const subtotal = items.reduce((a, b) => a + b.total, 0);
  const diskonPersenNom = Math.round((subtotal * Math.min(100, Math.max(0, diskonPersen))) / 100);
  const totalDiskonGlobal = Math.min(subtotal, diskonPersenNom + Math.max(0, diskonNominalInput));
  const afterGlobalDisc = Math.max(0, subtotal - totalDiskonGlobal);
  const potonganPoin = Math.min(afterGlobalDisc, Math.max(0, poinDipakai) * Math.max(0, nilaiTukarPoin));
  const afterDisc = Math.max(0, afterGlobalDisc - potonganPoin);
  const pajakNominal = pajakAktif ? Math.round((afterDisc * Math.max(0, pajakPersen)) / 100) : 0;
  const grandTotal = afterDisc + pajakNominal;

  return {
    subtotal,
    totalDiskonGlobal,
    potonganPoin,
    afterDisc,
    pajakNominal,
    grandTotal,
  };
}

export function calcEarnedPoints(
  grandTotal: number,
  poinPerRupiah = 10000,
  poinAktif = true,
  isNamedCustomer = false
): number {
  if (!poinAktif || !isNamedCustomer || poinPerRupiah <= 0 || grandTotal <= 0) return 0;
  return Math.floor(grandTotal / poinPerRupiah);
}
