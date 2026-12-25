import type { Product, PromoRule, SaleItem } from '../types/pos';

export interface CalcLineItemParams {
  product: Product;
  qty: number;
  unitMode?: 'kecil' | 'besar';
  manualDiscPct?: number;
  manualDiscNom?: number;
  activePromos?: PromoRule[];
  isMember?: boolean;
  today?: string;
}

export interface CalcLineItemResult {
  unitPrice: number;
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
    manualDiscPct = 0,
    manualDiscNom = 0,
    activePromos = [],
    isMember = false,
    today = new Date().toISOString().slice(0, 10),
  } = params;

  const hasBigUnit = Boolean(product.satuanBesar && product.isiSatuanBesar && product.isiSatuanBesar > 1);
  const effectiveMode: 'kecil' | 'besar' = unitMode === 'besar' && hasBigUnit ? 'besar' : 'kecil';
  const unitMultiplier = effectiveMode === 'besar' && product.isiSatuanBesar ? product.isiSatuanBesar : 1;
  const unitLabel = effectiveMode === 'besar' && product.satuanBesar ? product.satuanBesar : product.satuan;
  const stockUnits = qty * unitMultiplier;

  const qualifiesWholesale = Boolean(
    product.hargaGrosir &&
      ((product.minQtyGrosir && stockUnits >= product.minQtyGrosir) || effectiveMode === 'besar')
  );

  const perSmallUnitPrice = qualifiesWholesale && product.hargaGrosir ? product.hargaGrosir : product.hargaJual;
  const unitPrice = perSmallUnitPrice * unitMultiplier;

  const grossLine = unitPrice * qty;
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
      const matchesProduct = !targetLower || product.kode.toLowerCase() === targetLower || product.id === rule.target;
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
    unitLabel,
    unitMultiplier,
    stockUnits,
    isGrosir: qualifiesWholesale,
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
