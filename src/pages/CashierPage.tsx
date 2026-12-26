import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  CheckCircle2,
  CreditCard,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  SplitSquareHorizontal,
  Trash2,
  User,
  Briefcase,
  X,
  ArrowLeft,
} from 'lucide-react';
import {
  addDaysIso,
  formatRp,
  genFaktur,
  soundBeep,
  soundError,
  soundSuccess,
  todayIso,
} from '../lib/format';
import { printSaleReceipt } from '../lib/receipt';
import {
  calcCartTotals,
  calcEarnedPoints,
  calcLineItem,
  findProductByCode,
  getProductUnits,
  roundStock,
} from '../lib/pricing';
import { QrisDisplay } from '../components/QrisDisplay';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from '../components/UiFeedback';
import { MoneyInput } from '../components/MoneyInput';
import type { PaperSize, PayMethod, PayType, Product, SaleItem, SplitPaymentPart } from '../types/pos';

interface CashierPageProps {
  onExit: () => void;
}

export const CashierPage: React.FC<CashierPageProps> = ({ onExit }) => {
  const {
    settings,
    products,
    customers,
    salesPeople,
    pendingBills,
    promos,
    lastPrintedSale,
    updateSettings,
    createSale,
    savePendingBill,
    deletePendingBill,
    setLastPrintedSale,
  } = useAppStore();
  const { toast, requireSupervisorPin } = useUiStore();

  const [faktur, setFaktur] = useState(() => genFaktur('PJL'));
  const [tanggal] = useState(() => todayIso());
  const [codeInput, setCodeInput] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [items, setItems] = useState<SaleItem[]>([]);
  const [lastScannedId, setLastScannedId] = useState<string | null>(null);
  const [lastScanTs, setLastScanTs] = useState(0);

  const [pelanggan, setPelanggan] = useState('Umum');
  const [salesName, setSalesName] = useState('-');
  const [jenisBayar, setJenisBayar] = useState<PayType>('Tunai');
  const [metodeBayar, setMetodeBayar] = useState<PayMethod>('Tunai');
  const [nhari, setNhari] = useState(14);
  const [diskonPersen, setDiskonPersen] = useState(0);
  const [diskonNominalInput, setDiskonNominalInput] = useState(0);
  const [poinDipakai, setPoinDipakai] = useState(0);
  const [bayarInput, setBayarInput] = useState('');

  // Split payment state
  const [splitCash, setSplitCash] = useState('');
  const [splitMethod2, setSplitMethod2] = useState<Exclude<PayMethod, 'Split' | 'Kredit'>>('QRIS');
  const [splitAmount2, setSplitAmount2] = useState('');

  // Modals
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerCat, setPickerCat] = useState('Semua');
  const [pickerIdx, setPickerIdx] = useState(0);
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [shake, setShake] = useState(false);
  const [completedSaleFeedback, setCompletedSaleFeedback] = useState<{
    faktur: string;
    total: number;
    bayar: number;
    kembali: number;
    metodeBayar: PayMethod;
    printed: boolean;
    printStatus: 'idle' | 'printing' | 'printed' | 'error';
    printMessage?: string;
  } | null>(null);

  const closeCompletedFeedback = () => {
    setCompletedSaleFeedback(null);
    setTimeout(() => codeRef.current?.focus(), 0);
  };

  const codeRef = useRef<HTMLInputElement>(null);
  const scanBufferRef = useRef({ buf: '', lastTime: 0 });
  const pickerItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const keyboardNavigatingRef = useRef(false);

  const categories = useMemo(
    () => ['Semua', ...Array.from(new Set(products.map((p) => p.kategori)))],
    [products]
  );

  const autocompleteMatches = useMemo(() => {
    const raw = codeInput.trim();
    if (raw.length < 2 || raw.includes('*')) return [];
    const q = raw.toLowerCase();
    return products
      .filter((p) => p.nama.toLowerCase().includes(q) || p.kode.toLowerCase().includes(q))
      .slice(0, 6);
  }, [products, codeInput]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.nama === pelanggan),
    [customers, pelanggan]
  );
  const isMember = selectedCustomer?.kategori === 'Member' || selectedCustomer?.kategori === 'Reseller';
  const isNamedCustomer = Boolean(selectedCustomer && selectedCustomer.kategori !== 'Umum');
  const maxRedeemPoints = settings.poinAktif !== false && isNamedCustomer ? selectedCustomer?.poin || 0 : 0;
  const effectivePoinDipakai = Math.min(maxRedeemPoints, Math.max(0, poinDipakai));

  const totalPcs = useMemo(() => items.reduce((a, b) => a + b.qty, 0), [items]);
  const {
    subtotal,
    totalDiskonGlobal,
    potonganPoin,
    pajakNominal,
    grandTotal,
  } = useMemo(
    () =>
      calcCartTotals({
        items,
        diskonPersen,
        diskonNominalInput,
        pajakAktif: settings.pajakAktif,
        pajakPersen: settings.pajakPersen,
        poinDipakai: effectivePoinDipakai,
        nilaiTukarPoin: settings.nilaiTukarPoin ?? 100,
      }),
    [items, diskonPersen, diskonNominalInput, settings.pajakAktif, settings.pajakPersen, effectivePoinDipakai, settings.nilaiTukarPoin]
  );
  const earnedPoints = useMemo(
    () => calcEarnedPoints(grandTotal, settings.poinPerRupiah ?? 10000, settings.poinAktif !== false, isNamedCustomer),
    [grandTotal, settings.poinPerRupiah, settings.poinAktif, isNamedCustomer]
  );

  const bayarNum =
    jenisBayar === 'Kredit'
      ? 0
      : metodeBayar === 'Split'
        ? (parseInt(splitCash.replace(/\D/g, ''), 10) || 0) + (parseInt(splitAmount2.replace(/\D/g, ''), 10) || 0)
        : parseInt(bayarInput.replace(/\D/g, ''), 10) || 0;
  const kembali = jenisBayar === 'Kredit' ? 0 : Math.max(0, bayarNum - grandTotal);

  const smartCashSuggestions = useMemo(() => {
    const s = new Set<number>([grandTotal]);
    for (const step of [10000, 20000, 50000, 100000]) {
      const r = Math.ceil(grandTotal / step) * step;
      if (r > grandTotal) s.add(r);
    }
    return Array.from(s).slice(0, 4);
  }, [grandTotal]);

  const calcItemUnitAndTotal = (
    p: Product,
    qty: number,
    discPct: number,
    discNom = 0,
    selectedUnitName?: string
  ) =>
    calcLineItem({
      product: p,
      qty,
      selectedUnitName,
      manualDiscPct: discPct,
      manualDiscNom: discNom,
      activePromos: promos,
      isMember,
      today: tanggal,
    });

  // Re-price items when customer membership or promo rules change
  useEffect(() => {
    setItems((prev) => {
      if (prev.length === 0) return prev;
      return prev.map((x) => {
        const prod = products.find((p) => p.id === x.productId);
        if (!prod) return x;
        const r = calcItemUnitAndTotal(prod, x.qty, x.diskonPersen, x.diskonNominal || 0, x.satuan);
        return {
          ...x,
          satuan: r.unitLabel,
          hargaBeli: r.unitCost,
          hargaJual: r.unitPrice,
          isGrosir: r.isGrosir,
          unitMultiplier: r.unitMultiplier,
          promoLabel: r.promoLabel,
          promoDiscount: r.promoDiscount,
          total: r.total,
        };
      });
    });
    if (!isNamedCustomer) setPoinDipakai(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pelanggan, promos, isMember]);

  const changeItemUnit = (productId: string, oldSatuan: string, nextSatuan: string) => {
    if (oldSatuan === nextSatuan) return;
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const targetUnit = getProductUnits(prod).find((u) => u.nama === nextSatuan);
    if (!targetUnit) return;

    const otherUsed = items
      .filter((x) => x.productId === productId && x.satuan !== oldSatuan && x.satuan !== nextSatuan)
      .reduce((sum, x) => sum + x.qty * (x.unitMultiplier || 1), 0);
    const avail = Math.max(0, prod.stok - otherUsed);
    if (avail < targetUnit.isi) {
      soundError();
      toast(`Sisa stok (${avail} ${prod.satuan}) tidak cukup untuk 1 ${targetUnit.nama}`, 'error');
      return;
    }

    setItems((prev) => {
      const source = prev.find((x) => x.productId === productId && x.satuan === oldSatuan);
      if (!source) return prev;
      const existingTarget = prev.find((x) => x.productId === productId && x.satuan === nextSatuan);
      const maxAllowed = roundStock(Math.floor((avail / targetUnit.isi) * 1000) / 1000);
      const mergedQty = roundStock(Math.min(maxAllowed, source.qty + (existingTarget?.qty || 0)));
      const r = calcItemUnitAndTotal(prod, mergedQty, source.diskonPersen, source.diskonNominal || 0, nextSatuan);
      const updated: SaleItem = {
        ...source,
        qty: mergedQty,
        satuan: r.unitLabel,
        hargaBeli: r.unitCost,
        hargaJual: r.unitPrice,
        isGrosir: r.isGrosir,
        unitMode: targetUnit.isBase ? 'kecil' : 'besar',
        unitMultiplier: r.unitMultiplier,
        promoLabel: r.promoLabel,
        promoDiscount: r.promoDiscount,
        total: r.total,
      };
      if (existingTarget) {
        return prev
          .filter((x) => !(x.productId === productId && x.satuan === oldSatuan))
          .map((x) => (x.productId === productId && x.satuan === nextSatuan ? updated : x));
      }
      return prev.map((x) => (x.productId === productId && x.satuan === oldSatuan ? updated : x));
    });
  };

  const addProductToCart = (p: Product, qty = 1, preferredUnitName?: string) => {
    if (p.stok <= 0) {
      soundError();
      toast(`Stok ${p.nama} habis!`, 'error');
      return;
    }
    const units = getProductUnits(p);
    const chosenUnit =
      (preferredUnitName && units.find((u) => u.nama === preferredUnitName.toUpperCase())) ||
      units[0];

    const otherUsed = items
      .filter((i) => i.productId === p.id && i.satuan !== chosenUnit.nama)
      .reduce((sum, i) => sum + i.qty * (i.unitMultiplier || 1), 0);
    const availStock = Math.max(0, p.stok - otherUsed);
    if (availStock < chosenUnit.isi) {
      soundError();
      toast(`Stok tersisa (${availStock} ${p.satuan}) tidak cukup untuk 1 ${chosenUnit.nama}`, 'error');
      return;
    }

    soundBeep();
    setLastScannedId(`${p.id}-${chosenUnit.nama}`);
    setLastScanTs(Date.now());
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === p.id && i.satuan === chosenUnit.nama);
      const maxQty = roundStock(Math.floor((availStock / chosenUnit.isi) * 1000) / 1000);
      if (existing) {
        const nextQty = roundStock(Math.min(maxQty, existing.qty + qty));
        const r = calcItemUnitAndTotal(
          p,
          nextQty,
          existing.diskonPersen,
          existing.diskonNominal || 0,
          chosenUnit.nama
        );
        return prev.map((i) =>
          i.productId === p.id && i.satuan === chosenUnit.nama
            ? {
                ...i,
                qty: nextQty,
                satuan: r.unitLabel,
                hargaBeli: r.unitCost,
                hargaJual: r.unitPrice,
                isGrosir: r.isGrosir,
                unitMultiplier: r.unitMultiplier,
                promoLabel: r.promoLabel,
                promoDiscount: r.promoDiscount,
                total: r.total,
              }
            : i
        );
      }
      const nextQty = Math.min(maxQty, qty);
      const disc = p.diskonPersen || 0;
      const r = calcItemUnitAndTotal(p, nextQty, disc, 0, chosenUnit.nama);
      return [
        {
          productId: p.id,
          kode: p.kode,
          nama: p.nama,
          satuan: r.unitLabel,
          qty: nextQty,
          hargaBeli: r.unitCost,
          hargaJual: r.unitPrice,
          diskonPersen: disc,
          diskonNominal: 0,
          catatan: '',
          isGrosir: r.isGrosir,
          unitMode: chosenUnit.isBase ? 'kecil' : 'besar',
          unitMultiplier: r.unitMultiplier,
          promoLabel: r.promoLabel,
          promoDiscount: r.promoDiscount,
          total: r.total,
        },
        ...prev,
      ];
    });
  };

  const updateItemQty = (productId: string, satuan: string, nextQtyRaw: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    if (nextQtyRaw <= 0) {
      setItems((prev) => prev.filter((x) => !(x.productId === productId && x.satuan === satuan)));
      return;
    }
    setItems((prev) => {
      const otherUsed = prev
        .filter((x) => x.productId === productId && x.satuan !== satuan)
        .reduce((sum, x) => sum + x.qty * (x.unitMultiplier || 1), 0);
      const avail = Math.max(0, prod.stok - otherUsed);
      return prev.map((x) => {
        if (!(x.productId === productId && x.satuan === satuan)) return x;
        const mult = x.unitMultiplier || 1;
        const maxQty = roundStock(Math.floor((avail / mult) * 1000) / 1000);
        const nextQty = roundStock(Math.min(maxQty, nextQtyRaw));
        const r = calcItemUnitAndTotal(prod, nextQty, x.diskonPersen, x.diskonNominal || 0, x.satuan);
        return {
          ...x,
          qty: nextQty,
          satuan: r.unitLabel,
          hargaBeli: r.unitCost,
          hargaJual: r.unitPrice,
          isGrosir: r.isGrosir,
          unitMultiplier: r.unitMultiplier,
          promoLabel: r.promoLabel,
          promoDiscount: r.promoDiscount,
          total: r.total,
        };
      });
    });
  };

  const processScannedCode = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw) return false;
    let qty = 1;
    let kode = raw;
    if (raw.includes('*')) {
      const [qStr, kStr] = raw.split('*');
      const parsed = parseFloat(qStr.replace(',', '.'));
      if (!isNaN(parsed) && parsed > 0 && kStr) {
        qty = roundStock(parsed);
        kode = kStr.trim();
      }
    }
    const found = findProductByCode(products, kode);
    if (found) {
      addProductToCart(found.product, qty, found.unitName);
      return true;
    }
    return false;
  };

  const handleCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) {
      setPickerIdx(0);
      setShowProductPicker(true);
      return;
    }
    if (processScannedCode(codeInput)) {
      setCodeInput('');
      setShowSuggest(false);
    } else if (autocompleteMatches.length === 1) {
      addProductToCart(autocompleteMatches[0], 1);
      setCodeInput('');
      setShowSuggest(false);
    } else {
      soundError();
      setShake(true);
      setTimeout(() => setShake(false), 250);
      setPickerQuery(codeInput.trim());
      setShowSuggest(false);
      setPickerIdx(0);
      setShowProductPicker(true);
    }
  };

  // Global Barcode Scanner Listener
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (showPayModal || showProductPicker || showPendingModal || completedSaleFeedback) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const now = Date.now();
      if (now - scanBufferRef.current.lastTime > 80) {
        scanBufferRef.current.buf = '';
      }
      scanBufferRef.current.lastTime = now;

      if (e.key === 'Enter' && scanBufferRef.current.buf.length >= 3) {
        e.preventDefault();
        const code = scanBufferRef.current.buf;
        scanBufferRef.current.buf = '';
        if (!processScannedCode(code)) {
          soundError();
          toast(`Barcode "${code}" tidak ditemukan`, 'error');
        }
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        scanBufferRef.current.buf += e.key;
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  });

  const resetTransaction = () => {
    setFaktur(genFaktur('PJL'));
    setItems([]);
    setLastScannedId(null);
    setPelanggan('Umum');
    setSalesName('-');
    setJenisBayar('Tunai');
    setMetodeBayar('Tunai');
    setDiskonPersen(0);
    setDiskonNominalInput(0);
    setPoinDipakai(0);
    setBayarInput('');
    setSplitCash('');
    setSplitAmount2('');
    setCodeInput('');
    setShowSuggest(false);
    codeRef.current?.focus();
  };

  const handleDiscountPctChange = async (nextPct: number) => {
    const clean = Math.min(100, Math.max(0, nextPct));
    if (clean > 20) {
      const ok = await requireSupervisorPin(`Diskon global ${clean}% melebihi batas kasir (20%)`);
      if (!ok) return;
    }
    setDiskonPersen(clean);
  };

  const openCheckoutModal = () => {
    if (items.length === 0) return;
    setBayarInput(String(grandTotal));
    setSplitCash(String(Math.floor(grandTotal / 2)));
    setSplitAmount2(String(grandTotal - Math.floor(grandTotal / 2)));
    setShowPayModal(true);
  };

  const handleSaveSale = (shouldPrint = false) => {
    if (items.length === 0) {
      soundError();
      toast('Belum ada barang di keranjang!', 'error');
      return;
    }

    let splitParts: SplitPaymentPart[] | undefined;
    let paid = grandTotal;

    if (jenisBayar === 'Kredit') {
      paid = 0;
    } else if (metodeBayar === 'Split') {
      const c1 = parseInt(splitCash.replace(/\D/g, ''), 10) || 0;
      const c2 = parseInt(splitAmount2.replace(/\D/g, ''), 10) || 0;
      paid = c1 + c2;
      if (paid < grandTotal) {
        soundError();
        toast('Total Split Payment masih kurang dari Grand Total!', 'error');
        setShowPayModal(true);
        return;
      }
      splitParts = [
        ...(c1 > 0 ? [{ method: 'Tunai' as const, amount: c1 }] : []),
        ...(c2 > 0 ? [{ method: splitMethod2, amount: c2 }] : []),
      ];
    } else if (metodeBayar === 'Tunai') {
      paid = bayarNum || grandTotal;
      if (paid < grandTotal) {
        soundError();
        setShowPayModal(true);
        return;
      }
    }

    const sale = createSale({
      faktur,
      jenisBayar,
      metodeBayar: jenisBayar === 'Kredit' ? 'Kredit' : metodeBayar,
      splitPayments: splitParts,
      nhari: jenisBayar === 'Kredit' ? nhari : 0,
      jatuhTempo: jenisBayar === 'Kredit' ? addDaysIso(nhari) : tanggal,
      pelanggan,
      sales: salesName,
      items,
      subtotal,
      diskonPersen,
      diskonNominal: totalDiskonGlobal,
      pajakNominal,
      total: grandTotal,
      bayar: paid,
      kembali: Math.max(0, paid - grandTotal),
      terbayar: jenisBayar === 'Kredit' ? 0 : grandTotal,
      poinDipakai: effectivePoinDipakai > 0 ? effectivePoinDipakai : undefined,
      potonganPoin: potonganPoin > 0 ? potonganPoin : undefined,
      poinDidapat: earnedPoints > 0 ? earnedPoints : undefined,
      status: jenisBayar === 'Kredit' ? 'Belum Lunas' : 'Lunas',
    });

    soundSuccess();
    setShowPayModal(false);
    resetTransaction();
    setCompletedSaleFeedback({
      faktur: sale.faktur,
      total: sale.total,
      bayar: sale.bayar,
      kembali: sale.kembali,
      metodeBayar: sale.metodeBayar,
      printed: shouldPrint,
      printStatus: shouldPrint ? 'printing' : 'idle',
      printMessage: shouldPrint ? 'Mengirim struk ke printer...' : 'Transaksi berhasil disimpan',
    });
    if (shouldPrint) {
      setLastPrintedSale(sale);
      void printSaleReceipt(sale, settings)
        .then((res) => {
          setCompletedSaleFeedback((prev) =>
            prev && prev.faktur === sale.faktur
              ? {
                  ...prev,
                  printStatus: 'printed',
                  printMessage:
                    res.mode === 'silent'
                      ? `Struk tercetak otomatis (${res.printer || 'Default Printer'})`
                      : 'Dialog cetak struk dibuka',
                }
              : prev
          );
        })
        .catch((err) => {
          setCompletedSaleFeedback((prev) =>
            prev && prev.faktur === sale.faktur
              ? {
                  ...prev,
                  printStatus: 'error',
                  printMessage: `Gagal cetak: ${String(err)}`,
                }
              : prev
          );
          toast(`Gagal cetak otomatis: ${String(err)}`, 'error');
        });
    }
  };

  const handlePending = () => {
    if (items.length === 0) return;
    savePendingBill({
      label: `Pending ${faktur.slice(-6)}`,
      pelanggan,
      sales: salesName,
      items,
      diskonPersen,
    });
    soundSuccess();
    toast('Transaksi disimpan ke Daftar Pending (F7)', 'info');
    resetTransaction();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (completedSaleFeedback) {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault();
          if (!e.repeat) closeCompletedFeedback();
        }
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        setPickerIdx(0);
        setShowProductPicker(true);
      } else if (showProductPicker && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        if (filteredPicker.length > 0) {
          keyboardNavigatingRef.current = true;
          const dir = e.key === 'ArrowDown' ? 1 : -1;
          setPickerIdx((i) => (i + dir + filteredPicker.length) % filteredPicker.length);
        }
      } else if (showProductPicker && e.key === 'Enter' && filteredPicker.length > 0) {
        e.preventDefault();
        const chosen = filteredPicker[pickerIdx] || filteredPicker[0];
        if (chosen) {
          addProductToCart(chosen, 1);
          setShowProductPicker(false);
          setPickerQuery('');
          setPickerIdx(0);
          codeRef.current?.focus();
        }
      } else if (showPayModal && e.key === 'Enter') {
        e.preventDefault();
        handleSaveSale(true);
      } else if (e.key === 'F2') {
        e.preventDefault();
        openCheckoutModal();
      } else if (e.key === 'F3') {
        e.preventDefault();
        handleSaveSale(false);
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (items.length > 0) handleSaveSale(true);
        else if (lastPrintedSale) {
          void printSaleReceipt(lastPrintedSale, settings).catch((err) =>
            toast(`Gagal cetak otomatis: ${String(err)}`, 'error')
          );
        }
      } else if (e.key === 'F5') {
        e.preventDefault();
        resetTransaction();
      } else if (e.key === 'F6') {
        e.preventDefault();
        handlePending();
      } else if (e.key === 'F7') {
        e.preventDefault();
        setShowPendingModal(true);
      } else if (e.key === 'Escape') {
        if (showProductPicker) setShowProductPicker(false);
        else if (showPendingModal) setShowPendingModal(false);
        else if (showPayModal) setShowPayModal(false);
        else if (showSuggest) setShowSuggest(false);
        else onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const filteredPicker = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return products.filter((p) => {
      const mCat = pickerCat === 'Semua' || p.kategori === pickerCat;
      const mQ = !q || p.nama.toLowerCase().includes(q) || p.kode.toLowerCase().includes(q);
      return mCat && mQ;
    });
  }, [products, pickerQuery, pickerCat]);

  useEffect(() => {
    pickerItemRefs.current = pickerItemRefs.current.slice(0, filteredPicker.length);
    if (!showProductPicker) return;
    const el = pickerItemRefs.current[pickerIdx];
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [showProductPicker, pickerIdx, filteredPicker.length]);

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Slim Focused Top Bar */}
      <header className="flex h-[58px] shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5">
        <div className="flex items-center gap-3.5">
          <button
            onClick={onExit}
            className="ui-btn flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali</span>
            <kbd className="font-mono-tabular ml-0.5 rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px]">Esc</kbd>
          </button>
          <span className="h-5 w-px bg-[var(--border-subtle)]" />
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold tracking-tight">{settings.namaToko}</span>
            <span className="font-mono-tabular rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
              {faktur}
            </span>
            <span className="font-mono-tabular hidden text-xs text-[var(--text-secondary)] md:inline">{tanggal}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-500 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Scanner Siap
          </span>
          <button
            onClick={resetTransaction}
            className="ui-btn flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-semibold hover:border-[var(--accent-border)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Baru</span>
            <kbd className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">F5</kbd>
          </button>
          <button
            onClick={handlePending}
            disabled={items.length === 0}
            className="ui-btn flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-semibold text-amber-500 hover:border-amber-500/40 disabled:opacity-40"
          >
            <PauseCircle className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Pending</span>
            <kbd className="font-mono-tabular text-[10px] opacity-80">F6</kbd>
          </button>
          <button
            onClick={() => setShowPendingModal(true)}
            className="ui-btn flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 font-semibold hover:border-[var(--accent-border)]"
          >
            <span>Daftar</span>
            {pendingBills.length > 0 && (
              <span className="font-mono-tabular rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                {pendingBills.length}
              </span>
            )}
            <kbd className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">F7</kbd>
          </button>
        </div>
      </header>

      {/* Main Content: Full Scanned-Items Table + Right Checkout Dock */}
      <div className="flex flex-1 gap-5 overflow-hidden p-5">
        {/* LEFT (Fluid ~70%): Scan Bar + Full Scanned Item Table */}
        <section className="flex min-w-0 flex-1 flex-col gap-4">
          {/* Hero Scan / Input Bar with Instant Autocomplete */}
          <div className="relative">
            <form onSubmit={handleCodeSubmit} className="flex items-center gap-2.5">
              <div
                className={`surface-card flex h-[54px] flex-1 items-center gap-3 rounded-2xl px-4 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-teal-500/20 ${
                  shake ? 'animate-shake border-rose-500' : ''
                }`}
              >
                <Barcode className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
                <input
                  ref={codeRef}
                  type="text"
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    setShowSuggest(true);
                  }}
                  onFocus={() => setShowSuggest(true)}
                  onBlur={() => setTimeout(() => setShowSuggest(false), 180)}
                  placeholder="Scan barcode atau ketik Qty*Kode / nama barang (contoh: 3*BRG0002)..."
                  className="font-mono-tabular w-full bg-transparent text-[15px] font-medium outline-none placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[var(--text-secondary)]"
                  autoFocus
                />
                {codeInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setCodeInput('');
                      setShowSuggest(false);
                      codeRef.current?.focus();
                    }}
                    className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setPickerIdx(0);
                  setShowProductPicker(true);
                }}
                className="ui-btn surface-card flex h-[54px] shrink-0 items-center gap-2 rounded-2xl px-4 text-sm font-semibold hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
              >
                <Search className="h-4 w-4" />
                <span>Cari Barang</span>
                <kbd className="font-mono-tabular rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  F1
                </kbd>
              </button>
            </form>

            {/* Instant Autocomplete Dropdown */}
            {showSuggest && autocompleteMatches.length > 0 && (
              <div className="surface-card animate-modal-enter absolute left-0 right-[148px] top-[62px] z-30 overflow-hidden rounded-2xl p-1.5">
                {autocompleteMatches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      addProductToCart(p, 1);
                      setCodeInput('');
                      setShowSuggest(false);
                      codeRef.current?.focus();
                    }}
                    className="ui-btn flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left hover:bg-[var(--accent-soft)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{p.nama}</div>
                      <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {p.kode} · Stok: {p.stok} {p.satuan} · {p.kategori}
                      </div>
                    </div>
                    <div className="font-mono-tabular ml-4 text-sm font-bold text-[var(--accent-primary)]">
                      {formatRp(p.hargaJual)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Full Scanned Items Table */}
          <div className="surface-card flex flex-1 flex-col overflow-hidden rounded-[20px]">
            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                  <Barcode className="h-8 w-8" />
                </div>
                <h2 className="text-xl font-bold">Siap Memindai Barang</h2>
                <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
                  Arahkan scanner barcode ke barang — item otomatis masuk ke daftar transaksi meskipun kursor tidak berada di kolom input.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5">
                    Ketik <strong className="font-mono-tabular text-[var(--text-primary)]">3*BRG0002</strong> untuk qty cepat
                  </span>
                  <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5">
                    Tekan <kbd className="font-mono-tabular rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-primary)]">F1</kbd> cari barang manual
                  </span>
                  <span className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5">
                    Tekan <kbd className="font-mono-tabular rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-primary)]">F2</kbd> lanjut pembayaran
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <tr>
                      <th className="w-12 px-4 py-3 text-center">No</th>
                      <th className="px-4 py-3">Barang</th>
                      <th className="w-40 px-4 py-3 text-center">Jumlah</th>
                      <th className="w-32 px-4 py-3 text-right">Harga</th>
                      <th className="w-24 px-4 py-3 text-center">Disc %</th>
                      <th className="w-36 px-4 py-3 text-right">Subtotal</th>
                      <th className="w-14 px-3 py-3 text-center" aria-label="Hapus" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                    {items.map((item, idx) => {
                      const prod = products.find((p) => p.id === item.productId);
                      const unitOptions = prod ? getProductUnits(prod) : [];
                      const isLatest = `${item.productId}-${item.satuan}` === lastScannedId;
                      return (
                        <tr
                          key={`${item.productId}-${item.satuan}-${isLatest ? lastScanTs : 'row'}`}
                          className={`group transition-[background-color] duration-150 hover:bg-[var(--bg-elevated)]/60 ${
                            isLatest ? 'animate-flash-green border-l-[3px] border-l-[var(--accent-primary)]' : ''
                          }`}
                        >
                          <td className="font-mono-tabular px-4 py-3.5 text-center text-xs text-[var(--text-secondary)]">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[var(--text-primary)]">{item.nama}</span>
                              {item.isGrosir && (
                                <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
                                  GROSIR
                                </span>
                              )}
                              {item.promoLabel && (
                                <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                                  {item.promoLabel}
                                </span>
                              )}
                            </div>
                            <div className="font-mono-tabular mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                              <span>
                                {item.kode}
                                {item.unitMultiplier && item.unitMultiplier > 1 ? ` · 1 ${item.satuan} = ${item.unitMultiplier} ${prod?.satuan || 'PCS'}` : ''}
                                {prod ? ` · Sisa stok ${prod.stok} ${prod.satuan}` : ''}
                              </span>
                              {unitOptions.length > 1 && (
                                <select
                                  value={item.satuan}
                                  onChange={(e) => changeItemUnit(item.productId, item.satuan, e.target.value)}
                                  className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-primary)] outline-none"
                                  title="Pilih satuan jual (Pcs / Renceng / Dus)"
                                >
                                  {unitOptions.map((u) => (
                                    <option key={u.nama} value={u.nama}>
                                      {u.nama}{u.isi > 1 ? ` (×${u.isi})` : ''} — {formatRp(u.hargaJual)}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => updateItemQty(item.productId, item.satuan, item.qty - 1)}
                                className="ui-btn flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-rose-500/40 hover:text-rose-500"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                step="any"
                                min={0.01}
                                max={prod ? roundStock(prod.stok / (item.unitMultiplier || 1)) : 9999}
                                value={item.qty}
                                onChange={(e) => {
                                  const q = parseFloat(e.target.value);
                                  if (!isNaN(q) && q > 0) updateItemQty(item.productId, item.satuan, roundStock(q));
                                }}
                                className="font-mono-tabular h-9 w-16 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-sm font-bold outline-none focus:border-[var(--accent-primary)]"
                              />
                              <button
                                onClick={() => prod && addProductToCart(prod, 1, item.satuan)}
                                className="ui-btn flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                          <td className="font-mono-tabular px-4 py-3.5 text-right text-[var(--text-secondary)]">
                            {formatRp(item.hargaJual)}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={item.diskonPersen}
                              onChange={(e) => {
                                if (!prod) return;
                                const d = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                setItems((prev) =>
                                  prev.map((x) => {
                                    if (!(x.productId === item.productId && x.satuan === item.satuan)) return x;
                                    const r = calcItemUnitAndTotal(
                                      prod,
                                      x.qty,
                                      d,
                                      x.diskonNominal || 0,
                                      x.satuan
                                    );
                                    return {
                                      ...x,
                                      diskonPersen: d,
                                      hargaBeli: r.unitCost,
                                      hargaJual: r.unitPrice,
                                      isGrosir: r.isGrosir,
                                      promoLabel: r.promoLabel,
                                      promoDiscount: r.promoDiscount,
                                      total: r.total,
                                    };
                                  })
                                );
                              }}
                              className="font-mono-tabular h-9 w-16 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-center text-xs font-semibold outline-none focus:border-[var(--accent-primary)]"
                            />
                          </td>
                          <td className="font-mono-tabular px-4 py-3.5 text-right text-[15px] font-bold text-[var(--text-primary)]">
                            {formatRp(item.total)}
                          </td>
                          <td className="px-3 py-3.5 text-center">
                            <button
                              onClick={() =>
                                setItems((prev) =>
                                  prev.filter((x) => !(x.productId === item.productId && x.satuan === item.satuan))
                                )
                              }
                              className="ui-btn inline-flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500"
                              title="Hapus item"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT (Fixed Checkout Dock): Grand Total + Customer + Summary + Pay */}
        <aside className="flex w-[360px] shrink-0 flex-col gap-4 xl:w-[400px]">
          {/* Hero Grand Total Card */}
          <div className="rounded-[20px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              <span>Total Tagihan</span>
              <span className="font-mono-tabular rounded-full bg-[var(--bg-surface)]/80 px-2.5 py-0.5 text-[11px] font-bold">
                {items.length} item · {totalPcs} pcs
              </span>
            </div>
            <div className="font-mono-tabular mt-2 text-4xl font-bold tracking-tight text-[var(--accent-primary)]">
              {formatRp(grandTotal)}
            </div>
          </div>

          {/* Order Details & Summary Card */}
          <div className="surface-card flex flex-1 flex-col justify-between rounded-[20px] p-5">
            <div className="space-y-4">
              {/* Pelanggan & Sales */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <User className="h-3.5 w-3.5" /> Pelanggan
                </label>
                <select
                  value={pelanggan}
                  onChange={(e) => setPelanggan(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium outline-none focus:border-[var(--accent-primary)]"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.nama}>
                      {c.nama} {c.poin > 0 ? `(${c.poin} poin)` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                  <Briefcase className="h-3.5 w-3.5" /> Sales / Pramuniaga
                </label>
                <select
                  value={salesName}
                  onChange={(e) => setSalesName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium outline-none focus:border-[var(--accent-primary)]"
                >
                  <option value="-">- Tanpa Sales -</option>
                  {salesPeople.map((s) => (
                    <option key={s.id} value={s.nama}>
                      {s.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div className="h-px bg-[var(--border-subtle)]" />

              {/* Diskon Global */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="block text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                    Diskon %
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={diskonPersen}
                    onChange={(e) => handleDiscountPctChange(Number(e.target.value) || 0)}
                    className="font-mono-tabular mt-0.5 w-full bg-transparent text-base font-bold outline-none"
                  />
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <span className="block text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                    Potongan Rp
                  </span>
                  <MoneyInput
                    value={diskonNominalInput || ''}
                    onValueChange={(raw) => setDiskonNominalInput(Number(raw) || 0)}
                    placeholder="0"
                    className="font-mono-tabular mt-0.5 w-full bg-transparent text-base font-bold outline-none"
                  />
                </div>
              </div>

              {/* Ledger Breakdown */}
              <div className="space-y-2 rounded-xl bg-[var(--bg-elevated)]/70 p-3.5 text-sm">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)]">{formatRp(subtotal)}</span>
                </div>
                {totalDiskonGlobal > 0 && (
                  <div className="flex justify-between text-rose-500">
                    <span>Diskon Global</span>
                    <span className="font-mono-tabular font-semibold">-{formatRp(totalDiskonGlobal)}</span>
                  </div>
                )}
                {potonganPoin > 0 && (
                  <div className="flex justify-between text-emerald-500">
                    <span>Potongan Poin ({effectivePoinDipakai})</span>
                    <span className="font-mono-tabular font-semibold">-{formatRp(potonganPoin)}</span>
                  </div>
                )}
                {pajakNominal > 0 && (
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>PPN ({settings.pajakPersen}%)</span>
                    <span className="font-mono-tabular font-medium text-[var(--text-primary)]">{formatRp(pajakNominal)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 space-y-2.5">
              <div className="flex gap-2">
                <button
                  onClick={() => handleSaveSale(false)}
                  disabled={items.length === 0}
                  className="ui-btn flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold hover:border-emerald-500/40 disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Simpan</span>
                  <kbd className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">F3</kbd>
                </button>
                <button
                  onClick={() => {
                    if (items.length > 0) handleSaveSale(true);
                    else if (lastPrintedSale) {
                      void printSaleReceipt(lastPrintedSale, settings).catch((err) =>
                        toast(`Gagal cetak otomatis: ${String(err)}`, 'error')
                      );
                    }
                  }}
                  className="ui-btn flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold hover:border-[var(--accent-border)]"
                  title="Cetak Struk (F4)"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>F4</span>
                </button>
                <select
                  value={settings.ukuranKertas}
                  onChange={(e) => updateSettings({ ukuranKertas: e.target.value as PaperSize })}
                  className="h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold outline-none"
                >
                  <option value="58mm">58mm</option>
                  <option value="80mm">80mm</option>
                  <option value="A4">A4</option>
                </select>
              </div>

              <button
                disabled={items.length === 0}
                onClick={openCheckoutModal}
                className="btn-primary flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl text-[15px] font-bold disabled:opacity-40"
              >
                <CreditCard className="h-5 w-5" />
                <span>BAYAR &amp; CHECKOUT</span>
                <kbd className="font-mono-tabular rounded-lg bg-white/20 px-2 py-0.5 text-xs">F2</kbd>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Unobtrusive Shortcut Footer */}
      <footer className="flex h-9 shrink-0 items-center justify-center gap-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-[11px] text-[var(--text-secondary)]">
        {[
          { k: 'F1', l: 'Cari Barang' },
          { k: 'F2', l: 'Bayar' },
          { k: 'F3', l: 'Simpan' },
          { k: 'F4', l: 'Cetak Struk' },
          { k: 'F5', l: 'Transaksi Baru' },
          { k: 'F6', l: 'Pending' },
          { k: 'F7', l: 'Daftar Pending' },
          { k: 'Esc', l: 'Tutup' },
        ].map((s) => (
          <span key={s.k} className="hidden items-center gap-1.5 md:flex">
            <kbd className="font-mono-tabular rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)]">
              {s.k}
            </kbd>
            <span>{s.l}</span>
          </span>
        ))}
      </footer>

      {/* Product Picker Modal (F1) with Category Filter */}
      {showProductPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowProductPicker(false)}
        >
          <div
            className="surface-card animate-modal-enter w-full max-w-2xl rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-bold">Pilih Barang Manual (F1)</h3>
              <button
                onClick={() => setShowProductPicker(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={pickerQuery}
              onChange={(e) => {
                setPickerQuery(e.target.value);
                setPickerIdx(0);
              }}
              placeholder="Ketik nama, kode, atau scan barcode... (↑/↓ + Enter)"
              className="mb-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
              autoFocus
            />
            <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setPickerCat(cat);
                    setPickerIdx(0);
                  }}
                  className={`ui-btn shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                    pickerCat === cat
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="max-h-[52vh] scroll-py-1 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
              {filteredPicker.map((p, idx) => (
                <button
                  key={p.id}
                  ref={(el) => {
                    pickerItemRefs.current[idx] = el;
                  }}
                  onMouseMove={() => {
                    if (keyboardNavigatingRef.current) {
                      keyboardNavigatingRef.current = false;
                    }
                    if (pickerIdx !== idx) setPickerIdx(idx);
                  }}
                  onClick={() => {
                    addProductToCart(p, 1);
                    setShowProductPicker(false);
                    setPickerQuery('');
                    setPickerIdx(0);
                    codeRef.current?.focus();
                  }}
                  className={`ui-btn flex w-full items-center justify-between border-l-[3px] px-4 py-3 text-left text-sm ${
                    idx === pickerIdx
                      ? 'border-l-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-l-transparent hover:bg-[var(--accent-soft)]'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{p.nama}</div>
                    <div className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {p.kode} · Stok: {p.stok} {p.satuan} · Rak: {p.lokasi || '-'}
                    </div>
                  </div>
                  <div className="font-mono-tabular text-right">
                    <div className="font-bold text-[var(--accent-primary)]">{formatRp(p.hargaJual)}</div>
                    {p.hargaGrosir && p.minQtyGrosir && (
                      <div className="text-[10px] text-[var(--text-secondary)]">
                        Grosir &ge;{p.minQtyGrosir}: {formatRp(p.hargaGrosir)}
                      </div>
                    )}
                  </div>
                </button>
              ))}
              {filteredPicker.length === 0 && (
                <div className="py-10 text-center text-sm text-[var(--text-secondary)]">Barang tidak ditemukan.</div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="font-mono-tabular">
                Menampilkan {filteredPicker.length} barang
                {filteredPicker.length > 0 ? ` (${pickerIdx + 1}/${filteredPicker.length})` : ''}
              </span>
              <span className="flex items-center gap-2">
                <span>
                  <kbd className="font-mono-tabular rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-primary)]">
                    &uarr;/&darr;
                  </kbd>{' '}
                  Pilih
                </span>
                <span>
                  <kbd className="font-mono-tabular rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-primary)]">
                    Enter
                  </kbd>{' '}
                  Tambah
                </span>
                <span>
                  <kbd className="font-mono-tabular rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-primary)]">
                    Esc
                  </kbd>{' '}
                  Tutup
                </span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Smart Checkout Modal (F2) */}
      {showPayModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowPayModal(false)}
        >
          <div
            className="surface-card animate-modal-enter w-full max-w-xl rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Smart Checkout</h3>
              <button
                onClick={() => setShowPayModal(false)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
              {(['Tunai', 'QRIS', 'Debit', 'Transfer', 'Split', 'Kredit'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    if (m === 'Kredit') {
                      setJenisBayar('Kredit');
                      setMetodeBayar('Kredit');
                    } else {
                      setJenisBayar('Tunai');
                      setMetodeBayar(m);
                    }
                  }}
                  className={`ui-btn rounded-xl border py-2.5 font-semibold ${
                    (jenisBayar === 'Kredit' && m === 'Kredit') || (jenisBayar === 'Tunai' && metodeBayar === m)
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="mb-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                <span>Grand Total</span>
                {earnedPoints > 0 && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    +{earnedPoints} poin member
                  </span>
                )}
              </div>
              <div className="font-mono-tabular text-3xl font-bold text-[var(--accent-primary)]">
                {formatRp(grandTotal)}
              </div>
              {potonganPoin > 0 && (
                <div className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                  Sudah termasuk potongan {effectivePoinDipakai} poin (-{formatRp(potonganPoin)})
                </div>
              )}
            </div>

            {maxRedeemPoints > 0 && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs">
                <div>
                  <div className="font-semibold">Tukar Poin {pelanggan}</div>
                  <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    Tersedia {maxRedeemPoints} poin (= {formatRp(maxRedeemPoints * (settings.nilaiTukarPoin ?? 100))})
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={maxRedeemPoints}
                    value={effectivePoinDipakai}
                    onChange={(e) => setPoinDipakai(Math.min(maxRedeemPoints, Math.max(0, Number(e.target.value) || 0)))}
                    className="font-mono-tabular w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-center font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setPoinDipakai(effectivePoinDipakai > 0 ? 0 : maxRedeemPoints)}
                    className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-1 font-semibold text-[var(--accent-primary)]"
                  >
                    {effectivePoinDipakai > 0 ? 'Batal' : 'Pakai Semua'}
                  </button>
                </div>
              </div>
            )}

            {jenisBayar === 'Tunai' && metodeBayar === 'Tunai' && (
              <>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Uang Diterima</label>
                <MoneyInput
                  value={bayarInput}
                  onValueChange={(raw) => setBayarInput(raw)}
                  placeholder="0"
                  className="font-mono-tabular mb-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-xl font-bold outline-none focus:border-[var(--accent-primary)]"
                  autoFocus
                />
                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {smartCashSuggestions.map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setBayarInput(String(amt))}
                      className="ui-btn font-mono-tabular min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold hover:border-[var(--accent-border)]"
                    >
                      {amt === grandTotal ? 'Uang Pas' : formatRp(amt)}
                    </button>
                  ))}
                </div>
                <div className="mb-5 flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-4 py-3">
                  <span className="text-sm text-[var(--text-secondary)]">Kembali</span>
                  <span className="font-mono-tabular text-lg font-bold text-emerald-500">{formatRp(kembali)}</span>
                </div>
              </>
            )}

            {jenisBayar === 'Tunai' && metodeBayar === 'Split' && (
              <div className="mb-5 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[var(--accent-primary)]">
                  <SplitSquareHorizontal className="h-4 w-4" /> Kombinasi 2 Metode Pembayaran
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Nominal Tunai (Rp)</label>
                    <MoneyInput
                      value={splitCash}
                      onValueChange={(raw) => setSplitCash(raw)}
                      placeholder="0"
                      className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Metode Kedua</label>
                    <select
                      value={splitMethod2}
                      onChange={(e) => setSplitMethod2(e.target.value as Exclude<PayMethod, 'Split' | 'Kredit'>)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
                    >
                      <option value="QRIS">QRIS</option>
                      <option value="Debit">Debit / EDC</option>
                      <option value="Transfer">Transfer</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Nominal {splitMethod2} (Rp)</label>
                  <MoneyInput
                    value={splitAmount2}
                    onValueChange={(raw) => setSplitAmount2(raw)}
                    placeholder="0"
                    className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-sm font-bold"
                  />
                </div>
              </div>
            )}

            {jenisBayar === 'Tunai' && metodeBayar === 'QRIS' && (
              <QrisDisplay settings={settings} amount={grandTotal} size={196} />
            )}

            {jenisBayar === 'Kredit' && (
              <div className="mb-5 text-xs">
                <label className="mb-1 block text-[var(--text-secondary)]">
                  Jatuh Tempo Piutang (Hari) — Pelanggan: {pelanggan}
                </label>
                <input
                  type="number"
                  value={nhari}
                  onChange={(e) => setNhari(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold"
                />
                <div className="mt-1 text-[var(--text-secondary)]">Jatuh tempo: {addDaysIso(nhari)}</div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => handleSaveSale(false)}
                className="ui-btn flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-3 text-sm font-semibold"
              >
                Simpan Saja
              </button>
              <button
                onClick={() => handleSaveSale(true)}
                className="btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold"
              >
                <Printer className="h-4 w-4" /> Bayar &amp; Cetak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Completed Payment & Print Feedback Modal */}
      {completedSaleFeedback && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={closeCompletedFeedback}
        >
          <div
            className="surface-card animate-modal-enter w-full max-w-md rounded-2xl p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-bold">Pembayaran Berhasil!</h3>
            <p className="font-mono-tabular mt-1 text-xs text-[var(--text-secondary)]">
              {completedSaleFeedback.faktur} · {completedSaleFeedback.metodeBayar}
            </p>

            {completedSaleFeedback.kembali > 0 ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Kembalian
                  </div>
                  <div className="font-mono-tabular mt-1 text-4xl font-bold tracking-tight text-emerald-500">
                    {formatRp(completedSaleFeedback.kembali)}
                  </div>
                </div>
                <div className="space-y-1.5 rounded-xl bg-[var(--bg-elevated)]/80 px-4 py-3 text-sm">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Total Belanja</span>
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {formatRp(completedSaleFeedback.total)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Uang Diterima</span>
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {formatRp(completedSaleFeedback.bayar)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                  {completedSaleFeedback.metodeBayar === 'Kredit'
                    ? 'Transaksi Kredit Dicatat'
                    : completedSaleFeedback.metodeBayar === 'Tunai'
                      ? 'Uang Pas — Lunas'
                      : `Lunas via ${completedSaleFeedback.metodeBayar}`}
                </div>
                <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-[var(--accent-primary)]">
                  {formatRp(completedSaleFeedback.total)}
                </div>
              </div>
            )}

            {completedSaleFeedback.printed && completedSaleFeedback.printMessage && (
              <div
                className={`mt-4 inline-flex max-w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                  completedSaleFeedback.printStatus === 'error'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                    : completedSaleFeedback.printStatus === 'printed'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{completedSaleFeedback.printMessage}</span>
              </div>
            )}

            <div className="mt-6 flex gap-2">
              {lastPrintedSale && lastPrintedSale.faktur === completedSaleFeedback.faktur && (
                <button
                  type="button"
                  onClick={() => {
                    void printSaleReceipt(lastPrintedSale, settings)
                      .then((res) => {
                        toast(
                          res.mode === 'silent'
                            ? `Struk dicetak ulang ke ${res.printer || 'Default Printer'}`
                            : 'Dialog cetak ulang dibuka',
                          'info'
                        );
                      })
                      .catch((err) => toast(`Gagal cetak ulang: ${String(err)}`, 'error'));
                  }}
                  className="ui-btn flex h-12 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold hover:border-[var(--accent-border)]"
                >
                  <Printer className="h-4 w-4" /> Cetak Ulang
                </button>
              )}
              <button
                type="button"
                onClick={closeCompletedFeedback}
                className="btn-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold"
                autoFocus
              >
                <span>Kembali ke Kasir</span>
                <kbd className="font-mono-tabular rounded-md bg-white/20 px-2 py-0.5 text-[11px]">Enter</kbd>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pending Modal (F7) */}
      {showPendingModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowPendingModal(false)}
        >
          <div
            className="surface-card animate-modal-enter w-full max-w-md rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-3 text-lg font-bold">Daftar Transaksi Pending (F7)</h3>
            <div className="space-y-2">
              {pendingBills.map((b) => (
                <button
                  key={b.id}
                  onClick={() => {
                    setItems(b.items);
                    setPelanggan(b.pelanggan);
                    setSalesName(b.sales);
                    setDiskonPersen(b.diskonPersen);
                    deletePendingBill(b.id);
                    setShowPendingModal(false);
                  }}
                  className="ui-btn flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-left text-sm hover:border-[var(--accent-border)]"
                >
                  <div>
                    <div className="font-semibold">{b.label}</div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {b.pelanggan} · {b.items.length} item · {b.waktu}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[var(--accent-primary)]">Muat</span>
                </button>
              ))}
              {pendingBills.length === 0 && (
                <p className="py-6 text-center text-sm text-[var(--text-secondary)]">Tidak ada transaksi pending.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
