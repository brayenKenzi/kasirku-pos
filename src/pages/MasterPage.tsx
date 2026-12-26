import React, { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Edit3,
  FileSpreadsheet,
  History,
  Package,
  Plus,
  Search,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { formatRp, soundSuccess, todayIso } from '../lib/format';
import {
  downloadProductImportTemplate,
  exportStyledExcel,
  parseProductsFromExcel,
} from '../lib/excel';
import { formatStockBreakdown, getProductUnits } from '../lib/pricing';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from '../components/UiFeedback';
import { MoneyInput } from '../components/MoneyInput';
import { ProductUnitEditor } from '../components/ProductUnitEditor';
import type { Product, ProductUnit, UserRole } from '../types/pos';

type MasterSub = 'barang' | 'kartustok' | 'suplier' | 'pelanggan' | 'sales' | 'karyawan';

export const MasterPage: React.FC<{ initialSub?: string }> = ({ initialSub }) => {
  const {
    settings,
    products,
    categories: storeCategories,
    suppliers,
    customers,
    salesPeople,
    employees,
    stockMovements,
    addCategory,
    deleteCategory,
    addProduct,
    updateProduct,
    deleteProduct,
    importProductsBulk,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addSalesPerson,
    updateSalesPerson,
    deleteSalesPerson,
    addEmployee,
    updateEmployee,
    deleteEmployee,
  } = useAppStore();
  const { toast, confirm } = useUiStore();

  const [sub, setSub] = useState<MasterSub>((initialSub as MasterSub) || 'barang');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');
  const [stockFilter, setStockFilter] = useState<'Semua' | 'Menipis' | 'Habis'>('Semua');
  const csvInputRef = useRef<HTMLInputElement>(null);

  const [showProdModal, setShowProdModal] = useState(false);
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [pForm, setPForm] = useState({
    kode: '',
    nama: '',
    kategori: 'AKSESORIS',
    satuan: 'PCS',
    hargaBeli: '',
    hargaJual: '',
    hargaGrosir: '',
    minQtyGrosir: '',
    persenUntung: '',
    stok: '0',
    stokMin: '5',
    diskonPersen: '0',
    suplier: '',
    lokasi: '',
    expired: '',
  });
  const [pUnits, setPUnits] = useState<ProductUnit[]>([]);
  const [inputMode, setInputMode] = useState<'satuan' | 'dus'>('satuan');
  const [bulkForm, setBulkForm] = useState({
    kemasan: 'DUS',
    isi: '40',
    qtyKemasan: '1',
    hargaBeliKemasan: '',
    hargaJualKemasan: '',
  });
  const kodeInputRef = useRef<HTMLInputElement>(null);

  const applyBulkCalc = (nextBulk: typeof bulkForm, overridePct?: string) => {
    setBulkForm(nextBulk);
    const isi = Math.max(2, Number(nextBulk.isi) || 1);
    const qtyKem = Math.max(0, Number(nextBulk.qtyKemasan) || 0);
    const beliKem = Number(nextBulk.hargaBeliKemasan) || 0;
    const jualKemInput = Number(nextBulk.hargaJualKemasan) || 0;
    const totalBaseStock = qtyKem * isi;
    const beliPerBase = beliKem > 0 ? Math.round(beliKem / isi) : 0;
    const marginPct =
      overridePct !== undefined
        ? Number(overridePct) || 0
        : Number(pForm.persenUntung) || 20;
    const jualPerBase = beliPerBase > 0 ? Math.round(beliPerBase * (1 + marginPct / 100)) : 0;

    setPForm((prev) => ({
      ...prev,
      stok: String(totalBaseStock),
      hargaBeli: beliPerBase > 0 ? String(beliPerBase) : prev.hargaBeli,
      hargaJual: jualPerBase > 0 ? String(jualPerBase) : prev.hargaJual,
      persenUntung: beliPerBase > 0 ? String(marginPct) : prev.persenUntung,
    }));

    if (beliKem > 0 || jualKemInput > 0) {
      const kemasanName = (nextBulk.kemasan || 'DUS').trim().toUpperCase();
      const targetJualKem = jualKemInput > 0 ? jualKemInput : Math.round(beliKem * 1.1);
      setPUnits((prev) => {
        const idx = prev.findIndex((u) => u.nama.trim().toUpperCase() === kemasanName);
        if (idx >= 0) {
          return prev.map((u, i) =>
            i === idx ? { ...u, nama: kemasanName, isi, hargaJual: targetJualKem } : u
          );
        }
        return [...prev, { nama: kemasanName, isi, hargaJual: targetJualKem, barcode: '' }];
      });
    }
  };

  const [showEntityModal, setShowEntityModal] = useState(false);
  const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
  const [eForm, setEForm] = useState({ nama: '', telepon: '', alamat: '', extra: '' });

  const [showCatModal, setShowCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const allCategories = useMemo(
    () => Array.from(new Set([...(storeCategories || []), ...products.map((p) => p.kategori)])),
    [storeCategories, products]
  );

  const categories = useMemo(() => ['Semua', ...allCategories], [allCategories]);

  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        const mSearch =
          p.nama.toLowerCase().includes(search.toLowerCase()) ||
          p.kode.toLowerCase().includes(search.toLowerCase());
        const mCat = catFilter === 'Semua' || p.kategori === catFilter;
        const mStock =
          stockFilter === 'Semua'
            ? true
            : stockFilter === 'Habis'
              ? p.stok <= 0
              : p.stok > 0 && p.stok <= p.stokMin;
        return mSearch && mCat && mStock;
      }),
    [products, search, catFilter, stockFilter]
  );

  const filteredMovements = useMemo(
    () =>
      stockMovements.filter(
        (m) =>
          m.nama.toLowerCase().includes(search.toLowerCase()) ||
          m.kode.toLowerCase().includes(search.toLowerCase()) ||
          m.faktur.toLowerCase().includes(search.toLowerCase())
      ),
    [stockMovements, search]
  );

  const openNewProduct = () => {
    setEditingProd(null);
    const nextNum = String(products.length + 1).padStart(4, '0');
    setPForm({
      kode: `BRG${nextNum}`,
      nama: '',
      kategori: 'AKSESORIS',
      satuan: 'PCS',
      hargaBeli: '',
      hargaJual: '',
      hargaGrosir: '',
      minQtyGrosir: '',
      persenUntung: '',
      stok: '10',
      stokMin: '5',
      diskonPersen: '0',
      suplier: suppliers[0]?.nama || '',
      lokasi: '',
      expired: '',
    });
    setPUnits([]);
    setInputMode('satuan');
    setBulkForm({ kemasan: 'DUS', isi: '40', qtyKemasan: '1', hargaBeliKemasan: '', hargaJualKemasan: '' });
    setShowProdModal(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProd(p);
    const margin = p.hargaBeli > 0 ? Math.round(((p.hargaJual - p.hargaBeli) / p.hargaBeli) * 100) : 0;
    setPForm({
      kode: p.kode,
      nama: p.nama,
      kategori: p.kategori,
      satuan: p.satuan,
      hargaBeli: String(p.hargaBeli),
      hargaJual: String(p.hargaJual),
      hargaGrosir: p.hargaGrosir ? String(p.hargaGrosir) : '',
      minQtyGrosir: p.minQtyGrosir ? String(p.minQtyGrosir) : '',
      persenUntung: String(margin),
      stok: String(p.stok),
      stokMin: String(p.stokMin),
      diskonPersen: String(p.diskonPersen),
      suplier: p.suplier,
      lokasi: p.lokasi,
      expired: p.expired,
    });
    const existingTiers = getProductUnits(p)
      .filter((u) => !u.isBase)
      .map((u) => ({ nama: u.nama, isi: u.isi, hargaJual: u.hargaJual, barcode: u.barcode || '' }));
    setPUnits(existingTiers);
    setShowProdModal(true);
  };

  const saveProductInternal = (keepOpen: boolean) => {
    if (!pForm.nama.trim()) {
      toast('Nama barang wajib diisi!', 'error');
      return;
    }
    const cleanUnits: ProductUnit[] = pUnits
      .map((u) => ({
        nama: u.nama.trim().toUpperCase(),
        isi: Math.round(Number(u.isi) || 0),
        hargaJual: Math.round(Number(u.hargaJual) || 0),
        barcode: u.barcode?.trim() || undefined,
      }))
      .filter((u) => u.nama && u.isi > 1 && u.hargaJual > 0)
      .sort((a, b) => a.isi - b.isi);
    const largest = cleanUnits.length > 0 ? cleanUnits[cleanUnits.length - 1] : undefined;

    const payload = {
      kode: pForm.kode.trim() || `BRG${Date.now().toString().slice(-4)}`,
      nama: pForm.nama.trim(),
      kategori: pForm.kategori.trim() || 'UMUM',
      satuan: (pForm.satuan.trim() || 'PCS').toUpperCase(),
      hargaBeli: Number(pForm.hargaBeli) || 0,
      hargaJual: Number(pForm.hargaJual) || 0,
      hargaGrosir: Number(pForm.hargaGrosir) || undefined,
      minQtyGrosir: Number(pForm.minQtyGrosir) || undefined,
      satuanBesar: largest?.nama,
      isiSatuanBesar: largest?.isi,
      satuanJual: cleanUnits.length > 0 ? cleanUnits : undefined,
      stok: Number(pForm.stok) || 0,
      stokMin: Number(pForm.stokMin) || 5,
      diskonPersen: Number(pForm.diskonPersen) || 0,
      suplier: pForm.suplier,
      lokasi: pForm.lokasi,
      expired: pForm.expired,
    };
    if (editingProd) updateProduct(editingProd.id, payload);
    else addProduct(payload);
    soundSuccess();

    if (keepOpen && !editingProd) {
      toast(`"${payload.nama}" disimpan! Siap input barang berikutnya.`);
      const nextNum = String(products.length + 2).padStart(4, '0');
      setPForm((prev) => ({
        ...prev,
        kode: `BRG${nextNum}`,
        nama: '',
        hargaBeli: '',
        hargaJual: '',
        hargaGrosir: '',
        minQtyGrosir: '',
        stok: inputMode === 'dus' ? '0' : '10',
        expired: '',
      }));
      setPUnits([]);
      setBulkForm((prev) => ({
        ...prev,
        qtyKemasan: '1',
        hargaBeliKemasan: '',
        hargaJualKemasan: '',
      }));
      setTimeout(() => kodeInputRef.current?.focus(), 0);
      return;
    }

    toast(editingProd ? 'Barang diperbarui' : 'Barang ditambahkan');
    setShowProdModal(false);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    saveProductInternal(false);
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.name.toLowerCase().endsWith('.xlsx')) {
      try {
        const rows = await parseProductsFromExcel(file);
        if (rows.length === 0) {
          toast('File Excel kosong atau format kolom tidak sesuai template', 'error');
          return;
        }
        const added = importProductsBulk(rows);
        soundSuccess();
        toast(`Berhasil import ${added} barang baru dari Excel!`);
      } catch (err) {
        toast(`Gagal membaca file Excel: ${String(err)}`, 'error');
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) {
        toast('File CSV kosong atau tidak valid', 'error');
        return;
      }
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        return {
          kode: cols[0] || '',
          nama: cols[1] || '',
          kategori: cols[2] || 'UMUM',
          stok: Number(cols[3]) || 0,
          satuan: cols[4] || 'PCS',
          hargaBeli: Number(cols[5]) || 0,
          hargaJual: Number(cols[6]) || 0,
          suplier: cols[7] || '',
          lokasi: cols[8] || '',
          expired: cols[9] || '',
          stokMin: 5,
          diskonPersen: 0,
        };
      });
      const added = importProductsBulk(rows);
      soundSuccess();
      toast(`Berhasil import ${added} barang baru`);
    };
    reader.readAsText(file);
  };

  const openEntityNew = () => {
    setEditingEntityId(null);
    setEForm({ nama: '', telepon: '', alamat: '', extra: '' });
    setShowEntityModal(true);
  };

  const openEntityEdit = (id: string, nama: string, telepon: string, alamat: string, extra: string) => {
    setEditingEntityId(id);
    setEForm({ nama, telepon, alamat, extra });
    setShowEntityModal(true);
  };

  const handleSaveEntity = (e: React.FormEvent) => {
    e.preventDefault();
    if (sub === 'suplier') {
      if (editingEntityId) updateSupplier(editingEntityId, { nama: eForm.nama, telepon: eForm.telepon, alamat: eForm.alamat, keterangan: eForm.extra });
      else addSupplier({ kode: `SUP-${suppliers.length + 1}`, nama: eForm.nama, telepon: eForm.telepon, alamat: eForm.alamat, keterangan: eForm.extra });
    } else if (sub === 'pelanggan') {
      const kat = (eForm.extra as 'Member' | 'Reseller') || 'Member';
      if (editingEntityId) updateCustomer(editingEntityId, { nama: eForm.nama, telepon: eForm.telepon, alamat: eForm.alamat, kategori: kat });
      else addCustomer({ kode: `PLG-${customers.length + 1}`, nama: eForm.nama, telepon: eForm.telepon, alamat: eForm.alamat, poin: 0, kategori: kat });
    } else if (sub === 'sales') {
      if (editingEntityId) updateSalesPerson(editingEntityId, { nama: eForm.nama, telepon: eForm.telepon, komisiPersen: Number(eForm.extra) || 2 });
      else addSalesPerson({ kode: `SLS-${salesPeople.length + 1}`, nama: eForm.nama, telepon: eForm.telepon, komisiPersen: Number(eForm.extra) || 2 });
    } else if (sub === 'karyawan') {
      const role = (eForm.extra as UserRole) || 'Kasir';
      if (editingEntityId) {
        updateEmployee(editingEntityId, {
          nama: eForm.nama,
          role,
          ...(eForm.telepon.trim() ? { pin: eForm.telepon.trim() } : {}),
        });
      } else {
        addEmployee({ username: eForm.nama.split(' ')[0], nama: eForm.nama, pin: eForm.telepon.trim() || '000000', role, aktif: true });
      }
    }
    soundSuccess();
    toast(editingEntityId ? 'Data diperbarui' : 'Data ditambahkan');
    setShowEntityModal(false);
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="tab-rail flex flex-wrap gap-1">
          {[
            { id: 'barang', label: 'Barang', icon: Package },
            { id: 'kartustok', label: 'Kartu Stok', icon: History },
            { id: 'suplier', label: 'Suplier', icon: Truck },
            { id: 'pelanggan', label: 'Pelanggan', icon: Users },
            { id: 'sales', label: 'Sales', icon: Briefcase },
            { id: 'karyawan', label: 'Karyawan', icon: UserCheck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSub(t.id as MasterSub)}
                className={`tab-pill flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold ${
                  sub === t.id
                    ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {sub === 'barang' && (
            <>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                <option value="Semua">Stok: Semua</option>
                <option value="Menipis">Stok Menipis</option>
                <option value="Habis">Stok Habis</option>
              </select>
              <input ref={csvInputRef} type="file" accept=".xlsx,.csv" onChange={(e) => void handleCsvImport(e)} className="hidden" />
              <button
                type="button"
                onClick={async () => {
                  await downloadProductImportTemplate(settings.namaToko);
                  toast('Template Excel berhasil diunduh!', 'info');
                }}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-medium hover:border-[var(--accent-border)]"
                title="Download contoh template Excel untuk import barang massal"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" /> Template
              </button>
              <button onClick={() => csvInputRef.current?.click()} className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-medium">
                <Upload className="h-3.5 w-3.5" /> Import Excel/CSV
              </button>
              <button
                onClick={async () => {
                  await exportStyledExcel({
                    storeName: settings.namaToko,
                    filename: `Master_Barang_${todayIso()}.xlsx`,
                    reportTitle: 'Data Master Barang',
                    columns: [
                      { header: 'Kode', key: 'kode', minWidth: 14 },
                      { header: 'Nama Barang', key: 'nama', minWidth: 26 },
                      { header: 'Kategori', key: 'kat', minWidth: 16 },
                      { header: 'Stok', key: 'stok', type: 'number', minWidth: 10 },
                      { header: 'Satuan', key: 'sat', align: 'center', minWidth: 9 },
                      { header: 'Harga Beli', key: 'beli', type: 'currency', minWidth: 15 },
                      { header: 'Harga Jual', key: 'jual', type: 'currency', minWidth: 15 },
                      { header: 'Nilai Aset (HPP)', key: 'aset', type: 'currency', minWidth: 17 },
                      { header: 'Suplier', key: 'sup', minWidth: 18 },
                      { header: 'Lokasi', key: 'lok', minWidth: 12 },
                    ],
                    rows: filteredProducts.map((p) => ({
                      kode: p.kode,
                      nama: p.nama,
                      kat: p.kategori,
                      stok: p.stok,
                      sat: p.satuan,
                      beli: p.hargaBeli,
                      jual: p.hargaJual,
                      aset: p.stok * p.hargaBeli,
                      sup: p.suplier,
                      lok: p.lokasi,
                    })),
                    totals: {
                      kode: `TOTAL (${filteredProducts.length} SKU)`,
                      stok: filteredProducts.reduce((a, p) => a + p.stok, 0),
                      aset: filteredProducts.reduce((a, p) => a + p.stok * p.hargaBeli, 0),
                    },
                  });
                  toast('Excel Master Barang berhasil diunduh!');
                }}
                className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
              </button>
            </>
          )}
          {sub === 'kartustok' && (
            <button
              onClick={async () => {
                await exportStyledExcel({
                  storeName: settings.namaToko,
                  filename: `Kartu_Stok_${todayIso()}.xlsx`,
                  reportTitle: 'Kartu Stok (Riwayat Mutasi)',
                  columns: [
                    { header: 'Tanggal', key: 'tgl', align: 'center', minWidth: 12 },
                    { header: 'Waktu', key: 'wkt', align: 'center', minWidth: 8 },
                    { header: 'Kode', key: 'kode', minWidth: 14 },
                    { header: 'Nama Barang', key: 'nama', minWidth: 26 },
                    { header: 'Tipe', key: 'tipe', align: 'center', minWidth: 14 },
                    { header: 'Mutasi', key: 'delta', type: 'number', minWidth: 10 },
                    { header: 'Stok Akhir', key: 'akhir', type: 'number', minWidth: 12 },
                    { header: 'Faktur', key: 'faktur', minWidth: 18 },
                    { header: 'Keterangan', key: 'ket', minWidth: 22 },
                  ],
                  rows: filteredMovements.map((m) => ({
                    tgl: m.tanggal,
                    wkt: m.waktu,
                    kode: m.kode,
                    nama: m.nama,
                    tipe: m.tipe,
                    delta: m.qtyDelta,
                    akhir: m.stokAkhir,
                    faktur: m.faktur,
                    ket: m.keterangan,
                  })),
                });
                toast('Excel Kartu Stok berhasil diunduh!');
              }}
              className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
            </button>
          )}
          {(sub === 'suplier' || sub === 'pelanggan' || sub === 'sales' || sub === 'karyawan') && (
            <button
              onClick={async () => {
                if (sub === 'suplier') {
                  await exportStyledExcel({
                    storeName: settings.namaToko,
                    filename: `Master_Suplier_${todayIso()}.xlsx`,
                    reportTitle: 'Data Master Suplier',
                    columns: [
                      { header: 'Kode', key: 'kode', minWidth: 12 },
                      { header: 'Nama Suplier', key: 'nama', minWidth: 24 },
                      { header: 'Telepon', key: 'telp', minWidth: 16 },
                      { header: 'Alamat', key: 'alamat', minWidth: 26 },
                    ],
                    rows: suppliers.map((s) => ({ kode: s.kode, nama: s.nama, telp: s.telepon, alamat: s.alamat })),
                    totals: { kode: `TOTAL (${suppliers.length})` },
                  });
                } else if (sub === 'pelanggan') {
                  await exportStyledExcel({
                    storeName: settings.namaToko,
                    filename: `Master_Pelanggan_${todayIso()}.xlsx`,
                    reportTitle: 'Data Master Pelanggan',
                    columns: [
                      { header: 'Kode', key: 'kode', minWidth: 12 },
                      { header: 'Nama', key: 'nama', minWidth: 22 },
                      { header: 'Kategori', key: 'kat', align: 'center', minWidth: 12 },
                      { header: 'Telepon', key: 'telp', minWidth: 16 },
                      { header: 'Poin', key: 'poin', type: 'number', minWidth: 10 },
                    ],
                    rows: customers.map((c) => ({ kode: c.kode, nama: c.nama, kat: c.kategori, telp: c.telepon, poin: c.poin })),
                    totals: { kode: `TOTAL (${customers.length})`, poin: customers.reduce((a, c) => a + c.poin, 0) },
                  });
                } else if (sub === 'sales') {
                  await exportStyledExcel({
                    storeName: settings.namaToko,
                    filename: `Master_Sales_${todayIso()}.xlsx`,
                    reportTitle: 'Data Master Sales',
                    columns: [
                      { header: 'Kode', key: 'kode', minWidth: 12 },
                      { header: 'Nama Sales', key: 'nama', minWidth: 22 },
                      { header: 'Telepon', key: 'telp', minWidth: 16 },
                      { header: 'Komisi %', key: 'kom', type: 'percent', minWidth: 12 },
                    ],
                    rows: salesPeople.map((sp) => ({ kode: sp.kode, nama: sp.nama, telp: sp.telepon, kom: sp.komisiPersen })),
                    totals: { kode: `TOTAL (${salesPeople.length})` },
                  });
                } else if (sub === 'karyawan') {
                  await exportStyledExcel({
                    storeName: settings.namaToko,
                    filename: `Master_Karyawan_${todayIso()}.xlsx`,
                    reportTitle: 'Data Master Karyawan',
                    columns: [
                      { header: 'Username', key: 'u', minWidth: 16 },
                      { header: 'Nama Lengkap', key: 'nama', minWidth: 24 },
                      { header: 'Role', key: 'role', align: 'center', minWidth: 14 },
                    ],
                    rows: employees.map((e) => ({ u: e.username, nama: e.nama, role: e.role })),
                    totals: { u: `TOTAL (${employees.length})` },
                  });
                }
                toast('Excel berhasil diunduh!');
              }}
              className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
            </button>
          )}
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari..." className="w-36 bg-transparent outline-none" />
          </div>
          {sub !== 'kartustok' && (
            <button
              onClick={() => (sub === 'barang' ? openNewProduct() : openEntityNew())}
              className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah {sub}
            </button>
          )}
        </div>
      </div>

      <div className="surface-card flex-1 overflow-auto">
        {sub === 'barang' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Barang</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-center">Stok</th>
                <th className="px-4 py-3 text-right">Harga Beli</th>
                <th className="px-4 py-3 text-right">Harga Jual</th>
                <th className="px-4 py-3 text-right">Grosir</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredProducts.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/50">
                  <td className="font-mono-tabular px-4 py-2.5 text-[var(--text-secondary)]">{p.kode}</td>
                  <td className="px-4 py-2.5 font-semibold">{p.nama}</td>
                  <td className="px-4 py-2.5">{p.kategori}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-center font-bold">
                    <span className={p.stok <= 0 ? 'text-rose-400' : p.stok <= p.stokMin ? 'text-amber-400' : 'text-emerald-400'}>
                      {p.stok} {p.satuan}
                    </span>
                    {(() => {
                      const bd = formatStockBreakdown(p);
                      return bd ? (
                        <div className="mt-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          &asymp; {bd}
                        </div>
                      ) : null;
                    })()}
                  </td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right text-[var(--text-secondary)]">{formatRp(p.hargaBeli)}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-bold">{formatRp(p.hargaJual)}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right text-[var(--accent-primary)]">
                    {(() => {
                      const tiers = getProductUnits(p).filter((u) => !u.isBase);
                      if (tiers.length === 0 && !p.hargaGrosir) return '-';
                      return (
                        <div className="space-y-0.5">
                          {p.hargaGrosir && p.minQtyGrosir && (
                            <div>{formatRp(p.hargaGrosir)} (&ge;{p.minQtyGrosir})</div>
                          )}
                          {tiers.map((t) => (
                            <div key={t.nama} className="text-[10px]">
                              <span className="font-bold">{t.nama}</span> (&times;{t.isi}): {formatRp(t.hargaJual)}
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{p.lokasi || '-'}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEditProduct(p)} className="text-[var(--accent-primary)] hover:opacity-80"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button
                        onClick={async () => {
                          if (await confirm({ title: 'Hapus Barang', message: `Hapus ${p.nama}?`, danger: true })) {
                            deleteProduct(p.id);
                            toast('Barang dihapus');
                          }
                        }}
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {sub === 'kartustok' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Barang</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3 text-center">Mutasi</th>
                <th className="px-4 py-3 text-center">Stok Akhir</th>
                <th className="px-4 py-3">Faktur</th>
                <th className="px-4 py-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredMovements.map((m) => (
                <tr key={m.id}>
                  <td className="font-mono-tabular px-4 py-2.5">{m.tanggal} {m.waktu}</td>
                  <td className="font-mono-tabular px-4 py-2.5">{m.kode}</td>
                  <td className="px-4 py-2.5 font-semibold">{m.nama}</td>
                  <td className="px-4 py-2.5">{m.tipe}</td>
                  <td className={`font-mono-tabular px-4 py-2.5 text-center font-bold ${m.qtyDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                  </td>
                  <td className="font-mono-tabular px-4 py-2.5 text-center font-bold">{m.stokAkhir}</td>
                  <td className="font-mono-tabular px-4 py-2.5">{m.faktur}</td>
                  <td className="px-4 py-2.5 text-[var(--text-secondary)]">{m.keterangan}</td>
                </tr>
              ))}
              {filteredMovements.length === 0 && (
                <tr><td colSpan={8} className="py-12 text-center text-[var(--text-secondary)]">Belum ada mutasi stok tercatat.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {sub === 'suplier' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Nama Suplier</th><th className="px-4 py-3">Telepon</th><th className="px-4 py-3">Alamat</th><th className="px-4 py-3 text-center">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono-tabular px-4 py-2.5">{s.kode}</td>
                  <td className="px-4 py-2.5 font-semibold">{s.nama}</td>
                  <td className="px-4 py-2.5">{s.telepon}</td>
                  <td className="px-4 py-2.5">{s.alamat}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEntityEdit(s.id, s.nama, s.telepon, s.alamat, s.keterangan)} className="text-[var(--accent-primary)]"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button onClick={async () => { if (await confirm({ title: 'Hapus Suplier', message: `Hapus ${s.nama}?`, danger: true })) { deleteSupplier(s.id); toast('Suplier dihapus'); } }} className="text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {sub === 'pelanggan' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Nama</th><th className="px-4 py-3">Kategori</th><th className="px-4 py-3">Telepon</th><th className="px-4 py-3 text-center">Poin</th><th className="px-4 py-3 text-center">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono-tabular px-4 py-2.5">{c.kode}</td>
                  <td className="px-4 py-2.5 font-semibold">{c.nama}</td>
                  <td className="px-4 py-2.5">{c.kategori}</td>
                  <td className="px-4 py-2.5">{c.telepon}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-center font-bold text-[var(--accent-primary)]">{c.poin}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEntityEdit(c.id, c.nama, c.telepon, c.alamat, c.kategori)} className="text-[var(--accent-primary)]"><Edit3 className="h-3.5 w-3.5" /></button>
                      {c.nama !== 'Umum' && <button onClick={async () => { if (await confirm({ title: 'Hapus Pelanggan', message: `Hapus ${c.nama}?`, danger: true })) { deleteCustomer(c.id); toast('Pelanggan dihapus'); } }} className="text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {sub === 'sales' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr><th className="px-4 py-3">Kode</th><th className="px-4 py-3">Nama Sales</th><th className="px-4 py-3">Telepon</th><th className="px-4 py-3 text-center">Komisi %</th><th className="px-4 py-3 text-center">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {salesPeople.map((sp) => (
                <tr key={sp.id}>
                  <td className="font-mono-tabular px-4 py-2.5">{sp.kode}</td>
                  <td className="px-4 py-2.5 font-semibold">{sp.nama}</td>
                  <td className="px-4 py-2.5">{sp.telepon}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-center">{sp.komisiPersen}%</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEntityEdit(sp.id, sp.nama, sp.telepon, '', String(sp.komisiPersen))} className="text-[var(--accent-primary)]"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button onClick={async () => { if (await confirm({ title: 'Hapus Sales', message: `Hapus ${sp.nama}?`, danger: true })) { deleteSalesPerson(sp.id); toast('Sales dihapus'); } }} className="text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {sub === 'karyawan' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr><th className="px-4 py-3">Username</th><th className="px-4 py-3">Nama</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">PIN</th><th className="px-4 py-3 text-center">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {employees.map((e) => (
                <tr key={e.id}>
                  <td className="font-mono-tabular px-4 py-2.5 font-semibold">{e.username}</td>
                  <td className="px-4 py-2.5">{e.nama}</td>
                  <td className="px-4 py-2.5">{e.role}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-[var(--text-secondary)]">&bull;&bull;&bull;&bull;&bull;&bull;</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openEntityEdit(e.id, e.nama, '', '', e.role)} className="text-[var(--accent-primary)]"><Edit3 className="h-3.5 w-3.5" /></button>
                      {e.username !== 'Master' && <button onClick={async () => { if (await confirm({ title: 'Hapus Karyawan', message: `Hapus ${e.nama}?`, danger: true })) { deleteEmployee(e.id); toast('Karyawan dihapus'); } }} className="text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Product Modal */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowProdModal(false)}>
          <form onSubmit={handleSaveProduct} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">{editingProd ? 'Edit Barang' : 'Tambah Barang Baru'}</h3>
              <button type="button" onClick={() => setShowProdModal(false)}><X className="h-5 w-5" /></button>
            </div>

            {!editingProd && (
              <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode('satuan')}
                  className={`rounded-lg py-2 font-semibold transition ${
                    inputMode === 'satuan'
                      ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Input Satuan (Eceran)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('dus');
                    applyBulkCalc(bulkForm, pForm.persenUntung || '20');
                  }}
                  className={`rounded-lg py-2 font-semibold transition ${
                    inputMode === 'dus'
                      ? 'bg-[var(--accent-primary)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Input Beli Per Dus / Grosir (Cepat)
                </button>
              </div>
            )}

            {!editingProd && inputMode === 'dus' && (() => {
              const isi = Math.max(2, Number(bulkForm.isi) || 1);
              const qtyKem = Math.max(0, Number(bulkForm.qtyKemasan) || 0);
              const beliKem = Number(bulkForm.hargaBeliKemasan) || 0;
              const baseLabel = (pForm.satuan || 'PCS').toUpperCase();
              return (
                <div className="mb-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4 text-xs">
                  <div className="mb-2.5 font-bold text-[var(--accent-primary)]">
                    Kalkulator Beli Per {bulkForm.kemasan} (Otomatis Hitung Stok &amp; Modal/{baseLabel})
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">Kemasan</label>
                      <select
                        value={bulkForm.kemasan}
                        onChange={(e) => applyBulkCalc({ ...bulkForm, kemasan: e.target.value })}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-semibold"
                      >
                        {['DUS', 'PAK', 'RENCENG', 'BAL', 'LUSIN', 'SLOP', 'KARUNG'].map((k) => (
                          <option key={k} value={k}>{k}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">Isi ({baseLabel})</label>
                      <input
                        type="number"
                        min={2}
                        value={bulkForm.isi}
                        onChange={(e) => applyBulkCalc({ ...bulkForm, isi: e.target.value })}
                        className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-center font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">Beli ({bulkForm.kemasan})</label>
                      <input
                        type="number"
                        min={0}
                        value={bulkForm.qtyKemasan}
                        onChange={(e) => applyBulkCalc({ ...bulkForm, qtyKemasan: e.target.value })}
                        className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-center font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">Harga Beli / {bulkForm.kemasan}</label>
                      <MoneyInput
                        value={bulkForm.hargaBeliKemasan}
                        onValueChange={(raw) => applyBulkCalc({ ...bulkForm, hargaBeliKemasan: raw })}
                        placeholder="mis: 108.000"
                        className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">Jual / {bulkForm.kemasan}</label>
                      <MoneyInput
                        value={bulkForm.hargaJualKemasan}
                        onValueChange={(raw) => applyBulkCalc({ ...bulkForm, hargaJualKemasan: raw })}
                        placeholder="Otomatis +10%"
                        className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-bold"
                      />
                    </div>
                  </div>
                  <div className="font-mono-tabular mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-[var(--text-primary)]">
                    <span>
                      Stok: {qtyKem} {bulkForm.kemasan} &times; {isi} = <strong className="text-[var(--accent-primary)]">{qtyKem * isi} {baseLabel}</strong>
                    </span>
                    {beliKem > 0 && (
                      <>
                        <span>Modal/{baseLabel}: <strong>{formatRp(Math.round(beliKem / isi))}</strong></span>
                        <span>Total Belanja: <strong>{formatRp(beliKem * qtyKem)}</strong></span>
                      </>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Kode / Barcode *</label>
                  <input ref={kodeInputRef} required value={pForm.kode} onChange={(e) => setPForm({ ...pForm, kode: e.target.value })} className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                </div>
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Nama Barang *</label>
                  <input required value={pForm.nama} onChange={(e) => setPForm({ ...pForm, nama: e.target.value })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Kategori</label>
                    <div className="flex gap-1.5">
                      <select
                        value={pForm.kategori}
                        onChange={(e) => setPForm({ ...pForm, kategori: e.target.value })}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-[var(--accent-primary)]"
                      >
                        {allCategories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setNewCatName('');
                          setShowCatModal(true);
                        }}
                        title="Tambah / Hapus Kategori"
                        className="ui-btn flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Satuan</label>
                    <input value={pForm.satuan} onChange={(e) => setPForm({ ...pForm, satuan: e.target.value })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Harga Beli (HPP)</label>
                  <MoneyInput
                    value={pForm.hargaBeli}
                    onValueChange={(raw) => {
                      const beli = Number(raw) || 0;
                      const pct = Number(pForm.persenUntung) || 0;
                      const jual = pct > 0 ? Math.round(beli * (1 + pct / 100)) : Number(pForm.hargaJual) || 0;
                      setPForm({ ...pForm, hargaBeli: raw, hargaJual: jual ? String(jual) : '' });
                    }}
                    placeholder="0"
                    className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="mb-1 block text-[var(--text-secondary)]">Harga Jual *</label>
                    <MoneyInput
                      required
                      value={pForm.hargaJual}
                      onValueChange={(raw) => {
                        const jual = Number(raw) || 0;
                        const beli = Number(pForm.hargaBeli) || 0;
                        const pct = beli > 0 ? Math.round(((jual - beli) / beli) * 100) : 0;
                        setPForm({ ...pForm, hargaJual: raw, persenUntung: String(pct) });
                      }}
                      placeholder="0"
                      className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">% Untung</label>
                    <input
                      type="number"
                      value={pForm.persenUntung}
                      onChange={(e) => {
                        const pct = Number(e.target.value) || 0;
                        const beli = Number(pForm.hargaBeli) || 0;
                        setPForm({ ...pForm, persenUntung: e.target.value, hargaJual: String(Math.round(beli * (1 + pct / 100))) });
                      }}
                      className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Harga Grosir (Rp)</label>
                    <MoneyInput
                      value={pForm.hargaGrosir}
                      onValueChange={(raw) => setPForm({ ...pForm, hargaGrosir: raw })}
                      placeholder="Opsional"
                      className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Min Qty Grosir</label>
                    <input type="number" value={pForm.minQtyGrosir} onChange={(e) => setPForm({ ...pForm, minQtyGrosir: e.target.value })} placeholder="contoh: 5" className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Suplier</label>
                  <select value={pForm.suplier} onChange={(e) => setPForm({ ...pForm, suplier: e.target.value })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                    <option value="">- Pilih Suplier -</option>
                    {suppliers.map((s) => <option key={s.id} value={s.nama}>{s.nama}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Stok</label>
                    <input type="number" step="any" value={pForm.stok} onChange={(e) => setPForm({ ...pForm, stok: e.target.value })} className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Stok Min</label>
                    <input type="number" value={pForm.stokMin} onChange={(e) => setPForm({ ...pForm, stokMin: e.target.value })} className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Diskon %</label>
                    <input type="number" value={pForm.diskonPersen} onChange={(e) => setPForm({ ...pForm, diskonPersen: e.target.value })} className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Lokasi / Rak</label>
                    <input value={pForm.lokasi} onChange={(e) => setPForm({ ...pForm, lokasi: e.target.value })} placeholder="Rak A-1" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[var(--text-secondary)]">Expired</label>
                    <input type="date" value={pForm.expired} onChange={(e) => setPForm({ ...pForm, expired: e.target.value })} className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                  </div>
                </div>
              </div>
            </div>
            <ProductUnitEditor
              baseUnitName={pForm.satuan}
              baseBuyPrice={Number(pForm.hargaBeli) || 0}
              baseSellPrice={Number(pForm.hargaJual) || 0}
              units={pUnits}
              onChange={setPUnits}
            />
            <div className="mt-5 flex flex-wrap gap-2">
              {!editingProd && (
                <button
                  type="button"
                  onClick={() => saveProductInternal(true)}
                  className="ui-btn flex-1 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] py-3 text-sm font-bold text-[var(--accent-primary)] hover:opacity-90"
                >
                  Simpan &amp; Tambah Lagi
                </button>
              )}
              <button type="submit" className="btn-primary flex-1 rounded-xl py-3 text-sm font-bold">
                {editingProd ? 'Simpan Perubahan' : 'Simpan & Tutup'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Categories Modal */}
      {showCatModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowCatModal(false)}
        >
          <div
            className="surface-card animate-modal-enter w-full max-w-sm rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">Kelola Kategori Barang</h3>
              <button type="button" onClick={() => setShowCatModal(false)}>
                <X className="h-4 w-4 text-[var(--text-secondary)]" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newCatName.trim().toUpperCase();
                if (!clean) return;
                addCategory(clean);
                setPForm((f) => ({ ...f, kategori: clean }));
                setNewCatName('');
                soundSuccess();
                toast(`Kategori "${clean}" ditambahkan`);
              }}
              className="mb-3 flex gap-2"
            >
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori baru..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs outline-none focus:border-[var(--accent-primary)]"
                autoFocus
              />
              <button type="submit" className="btn-primary shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold">
                + Tambah
              </button>
            </form>

            <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {allCategories.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPForm((f) => ({ ...f, kategori: cat }));
                      setShowCatModal(false);
                    }}
                    className="flex-1 text-left font-semibold hover:text-[var(--accent-primary)]"
                  >
                    {cat}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteCategory(cat);
                      toast(`Kategori "${cat}" dihapus`, 'info');
                    }}
                    title={`Hapus ${cat}`}
                    className="ml-2 rounded-lg p-1 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Entity Modal */}
      {showEntityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowEntityModal(false)}>
          <form onSubmit={handleSaveEntity} className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 text-lg font-bold capitalize">{editingEntityId ? 'Edit' : 'Tambah'} {sub}</h3>
            <div className="space-y-3 text-sm">
              <input required value={eForm.nama} onChange={(e) => setEForm({ ...eForm, nama: e.target.value })} placeholder="Nama Lengkap" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" />
              <input value={eForm.telepon} onChange={(e) => setEForm({ ...eForm, telepon: e.target.value })} placeholder={sub === 'karyawan' ? (editingEntityId ? 'PIN baru (kosongkan jika tidak ubah)' : 'PIN 6-digit') : 'No. Telepon'} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" />
              {sub !== 'sales' && sub !== 'karyawan' && (
                <input value={eForm.alamat} onChange={(e) => setEForm({ ...eForm, alamat: e.target.value })} placeholder="Alamat" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" />
              )}
              <input value={eForm.extra} onChange={(e) => setEForm({ ...eForm, extra: e.target.value })} placeholder={sub === 'sales' ? 'Komisi %' : sub === 'karyawan' ? 'Role (Kasir/Supervisor/Master)' : sub === 'pelanggan' ? 'Kategori (Member/Reseller)' : 'Keterangan'} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" />
            </div>
            <button type="submit" className="mt-4 w-full rounded-xl bg-[var(--accent-primary)] py-3 font-bold text-white">Simpan</button>
          </form>
        </div>
      )}
    </div>
  );
};
