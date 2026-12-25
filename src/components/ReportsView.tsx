import React, { useEffect, useState } from 'react';
import { BarChart3, DollarSign, Receipt, TrendingUp, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { formatRp } from '../lib/audio';
import type { DailyReport } from '../types';

export const ReportsView: React.FC = () => {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<DailyReport | null>(null);

  useEffect(() => {
    api.getDailyReport(date).then(setReport).catch(console.error);
  }, [date]);

  const maxHourly = Math.max(1, ...(report?.hourly_sales.map((h) => h.total) || [1]));

  return (
    <div className="flex h-full flex-col overflow-y-auto p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Dashboard Laporan Harian</h1>
          <p className="text-xs text-[var(--text-secondary)]">Ringkasan performa penjualan & estimasi laba</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="font-mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm outline-none"
        />
      </div>

      {/* Bento Grid Top KPIs */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Omzet Bersih', val: formatRp(report?.net_sales || 0), icon: DollarSign, color: 'text-indigo-400' },
          { label: 'Estimasi Laba Kotor', val: formatRp(report?.gross_profit || 0), icon: TrendingUp, color: 'text-emerald-400' },
          { label: 'Jumlah Struk', val: String(report?.transaction_count || 0), icon: Receipt, color: 'text-amber-400' },
          { label: 'Rata-rata Transaksi', val: formatRp(report?.avg_basket || 0), icon: Wallet, color: 'text-sky-400' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.color}`} />
              </div>
              <div className="font-mono-tabular text-2xl font-bold">{kpi.val}</div>
            </div>
          );
        })}
      </div>

      {/* Bento Grid Middle */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <BarChart3 className="h-4 w-4 text-indigo-400" /> Tren Penjualan Per Jam
          </div>
          {report && report.hourly_sales.length > 0 ? (
            <div className="flex h-48 items-end gap-2 pt-4">
              {report.hourly_sales.map((h) => (
                <div key={h.hour} className="flex flex-1 flex-col items-center gap-1.5">
                  <div
                    className="w-full rounded-t-lg bg-[var(--accent-primary)] transition-all"
                    style={{ height: `${Math.max(8, (h.total / maxHourly) * 100)}%` }}
                    title={`${h.hour}: ${formatRp(h.total)} (${h.count} struk)`}
                  />
                  <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">{h.hour}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-48 items-center justify-center text-sm text-[var(--text-secondary)]">
              Belum ada transaksi pada tanggal ini.
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
          <div className="mb-4 text-sm font-semibold">5 Produk Terlaris</div>
          <div className="space-y-3">
            {report && report.top_products.length > 0 ? (
              report.top_products.map((tp, idx) => (
                <div
                  key={tp.product_name}
                  className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-tabular flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-400">
                      {idx + 1}
                    </span>
                    <span className="font-medium">{tp.product_name}</span>
                  </div>
                  <div className="font-mono-tabular text-right">
                    <div className="text-xs font-bold">{tp.qty_sold} terjual</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{formatRp(tp.revenue)}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-sm text-[var(--text-secondary)]">Belum ada data.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
