import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Eye,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { addDaysIso, formatRp, soundSuccess, todayIso } from '../lib/format';
import { printSaleReceipt } from '../lib/receipt';
import { exportStyledExcel, getDatePresetRange } from '../lib/excel';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from '../components/UiFeedback';
import { MoneyInput } from '../components/MoneyInput';
import type { PayType, Purchase, PurchaseItem, Sale } from '../types/pos';

type SubTab = 'penjualan' | 'pembelian' | 'hutang' | 'piutang' | 'biaya' | 'cashflow';

interface TransactionsPageProps {
  initialSub?: string;
  onOpenCashier: () => void;
}

export const TransactionsPage: React.FC<TransactionsPageProps> = ({ initialSub, onOpenCashier }) => {
  const {
    settings,
    categories: storeCategories,
    sales,
    purchases,
    expenses,
    cashflows,
    products,
    suppliers,
    addProduct,
    returnSale,
    deleteSale,
    setLastPrintedSale,
    createPurchase,
    returnPurchase,
    deletePurchase,
    payHutang,
    payPiutang,
    addExpense,
    deleteExpense,
    addCashflow,
  } = useAppStore();
  const { toast, confirm, prompt, requireSupervisorPin } = useUiStore();

  const [sub, setSub] = useState<SubTab>((initialSub as SubTab) || 'penjualan');
  const [fromDate, setFromDate] = useState('2025-01-01');
  const [toDate, setToDate] = useState(() => todayIso());
  const [search, setSearch] = useState('');

  const [detailSale, setDetailSale] = useState<Sale | null>(null);
  const [detailPurchase, setDetailPurchase] = useState<Purchase | null>(null);

  const [showAddPurchase, setShowAddPurchase] = useState(false);
  const [purSupplier, setPurSupplier] = useState(suppliers[0]?.nama || '');
  const [purType, setPurType] = useState<PayType>('Tunai');
  const [purNhari, setPurNhari] = useState(14);
  const [purDiskon, setPurDiskon] = useState('0');
  const [purOngkir, setPurOngkir] = useState('0');
  const [purItems, setPurItems] = useState<PurchaseItem[]>([]);
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [purQty, setPurQty] = useState('10');
  const [purBuyPrice, setPurBuyPrice] = useState(String(products[0]?.hargaBeli || 0));

  // Quick-add product inside Tambah Pembelian modal
  const [showQuickProd, setShowQuickProd] = useState(false);
  const [qpForm, setQpForm] = useState({
    kode: '',
    nama: '',
    kategori: 'LAINNYA',
    satuan: 'PCS',
    hargaBeli: '',
    hargaJual: '',
  });

  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expKat, setExpKat] = useState('Listrik & Air');
  const [expTotal, setExpTotal] = useState('');
  const [expKet, setExpKet] = useState('');

  const [showAddCash, setShowAddCash] = useState(false);
  const [cfJenis, setCfJenis] = useState<'Masuk' | 'Keluar'>('Masuk');
  const [cfKat, setCfKat] = useState('Modal Tambahan');
  const [cfAmt, setCfAmt] = useState('');
  const [cfKet, setCfKet] = useState('');

  const today = todayIso();
  const inRange = (tgl: string) => tgl >= fromDate && tgl <= toDate;

  const filteredSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          inRange(s.tanggal) &&
          (s.faktur.toLowerCase().includes(search.toLowerCase()) ||
            s.pelanggan.toLowerCase().includes(search.toLowerCase()))
      ),
    [sales, fromDate, toDate, search]
  );

  const filteredPurchases = useMemo(
    () =>
      purchases.filter(
        (p) =>
          inRange(p.tanggal) &&
          (p.faktur.toLowerCase().includes(search.toLowerCase()) ||
            p.suplier.toLowerCase().includes(search.toLowerCase()))
      ),
    [purchases, fromDate, toDate, search]
  );

  const filteredHutang = useMemo(
    () => purchases.filter((p) => p.jenisBayar === 'Kredit' && p.status !== 'Retur'),
    [purchases]
  );

  const filteredPiutang = useMemo(
    () => sales.filter((s) => s.jenisBayar === 'Kredit' && s.status !== 'Retur'),
    [sales]
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          inRange(e.tanggal) &&
          (e.kategori.toLowerCase().includes(search.toLowerCase()) ||
            e.keterangan.toLowerCase().includes(search.toLowerCase()))
      ),
    [expenses, fromDate, toDate, search]
  );

  const filteredCashflow = useMemo(
    () =>
      cashflows.filter(
        (c) =>
          inRange(c.tanggal) &&
          (c.faktur.toLowerCase().includes(search.toLowerCase()) ||
            c.kategori.toLowerCase().includes(search.toLowerCase()) ||
            c.keterangan.toLowerCase().includes(search.toLowerCase()))
      ),
    [cashflows, fromDate, toDate, search]
  );

  const totalCashIn = filteredCashflow.reduce((a, b) => a + b.pemasukan, 0);
  const totalCashOut = filteredCashflow.reduce((a, b) => a + b.pengeluaran, 0);

  const dueBadge = (jatuhTempo: string, status: string) => {
    if (status === 'Lunas') return null;
    if (jatuhTempo < today)
      return <span className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">OVERDUE</span>;
    if (jatuhTempo === today)
      return <span className="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">JATUH TEMPO</span>;
    return null;
  };

  const handleExportCurrent = async () => {
    const base = { storeName: settings.namaToko, period: `${fromDate} s/d ${toDate}` };
    if (sub === 'penjualan') {
      await exportStyledExcel({
        ...base,
        filename: `Transaksi_Penjualan_${todayIso()}.xlsx`,
        reportTitle: 'Data Transaksi Penjualan',
        columns: [
          { header: 'Faktur', key: 'faktur', minWidth: 18 },
          { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
          { header: 'Waktu', key: 'waktu', align: 'center', minWidth: 8 },
          { header: 'Jenis', key: 'jenis', align: 'center', minWidth: 10 },
          { header: 'Metode', key: 'metode', align: 'center', minWidth: 10 },
          { header: 'Pelanggan', key: 'pelanggan', minWidth: 18 },
          { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
          { header: 'Status', key: 'status', align: 'center', minWidth: 12 },
          { header: 'Operator', key: 'operator', minWidth: 16 },
        ],
        rows: filteredSales.map((s) => ({
          faktur: s.faktur,
          tanggal: s.tanggal,
          waktu: s.waktu,
          jenis: s.jenisBayar,
          metode: s.metodeBayar,
          pelanggan: s.pelanggan,
          total: s.total,
          status: s.status,
          operator: s.operator,
        })),
        totals: {
          faktur: `TOTAL (${filteredSales.length} Struk)`,
          total: filteredSales.reduce((a, b) => a + b.total, 0),
        },
      });
    } else if (sub === 'pembelian') {
      await exportStyledExcel({
        ...base,
        filename: `Transaksi_Pembelian_${todayIso()}.xlsx`,
        reportTitle: 'Data Transaksi Pembelian',
        columns: [
          { header: 'Faktur', key: 'faktur', minWidth: 18 },
          { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
          { header: 'Suplier', key: 'suplier', minWidth: 22 },
          { header: 'Jenis', key: 'jenis', align: 'center', minWidth: 10 },
          { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
          { header: 'Status', key: 'status', align: 'center', minWidth: 12 },
          { header: 'Operator', key: 'operator', minWidth: 16 },
        ],
        rows: filteredPurchases.map((p) => ({
          faktur: p.faktur,
          tanggal: p.tanggal,
          suplier: p.suplier,
          jenis: p.jenisBayar,
          total: p.total,
          status: p.status,
          operator: p.operator,
        })),
        totals: {
          faktur: `TOTAL (${filteredPurchases.length} Faktur)`,
          total: filteredPurchases.reduce((a, b) => a + b.total, 0),
        },
      });
    } else if (sub === 'hutang') {
      const tot = filteredHutang.reduce((a, h) => a + h.total, 0);
      const paid = filteredHutang.reduce((a, h) => a + h.terbayar, 0);
      await exportStyledExcel({
        ...base,
        filename: `Data_Hutang_${todayIso()}.xlsx`,
        reportTitle: 'Data Hutang Suplier',
        columns: [
          { header: 'Faktur', key: 'faktur', minWidth: 18 },
          { header: 'Suplier', key: 'suplier', minWidth: 22 },
          { header: 'Jatuh Tempo', key: 'jt', align: 'center', minWidth: 13 },
          { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
          { header: 'Terbayar', key: 'terbayar', type: 'currency', minWidth: 16 },
          { header: 'Sisa', key: 'sisa', type: 'currency', minWidth: 16 },
          { header: 'Status', key: 'status', align: 'center', minWidth: 12 },
        ],
        rows: filteredHutang.map((h) => ({
          faktur: h.faktur,
          suplier: h.suplier,
          jt: h.jatuhTempo,
          total: h.total,
          terbayar: h.terbayar,
          sisa: h.total - h.terbayar,
          status: h.status,
        })),
        totals: { faktur: `TOTAL (${filteredHutang.length})`, total: tot, terbayar: paid, sisa: tot - paid },
      });
    } else if (sub === 'piutang') {
      const tot = filteredPiutang.reduce((a, p) => a + p.total, 0);
      const paid = filteredPiutang.reduce((a, p) => a + p.terbayar, 0);
      await exportStyledExcel({
        ...base,
        filename: `Data_Piutang_${todayIso()}.xlsx`,
        reportTitle: 'Data Piutang Pelanggan',
        columns: [
          { header: 'Faktur', key: 'faktur', minWidth: 18 },
          { header: 'Pelanggan', key: 'pelanggan', minWidth: 22 },
          { header: 'Jatuh Tempo', key: 'jt', align: 'center', minWidth: 13 },
          { header: 'Total', key: 'total', type: 'currency', minWidth: 16 },
          { header: 'Terbayar', key: 'terbayar', type: 'currency', minWidth: 16 },
          { header: 'Sisa', key: 'sisa', type: 'currency', minWidth: 16 },
          { header: 'Status', key: 'status', align: 'center', minWidth: 12 },
        ],
        rows: filteredPiutang.map((p) => ({
          faktur: p.faktur,
          pelanggan: p.pelanggan,
          jt: p.jatuhTempo,
          total: p.total,
          terbayar: p.terbayar,
          sisa: p.total - p.terbayar,
          status: p.status,
        })),
        totals: { faktur: `TOTAL (${filteredPiutang.length})`, total: tot, terbayar: paid, sisa: tot - paid },
      });
    } else if (sub === 'biaya') {
      await exportStyledExcel({
        ...base,
        filename: `Data_Biaya_${todayIso()}.xlsx`,
        reportTitle: 'Data Biaya Operasional',
        columns: [
          { header: 'Faktur', key: 'faktur', minWidth: 18 },
          { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
          { header: 'Kategori', key: 'kategori', minWidth: 18 },
          { header: 'Keterangan', key: 'ket', minWidth: 24 },
          { header: 'Nominal', key: 'total', type: 'currency', minWidth: 16 },
        ],
        rows: filteredExpenses.map((e) => ({
          faktur: e.faktur,
          tanggal: e.tanggal,
          kategori: e.kategori,
          ket: e.keterangan,
          total: e.total,
        })),
        totals: {
          faktur: `TOTAL (${filteredExpenses.length})`,
          total: filteredExpenses.reduce((a, b) => a + b.total, 0),
        },
      });
    } else if (sub === 'cashflow') {
      await exportStyledExcel({
        ...base,
        filename: `Data_Cashflow_${todayIso()}.xlsx`,
        reportTitle: 'Data Arus Kas (Cashflow)',
        columns: [
          { header: 'Faktur', key: 'faktur', minWidth: 18 },
          { header: 'Tanggal', key: 'tanggal', align: 'center', minWidth: 12 },
          { header: 'Jenis', key: 'jenis', align: 'center', minWidth: 10 },
          { header: 'Kategori', key: 'kategori', minWidth: 20 },
          { header: 'Pemasukan', key: 'masuk', type: 'currency', minWidth: 16 },
          { header: 'Pengeluaran', key: 'keluar', type: 'currency', minWidth: 16 },
          { header: 'Keterangan', key: 'ket', minWidth: 24 },
        ],
        rows: filteredCashflow.map((c) => ({
          faktur: c.faktur,
          tanggal: c.tanggal,
          jenis: c.jenis,
          kategori: c.kategori,
          masuk: c.pemasukan,
          keluar: c.pengeluaran,
          ket: c.keterangan,
        })),
        totals: {
          faktur: `TOTAL (${filteredCashflow.length})`,
          masuk: totalCashIn,
          keluar: totalCashOut,
          ket: `Saldo: ${formatRp(totalCashIn - totalCashOut)}`,
        },
      });
    }
    toast('Excel (.xlsx) berhasil diunduh!');
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="tab-rail flex flex-wrap gap-1">
          {[
            { id: 'pembelian', label: 'Pembelian', icon: ArrowDownLeft },
            { id: 'penjualan', label: 'Penjualan', icon: ArrowUpRight },
            { id: 'hutang', label: 'Hutang', icon: Wallet },
            { id: 'piutang', label: 'Piutang', icon: Banknote },
            { id: 'biaya', label: 'Biaya', icon: Wallet },
            { id: 'cashflow', label: 'Cashflow', icon: Banknote },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSub(t.id as SubTab)}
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
          <div className="flex overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: 'month', label: 'Bulan Ini' },
              { id: 'all', label: 'Semua' },
            ].map((pr) => (
              <button
                key={pr.id}
                onClick={() => {
                  const r = getDatePresetRange(pr.id as 'today' | '7d' | 'month' | 'all');
                  setFromDate(r.from);
                  setToDate(r.to);
                }}
                className="px-2.5 py-2 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                {pr.label}
              </button>
            ))}
          </div>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="font-mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2" />
          <span className="text-[var(--text-secondary)]">s/d</span>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="font-mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2" />
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari faktur / nama..." className="w-36 bg-transparent outline-none" />
          </div>
          <button onClick={handleExportCurrent} className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-500">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
          </button>
          {sub === 'penjualan' && (
            <button onClick={onOpenCashier} className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> Tambah Penjualan
            </button>
          )}
          {sub === 'pembelian' && (
            <button onClick={() => setShowAddPurchase(true)} className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> Tambah Pembelian
            </button>
          )}
          {sub === 'biaya' && (
            <button onClick={() => setShowAddExpense(true)} className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> Tambah Biaya
            </button>
          )}
          {sub === 'cashflow' && (
            <button onClick={() => setShowAddCash(true)} className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> Catat Kas
            </button>
          )}
        </div>
      </div>

      {sub === 'cashflow' && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="text-xs text-[var(--text-secondary)]">Pemasukan Kas</div>
            <div className="font-mono-tabular text-lg font-bold text-emerald-400">{formatRp(totalCashIn)}</div>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="text-xs text-[var(--text-secondary)]">Pengeluaran Kas</div>
            <div className="font-mono-tabular text-lg font-bold text-rose-400">{formatRp(totalCashOut)}</div>
          </div>
          <div className="surface-card rounded-xl p-3.5">
            <div className="text-xs text-[var(--text-secondary)]">Selisih (Saldo)</div>
            <div className="font-mono-tabular text-lg font-bold text-[var(--accent-primary)]">{formatRp(totalCashIn - totalCashOut)}</div>
          </div>
        </div>
      )}

      <div className="surface-card flex-1 overflow-auto">
        {sub === 'penjualan' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Faktur</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredSales.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--bg-elevated)]/50">
                  <td className="font-mono-tabular px-4 py-2.5 font-semibold">{s.faktur}</td>
                  <td className="font-mono-tabular px-4 py-2.5">{s.tanggal} {s.waktu}</td>
                  <td className="px-4 py-2.5">{s.jenisBayar} ({s.metodeBayar})</td>
                  <td className="px-4 py-2.5">{s.pelanggan}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-bold">{formatRp(s.total)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.status === 'Lunas' ? 'bg-emerald-500/15 text-emerald-400' : s.status === 'Retur' ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'}`}>
                      {s.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-1.5">
                      <button onClick={() => setDetailSale(s)} title="Detail" className="rounded p-1 hover:bg-[var(--bg-elevated)]"><Eye className="h-3.5 w-3.5" /></button>
                      <button
                        onClick={() => {
                          setLastPrintedSale(s);
                          void printSaleReceipt(s, settings)
                            .then((res) => {
                              if (res.mode === 'silent') {
                                toast(`Struk dicetak otomatis ke ${res.printer || 'Default Printer'}`, 'info');
                              }
                            })
                            .catch((err) => toast(`Gagal cetak otomatis: ${String(err)}`, 'error'));
                        }}
                        title="Cetak"
                        className="rounded p-1 hover:bg-[var(--bg-elevated)]"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                      {s.status !== 'Retur' && (
                        <button
                          onClick={async () => {
                            if (await requireSupervisorPin(`Retur faktur ${s.faktur}`)) {
                              returnSale(s.id);
                              toast(`Faktur ${s.faktur} diretur & stok dikembalikan`);
                            }
                          }}
                          title="Retur (Butuh PIN Supervisor)"
                          className="rounded p-1 text-amber-400 hover:bg-amber-500/10"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={async () => {
                          if (await requireSupervisorPin(`Hapus faktur ${s.faktur}`)) {
                            deleteSale(s.id);
                            toast(`Faktur ${s.faktur} dihapus`);
                          }
                        }}
                        title="Hapus (Butuh PIN Supervisor)"
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/10"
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

        {sub === 'pembelian' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Faktur</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Suplier</th>
                <th className="px-4 py-3">Tunai/Kredit</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredPurchases.map((p) => (
                <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/50">
                  <td className="font-mono-tabular px-4 py-2.5 font-semibold">{p.faktur}</td>
                  <td className="font-mono-tabular px-4 py-2.5">{p.tanggal} {p.waktu}</td>
                  <td className="px-4 py-2.5 font-medium">{p.suplier}</td>
                  <td className="px-4 py-2.5">{p.jenisBayar}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-bold">{formatRp(p.total)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.status === 'Lunas' ? 'bg-emerald-500/15 text-emerald-400' : p.status === 'Retur' ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => setDetailPurchase(p)} title="Detail" className="rounded p-1 hover:bg-[var(--bg-elevated)]"><Eye className="h-3.5 w-3.5" /></button>
                      {p.status !== 'Retur' && (
                        <button onClick={async () => { if (await confirm({ title: 'Retur Pembelian', message: `Retur ${p.faktur}?`, danger: true })) { returnPurchase(p.id); toast('Pembelian diretur'); } }} className="text-amber-400">Retur</button>
                      )}
                      <button onClick={async () => { if (await confirm({ title: 'Hapus Pembelian', message: `Hapus ${p.faktur}?`, danger: true })) { deletePurchase(p.id); toast('Pembelian dihapus'); } }} className="text-rose-400">Hapus</button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPurchases.length === 0 && (
                <tr><td colSpan={7} className="py-12 text-center text-[var(--text-secondary)]">Belum ada data pembelian.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {sub === 'hutang' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Faktur</th>
                <th className="px-4 py-3">Suplier</th>
                <th className="px-4 py-3">Jatuh Tempo</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Terbayar</th>
                <th className="px-4 py-3 text-right">Sisa</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredHutang.map((h) => {
                const sisa = h.total - h.terbayar;
                return (
                  <tr key={h.id}>
                    <td className="font-mono-tabular px-4 py-2.5 font-semibold">{h.faktur}</td>
                    <td className="px-4 py-2.5">{h.suplier}</td>
                    <td className="font-mono-tabular px-4 py-2.5">
                      {h.jatuhTempo}
                      {dueBadge(h.jatuhTempo, h.status)}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right">{formatRp(h.total)}</td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-emerald-400">{formatRp(h.terbayar)}</td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right font-bold text-rose-400">{formatRp(sisa)}</td>
                    <td className="px-4 py-2.5 text-center">
                      {sisa > 0 ? (
                        <button
                          onClick={async () => {
                            const val = await prompt({ title: `Bayar Hutang ${h.faktur}`, label: `Sisa: ${formatRp(sisa)}`, defaultValue: String(sisa), type: 'number' });
                            const amt = Number(val || 0);
                            if (amt > 0) {
                              payHutang(h.id, amt);
                              soundSuccess();
                              toast(`Pembayaran hutang ${formatRp(amt)} dicatat`);
                            }
                          }}
                          className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-white"
                        >
                          Bayar
                        </button>
                      ) : (
                        <span className="font-semibold text-emerald-400">Lunas</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredHutang.length === 0 && (
                <tr><td colSpan={7} className="py-12 text-center text-[var(--text-secondary)]">Tidak ada data hutang kredit.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {sub === 'piutang' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-3">Faktur</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Jatuh Tempo</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Terbayar</th>
                <th className="px-4 py-3 text-right">Sisa</th>
                <th className="px-4 py-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredPiutang.map((p) => {
                const sisa = p.total - p.terbayar;
                return (
                  <tr key={p.id}>
                    <td className="font-mono-tabular px-4 py-2.5 font-semibold">{p.faktur}</td>
                    <td className="px-4 py-2.5">{p.pelanggan}</td>
                    <td className="font-mono-tabular px-4 py-2.5">
                      {p.jatuhTempo}
                      {dueBadge(p.jatuhTempo, p.status)}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right">{formatRp(p.total)}</td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-emerald-400">{formatRp(p.terbayar)}</td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right font-bold text-amber-400">{formatRp(sisa)}</td>
                    <td className="px-4 py-2.5 text-center">
                      {sisa > 0 ? (
                        <button
                          onClick={async () => {
                            const val = await prompt({ title: `Terima Piutang ${p.faktur}`, label: `Sisa: ${formatRp(sisa)}`, defaultValue: String(sisa), type: 'number' });
                            const amt = Number(val || 0);
                            if (amt > 0) {
                              payPiutang(p.id, amt);
                              soundSuccess();
                              toast(`Cicilan piutang ${formatRp(amt)} diterima`);
                            }
                          }}
                          className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-white"
                        >
                          Terima Bayar
                        </button>
                      ) : (
                        <span className="font-semibold text-emerald-400">Lunas</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredPiutang.length === 0 && (
                <tr><td colSpan={7} className="py-12 text-center text-[var(--text-secondary)]">Tidak ada data piutang kredit.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {sub === 'biaya' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr><th className="px-4 py-3">Faktur</th><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Kategori</th><th className="px-4 py-3">Keterangan</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-center">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredExpenses.map((e) => (
                <tr key={e.id}>
                  <td className="font-mono-tabular px-4 py-2.5 font-semibold">{e.faktur}</td>
                  <td className="font-mono-tabular px-4 py-2.5">{e.tanggal} {e.waktu}</td>
                  <td className="px-4 py-2.5">{e.kategori}</td>
                  <td className="px-4 py-2.5">{e.keterangan}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-bold text-rose-400">{formatRp(e.total)}</td>
                  <td className="px-4 py-2.5 text-center"><button onClick={() => deleteExpense(e.id)} className="text-rose-400">Hapus</button></td>
                </tr>
              ))}
              {filteredExpenses.length === 0 && (
                <tr><td colSpan={6} className="py-12 text-center text-[var(--text-secondary)]">Belum ada catatan biaya operasional.</td></tr>
              )}
            </tbody>
          </table>
        )}

        {sub === 'cashflow' && (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
              <tr><th className="px-4 py-3">Faktur</th><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Jenis</th><th className="px-4 py-3">Kategori</th><th className="px-4 py-3 text-right">Masuk</th><th className="px-4 py-3 text-right">Keluar</th><th className="px-4 py-3">Keterangan</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredCashflow.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono-tabular px-4 py-2.5 font-semibold">{c.faktur}</td>
                  <td className="font-mono-tabular px-4 py-2.5">{c.tanggal} {c.waktu}</td>
                  <td className="px-4 py-2.5">{c.jenis}</td>
                  <td className="px-4 py-2.5">{c.kategori}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-emerald-400">{c.pemasukan ? formatRp(c.pemasukan) : '-'}</td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-rose-400">{c.pengeluaran ? formatRp(c.pengeluaran) : '-'}</td>
                  <td className="px-4 py-2.5">{c.keterangan}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail Sale Modal */}
      {detailSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDetailSale(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold">Detail Faktur {detailSale.faktur}</h3>
              <button onClick={() => setDetailSale(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="mb-3 text-xs text-[var(--text-secondary)]">
              Pelanggan: {detailSale.pelanggan} • Kasir: {detailSale.operator} • {detailSale.tanggal} {detailSale.waktu}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] p-3 text-xs">
              {detailSale.items.map((i) => (
                <div key={i.productId} className="flex justify-between py-2">
                  <span>{i.nama} ({i.qty} {i.satuan} x {formatRp(i.hargaJual)})</span>
                  <span className="font-mono-tabular font-bold">{formatRp(i.total)}</span>
                </div>
              ))}
            </div>
            {detailSale.cicilan && detailSale.cicilan.length > 0 && (
              <div className="mt-3 rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
                <div className="mb-1 font-semibold">Riwayat Cicilan Piutang:</div>
                {detailSale.cicilan.map((c) => (
                  <div key={c.id} className="flex justify-between">
                    <span>{c.tanggal} {c.waktu} ({c.operator})</span>
                    <span className="font-mono-tabular text-emerald-400">{formatRp(c.nominal)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex justify-between font-bold">
              <span>Grand Total</span>
              <span className="font-mono-tabular">{formatRp(detailSale.total)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Detail Purchase Modal */}
      {detailPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDetailPurchase(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold">Detail Pembelian {detailPurchase.faktur}</h3>
              <button onClick={() => setDetailPurchase(null)}><X className="h-4 w-4" /></button>
            </div>
            <div className="mb-3 text-xs text-[var(--text-secondary)]">
              Suplier: {detailPurchase.suplier} • {detailPurchase.tanggal} {detailPurchase.waktu}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] p-3 text-xs">
              {detailPurchase.items.map((i, idx) => (
                <div key={idx} className="flex justify-between py-2">
                  <span>{i.nama} ({i.qty} {i.satuan} x {formatRp(i.hargaBeli)})</span>
                  <span className="font-mono-tabular font-bold">{formatRp(i.total)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between font-bold">
              <span>Total Akhir</span>
              <span className="font-mono-tabular">{formatRp(detailPurchase.total)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Add Purchase Modal */}
      {showAddPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowAddPurchase(false)}>
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Tambah Pembelian (Restok Suplier)</h3>
              <button onClick={() => setShowAddPurchase(false)}><X className="h-5 w-5" /></button>
            </div>
            <div className="mb-4 grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Suplier</label>
                <select value={purSupplier} onChange={(e) => setPurSupplier(e.target.value)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  {suppliers.map((s) => <option key={s.id} value={s.nama}>{s.nama}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Pembayaran</label>
                <select value={purType} onChange={(e) => setPurType(e.target.value as PayType)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                  <option value="Tunai">Tunai</option>
                  <option value="Kredit">Kredit / Hutang</option>
                </select>
              </div>
              {purType === 'Kredit' && (
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Jatuh Tempo (Hari)</label>
                  <input type="number" value={purNhari} onChange={(e) => setPurNhari(Number(e.target.value) || 7)} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
                </div>
              )}
            </div>

            <div className="mb-3 grid grid-cols-12 items-end gap-2 text-xs">
              <div className="col-span-6">
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[var(--text-secondary)]">Pilih Barang</label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextNum = String(products.length + 1).padStart(4, '0');
                      setQpForm({
                        kode: `BRG${nextNum}`,
                        nama: '',
                        kategori: storeCategories[0] || 'LAINNYA',
                        satuan: 'PCS',
                        hargaBeli: '',
                        hargaJual: '',
                      });
                      setShowQuickProd((v) => !v);
                    }}
                    className="font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    {showQuickProd ? 'Tutup Form Baru' : '+ Barang Baru'}
                  </button>
                </div>
                <select
                  value={selectedProdId}
                  onChange={(e) => {
                    setSelectedProdId(e.target.value);
                    const found = products.find((p) => p.id === e.target.value);
                    if (found) setPurBuyPrice(String(found.hargaBeli));
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                >
                  {products.map((p) => <option key={p.id} value={p.id}>{p.kode} - {p.nama}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-[var(--text-secondary)]">Qty</label>
                <input
                  type="number"
                  min={1}
                  value={purQty}
                  onChange={(e) => setPurQty(e.target.value)}
                  className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-center"
                  placeholder="Qty"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-[var(--text-secondary)]">Harga Beli</label>
                <MoneyInput
                  value={purBuyPrice}
                  onValueChange={(raw) => setPurBuyPrice(raw)}
                  className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2"
                  placeholder="0"
                />
              </div>
              <div className="col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    const p = products.find((x) => x.id === selectedProdId);
                    const qty = Math.max(1, Number(purQty) || 1);
                    const buy = Math.max(0, Number(purBuyPrice) || 0);
                    if (!p) return;
                    setPurItems((prev) => {
                      const existing = prev.find((i) => i.productId === p.id);
                      if (existing) {
                        const nextQty = existing.qty + qty;
                        return prev.map((i) =>
                          i.productId === p.id
                            ? { ...i, qty: nextQty, hargaBeli: buy, total: nextQty * buy }
                            : i
                        );
                      }
                      return [...prev, { productId: p.id, kode: p.kode, nama: p.nama, satuan: p.satuan, qty, hargaBeli: buy, total: qty * buy }];
                    });
                  }}
                  className="btn-primary w-full rounded-xl py-2 font-semibold"
                >
                  + Tambah
                </button>
              </div>
            </div>

            {/* Inline Quick-Add New Product */}
            {showQuickProd && (
              <div className="mb-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 text-xs">
                <div className="mb-2 font-bold text-[var(--accent-primary)]">Tambah Barang Baru Langsung</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                  <input
                    value={qpForm.kode}
                    onChange={(e) => setQpForm({ ...qpForm, kode: e.target.value })}
                    placeholder="Kode"
                    className="font-mono-tabular col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 sm:col-span-1"
                  />
                  <input
                    value={qpForm.nama}
                    onChange={(e) => setQpForm({ ...qpForm, nama: e.target.value })}
                    placeholder="Nama Barang *"
                    className="col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  />
                  <select
                    value={qpForm.kategori}
                    onChange={(e) => setQpForm({ ...qpForm, kategori: e.target.value })}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5"
                  >
                    {storeCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <MoneyInput
                    value={qpForm.hargaBeli}
                    onValueChange={(raw) => setQpForm({ ...qpForm, hargaBeli: raw })}
                    placeholder="Harga Beli"
                    className="font-mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  />
                  <MoneyInput
                    value={qpForm.hargaJual}
                    onValueChange={(raw) => setQpForm({ ...qpForm, hargaJual: raw })}
                    placeholder="Harga Jual"
                    className="font-mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    Stok awal diset 0 — akan otomatis bertambah sesuai Qty pembelian.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!qpForm.nama.trim()) {
                        toast('Nama barang wajib diisi!', 'error');
                        return;
                      }
                      const created = addProduct({
                        kode: qpForm.kode.trim() || `BRG${Date.now().toString().slice(-4)}`,
                        nama: qpForm.nama.trim(),
                        kategori: qpForm.kategori || 'LAINNYA',
                        satuan: qpForm.satuan || 'PCS',
                        hargaBeli: Number(qpForm.hargaBeli) || 0,
                        hargaJual: Number(qpForm.hargaJual) || 0,
                        stok: 0,
                        stokMin: 5,
                        diskonPersen: 0,
                        suplier: purSupplier,
                        lokasi: '',
                        expired: '',
                      });
                      setSelectedProdId(created.id);
                      setPurBuyPrice(String(created.hargaBeli));
                      setShowQuickProd(false);
                      soundSuccess();
                      toast(`Barang "${created.nama}" ditambahkan & terpilih!`);
                    }}
                    className="btn-primary rounded-lg px-3 py-1.5 font-semibold"
                  >
                    Simpan &amp; Pilih
                  </button>
                </div>
              </div>
            )}

            <div className="mb-3 max-h-48 divide-y divide-[var(--border-subtle)] overflow-auto rounded-xl border border-[var(--border-subtle)] px-3 py-1 text-xs">
              {purItems.map((pi, idx) => (
                <div key={`${pi.productId}-${idx}`} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{pi.nama}</div>
                    <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      {pi.qty} {pi.satuan} × {formatRp(pi.hargaBeli)}
                    </div>
                  </div>
                  <span className="font-mono-tabular font-bold">{formatRp(pi.total)}</span>
                  <button
                    type="button"
                    title="Hapus barang"
                    onClick={() => setPurItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {purItems.length === 0 && <div className="py-6 text-center text-[var(--text-secondary)]">Belum ada barang ditambahkan</div>}
            </div>

            <div className="mb-3 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Diskon Nota (Rp)</label>
                <MoneyInput value={purDiskon} onValueChange={(raw) => setPurDiskon(raw)} placeholder="0" className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Ongkos Kirim (Rp)</label>
                <MoneyInput value={purOngkir} onValueChange={(raw) => setPurOngkir(raw)} placeholder="0" className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
              </div>
            </div>

            {purItems.length > 0 && (() => {
              const subTotal = purItems.reduce((a, b) => a + b.total, 0);
              const disc = Number(purDiskon) || 0;
              const ong = Number(purOngkir) || 0;
              const grand = Math.max(0, subTotal - disc + ong);
              return (
                <div className="mb-4 space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Subtotal ({purItems.length} item)</span>
                    <span className="font-mono-tabular">{formatRp(subTotal)}</span>
                  </div>
                  {disc > 0 && (
                    <div className="flex justify-between text-rose-400">
                      <span>Diskon Nota</span>
                      <span className="font-mono-tabular">-{formatRp(disc)}</span>
                    </div>
                  )}
                  {ong > 0 && (
                    <div className="flex justify-between text-[var(--text-secondary)]">
                      <span>Ongkos Kirim</span>
                      <span className="font-mono-tabular">+{formatRp(ong)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1.5 text-sm font-bold">
                    <span>Total Pembelian</span>
                    <span className="font-mono-tabular text-[var(--accent-primary)]">{formatRp(grand)}</span>
                  </div>
                </div>
              );
            })()}

            <button
              disabled={purItems.length === 0}
              onClick={() => {
                const subTotal = purItems.reduce((a, b) => a + b.total, 0);
                const disc = Number(purDiskon) || 0;
                const ong = Number(purOngkir) || 0;
                const total = Math.max(0, subTotal - disc + ong);
                createPurchase({
                  jenisBayar: purType,
                  nhari: purType === 'Kredit' ? purNhari : 0,
                  jatuhTempo: purType === 'Kredit' ? addDaysIso(purNhari) : todayIso(),
                  suplier: purSupplier,
                  items: purItems,
                  diskonNominal: disc,
                  ongkir: ong,
                  total,
                  bayar: purType === 'Tunai' ? total : 0,
                  terbayar: purType === 'Tunai' ? total : 0,
                  status: purType === 'Kredit' ? 'Belum Lunas' : 'Lunas',
                });
                soundSuccess();
                toast('Pembelian disimpan & stok bertambah');
                setPurItems([]);
                setPurDiskon('0');
                setPurOngkir('0');
                setShowAddPurchase(false);
              }}
              className="btn-primary w-full rounded-xl py-3 text-sm font-bold disabled:opacity-40"
            >
              Simpan Pembelian &amp; Tambah Stok
            </button>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {showAddExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowAddExpense(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addExpense({ kategori: expKat, total: Number(expTotal) || 0, keterangan: expKet });
              soundSuccess();
              toast('Biaya dicatat');
              setExpTotal('');
              setExpKet('');
              setShowAddExpense(false);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-4 text-lg font-bold">Tambah Biaya Operasional</h3>
            <div className="space-y-3 text-sm">
              <input value={expKat} onChange={(e) => setExpKat(e.target.value)} placeholder="Kategori" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" required />
              <MoneyInput value={expTotal} onValueChange={(raw) => setExpTotal(raw)} placeholder="Nominal (Rp)" className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" required />
              <input value={expKet} onChange={(e) => setExpKet(e.target.value)} placeholder="Keterangan" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" />
            </div>
            <button type="submit" className="mt-4 w-full rounded-xl bg-[var(--accent-primary)] py-3 font-bold text-white">Simpan Biaya</button>
          </form>
        </div>
      )}

      {/* Add Cashflow Modal */}
      {showAddCash && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowAddCash(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addCashflow({ jenis: cfJenis, kategori: cfKat, amount: Number(cfAmt) || 0, keterangan: cfKet });
              soundSuccess();
              toast('Mutasi kas dicatat');
              setCfAmt('');
              setCfKet('');
              setShowAddCash(false);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-4 text-lg font-bold">Catat Kas Manual (Cashflow)</h3>
            <div className="space-y-3 text-sm">
              <select value={cfJenis} onChange={(e) => setCfJenis(e.target.value as 'Masuk' | 'Keluar')} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
                <option value="Masuk">Pemasukan Kas</option>
                <option value="Keluar">Pengeluaran Kas</option>
              </select>
              <input value={cfKat} onChange={(e) => setCfKat(e.target.value)} placeholder="Kategori" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" required />
              <MoneyInput value={cfAmt} onValueChange={(raw) => setCfAmt(raw)} placeholder="Nominal (Rp)" className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" required />
              <input value={cfKet} onChange={(e) => setCfKet(e.target.value)} placeholder="Keterangan" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5" />
            </div>
            <button type="submit" className="mt-4 w-full rounded-xl bg-[var(--accent-primary)] py-3 font-bold text-white">Simpan Kas</button>
          </form>
        </div>
      )}
    </div>
  );
};
