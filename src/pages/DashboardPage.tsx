import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calculator,
  CalendarClock,
  CreditCard,
  DollarSign,
  Package,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatRp, todayIso } from '../lib/format';
import { getSaleNetHpp, getSaleNetTotal, getSaleReturnedAmount } from '../lib/pricing';
import { useAppStore } from '../store/useAppStore';
import { PriceCheckCard } from '../components/PriceCheckCard';

interface DashboardPageProps {
  onNavigate: (tab: 'dashboard' | 'cashier' | 'transactions' | 'master' | 'reports' | 'settings', sub?: string) => void;
  onOpenClosing?: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate, onOpenClosing }) => {
  const { sales, purchases, products, cashflows, settings } = useAppStore();
  const today = todayIso();

  const stats = useMemo(() => {
    const todaySales = sales.filter((s) => s.tanggal === today && s.status !== 'Retur');
    const omzetHariIni = todaySales.reduce((a, b) => a + getSaleNetTotal(b), 0);
    const hppHariIni = todaySales.reduce((a, s) => a + getSaleNetHpp(s), 0);
    const labaKotor = omzetHariIni - hppHariIni;

    const totalPiutang = sales
      .filter((s) => s.jenisBayar === 'Kredit' && s.status !== 'Retur')
      .reduce((a, b) => a + Math.max(0, getSaleNetTotal(b) - b.terbayar), 0);

    const totalHutang = purchases
      .filter((p) => p.status === 'Belum Lunas')
      .reduce((a, b) => a + (b.total - b.terbayar), 0);

    const saldoKas = cashflows.reduce((a, c) => a + c.pemasukan - c.pengeluaran, 0);

    const lowStock = products.filter((p) => p.stok <= p.stokMin);
    const expSoon = products.filter((p) => {
      if (!p.expired) return false;
      const diff = (new Date(p.expired).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      return diff <= 30;
    });

    return { omzetHariIni, labaKotor, countToday: todaySales.length, totalPiutang, totalHutang, saldoKas, lowStock, expSoon };
  }, [sales, purchases, products, cashflows, today]);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{settings.namaToko}</h1>
          <p className="text-xs text-[var(--text-secondary)]">Ringkasan operasional hari ini ({today})</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('cashier')}
            className="btn-primary flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-sm font-semibold"
          >
            <ShoppingCart className="h-4 w-4" /> Buka Kasir (F2)
          </button>
          <button
            onClick={() => onNavigate('transactions', 'pembelian')}
            className="ui-btn flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:border-[var(--accent-border)]"
          >
            <Package className="h-4 w-4" /> Input Pembelian
          </button>
          {onOpenClosing && (
            <button
              onClick={onOpenClosing}
              className="ui-btn flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium hover:border-[var(--accent-border)]"
            >
              <Calculator className="h-4 w-4" /> Tutup Kasir
            </button>
          )}
        </div>
      </div>

      {/* Bento KPI Row */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Omzet Hari Ini', val: formatRp(stats.omzetHariIni), sub: `${stats.countToday} transaksi`, icon: DollarSign, color: 'text-teal-500', bg: 'bg-teal-500/12' },
          { label: 'Estimasi Laba Kotor', val: formatRp(stats.labaKotor), sub: 'Penjualan - HPP', icon: TrendingUp, color: 'text-emerald-500', bg: 'bg-emerald-500/12' },
          { label: 'Piutang Belum Lunas', val: formatRp(stats.totalPiutang), sub: 'Tagihan pelanggan', icon: CreditCard, color: 'text-amber-500', bg: 'bg-amber-500/12' },
          { label: 'Saldo Kas / Hutang', val: formatRp(stats.saldoKas), sub: `Hutang: ${formatRp(stats.totalHutang)}`, icon: Wallet, color: 'text-sky-500', bg: 'bg-sky-500/12' },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="surface-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">{k.label}</span>
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${k.bg} ${k.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="font-mono-tabular text-2xl font-bold">{k.val}</div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Quick Price Check / Display Harga */}
      <PriceCheckCard />

      {/* Bento Middle */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="surface-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold">Transaksi Penjualan Terakhir</h2>
            <button
              onClick={() => onNavigate('transactions', 'penjualan')}
              className="flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              Lihat semua <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="pb-2">Faktur</th>
                  <th className="pb-2">Waktu</th>
                  <th className="pb-2">Pelanggan</th>
                  <th className="pb-2">Metode</th>
                  <th className="pb-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {sales.slice(0, 6).map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-elevated)]/50">
                    <td className="font-mono-tabular py-2.5 font-semibold">{s.faktur}</td>
                    <td className="font-mono-tabular py-2.5 text-[var(--text-secondary)]">{s.tanggal} {s.waktu}</td>
                    <td className="py-2.5">{s.pelanggan}</td>
                    <td className="py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.status === 'Lunas' ? 'bg-emerald-500/15 text-emerald-400' : s.status === 'Retur' ? 'bg-rose-500/15 text-rose-400' : 'bg-amber-500/15 text-amber-400'}`}>
                        {s.metodeBayar} • {s.status}
                      </span>
                    </td>
                    <td className="font-mono-tabular py-2.5 text-right font-bold">
                      {formatRp(getSaleNetTotal(s))}
                      {getSaleReturnedAmount(s) > 0 && s.status !== 'Retur' && (
                        <div className="text-[10px] font-medium text-amber-500">
                          Retur -{formatRp(getSaleReturnedAmount(s))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <div className="surface-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-amber-400">
                <AlertTriangle className="h-4 w-4" /> Peringatan Stok Menipis ({stats.lowStock.length})
              </h2>
              <div className="flex items-center gap-2.5 text-xs">
                <button onClick={() => onNavigate('transactions', 'pembelian')} className="font-semibold text-emerald-500 hover:underline">
                  Restok Cepat (PO)
                </button>
                <button onClick={() => onNavigate('master', 'barang')} className="text-[var(--accent-primary)] hover:underline">
                  Kelola
                </button>
              </div>
            </div>
            <div className="space-y-2">
              {stats.lowStock.slice(0, 4).map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                  <div>
                    <div className="font-semibold">{p.nama}</div>
                    <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">{p.kode} • Min: {p.stokMin}</div>
                  </div>
                  <span className="font-mono-tabular rounded-full bg-amber-500/20 px-2.5 py-1 font-bold text-amber-400">
                    Sisa {p.stok} {p.satuan}
                  </span>
                </div>
              ))}
              {stats.lowStock.length === 0 && (
                <p className="text-xs text-[var(--text-secondary)]">Semua stok barang dalam kondisi aman.</p>
              )}
            </div>
          </div>

          <div className="surface-card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-rose-400">
              <CalendarClock className="h-4 w-4" /> Mendekati Expired (&le; 30 Hari)
            </h2>
            <div className="space-y-2">
              {stats.expSoon.slice(0, 3).map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs">
                  <span className="font-medium">{p.nama}</span>
                  <span className="font-mono-tabular font-semibold text-rose-400">{p.expired}</span>
                </div>
              ))}
              {stats.expSoon.length === 0 && (
                <p className="text-xs text-[var(--text-secondary)]">Tidak ada barang mendekati tanggal kadaluarsa.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
