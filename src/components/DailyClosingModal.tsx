import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, X } from 'lucide-react';
import { formatRp, soundSuccess, todayIso } from '../lib/format';
import { getSaleNetTotal, getSaleReturnedAmount } from '../lib/pricing';
import { useAppStore } from '../store/useAppStore';
import { MoneyInput } from './MoneyInput';
import { useUiStore } from './UiFeedback';

interface DailyClosingModalProps {
  onClose: () => void;
}

export const DailyClosingModal: React.FC<DailyClosingModalProps> = ({ onClose }) => {
  const { sales, cashflows, expenses, shifts, recordDailyClosing } = useAppStore();
  const { toast } = useUiStore();
  const today = todayIso();

  const [openingCash, setOpeningCash] = useState('0');
  const [closingCash, setClosingCash] = useState('');
  const [notes, setNotes] = useState('');

  const summary = useMemo(() => {
    const todaySales = sales.filter((s) => s.tanggal === today && s.status !== 'Retur');
    const byMethod = {
      Tunai: 0,
      QRIS: 0,
      Debit: 0,
      Transfer: 0,
      Kredit: 0,
    };
    for (const s of todaySales) {
      const net = getSaleNetTotal(s);
      const ret = getSaleReturnedAmount(s);
      if (s.splitPayments && s.splitPayments.length > 0) {
        let remainingRet = ret;
        let remainingChange = s.kembali || 0;
        for (const p of s.splitPayments) {
          let amt = p.amount;
          if (p.method === 'Tunai' && remainingChange > 0) {
            const cut = Math.min(amt, remainingChange);
            amt -= cut;
            remainingChange -= cut;
          }
          if (remainingRet > 0) {
            const rCut = Math.min(amt, remainingRet);
            amt -= rCut;
            remainingRet -= rCut;
          }
          if (amt > 0) byMethod[p.method] = (byMethod[p.method] || 0) + amt;
        }
      } else if (s.metodeBayar in byMethod) {
        byMethod[s.metodeBayar as keyof typeof byMethod] += net;
      }
    }
    const totalSales = todaySales.reduce((a, b) => a + getSaleNetTotal(b), 0);
    const totalExpenses = expenses.filter((e) => e.tanggal === today).reduce((a, b) => a + b.total, 0);
    const cashIn = cashflows.filter((c) => c.tanggal === today).reduce((a, b) => a + b.pemasukan, 0);
    const cashOut = cashflows.filter((c) => c.tanggal === today).reduce((a, b) => a + b.pengeluaran, 0);
    return { count: todaySales.length, byMethod, totalSales, totalExpenses, cashIn, cashOut };
  }, [sales, expenses, cashflows, today]);

  const openNum = Number(openingCash) || 0;
  const closeNum = Number(closingCash) || 0;
  const expectedCash = openNum + summary.cashIn - summary.cashOut;
  const diff = closeNum - expectedCash;

  const handleSave = () => {
    recordDailyClosing({
      openingCash: openNum,
      closingCash: closeNum,
      notes: notes.trim() || undefined,
    });
    soundSuccess();
    toast('Tutup kasir (Z-Report) berhasil disimpan!');
    setClosingCash('');
    setNotes('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="surface-card animate-modal-enter max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <Calculator className="h-5 w-5 text-[var(--accent-primary)]" /> Tutup Kasir Harian (Z-Report)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">Tanggal {today} · {summary.count} transaksi penjualan</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
          {Object.entries(summary.byMethod).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[var(--text-secondary)]">{k}</div>
              <div className="font-mono-tabular mt-1 text-sm font-bold">{formatRp(v)}</div>
            </div>
          ))}
          <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3">
            <div className="text-[var(--accent-primary)]">Total Penjualan</div>
            <div className="font-mono-tabular mt-1 text-sm font-bold text-[var(--accent-primary)]">
              {formatRp(summary.totalSales)}
            </div>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[var(--text-secondary)]">Modal Awal Laci (Opsional, Rp)</label>
            <MoneyInput
              value={openingCash}
              onValueChange={setOpeningCash}
              placeholder="0"
              className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-[var(--text-secondary)]">Uang Fisik di Laci (Rp)</label>
            <MoneyInput
              value={closingCash}
              onValueChange={setClosingCash}
              placeholder="0"
              className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-bold"
            />
          </div>
        </div>

        <div className="mb-4 space-y-1.5 rounded-xl bg-[var(--bg-elevated)]/80 p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-[var(--text-secondary)]">Kas Masuk Hari Ini</span>
            <span className="font-mono-tabular font-semibold text-emerald-500">+{formatRp(summary.cashIn)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-secondary)]">Kas Keluar / Biaya Hari Ini</span>
            <span className="font-mono-tabular font-semibold text-rose-400">-{formatRp(summary.cashOut)}</span>
          </div>
          <div className="h-px bg-[var(--border-subtle)]" />
          <div className="flex justify-between font-bold">
            <span>Estimasi Uang di Laci</span>
            <span className="font-mono-tabular">{formatRp(expectedCash)}</span>
          </div>
          {closingCash !== '' && (
            <div className="flex justify-between font-bold">
              <span>Selisih (Fisik - Sistem)</span>
              <span className={`font-mono-tabular ${diff === 0 ? 'text-emerald-500' : diff > 0 ? 'text-sky-500' : 'text-rose-500'}`}>
                {diff > 0 ? '+' : ''}{formatRp(diff)}
              </span>
            </div>
          )}
        </div>

        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan tutup kasir (opsional)..."
          className="mb-4 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs"
        />

        <button
          onClick={handleSave}
          disabled={closingCash === ''}
          className="btn-primary flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold disabled:opacity-40"
        >
          <CheckCircle2 className="h-4 w-4" /> Simpan Laporan Tutup Kasir
        </button>

        {shifts.length > 0 && (
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Riwayat Z-Report Terakhir
            </h4>
            <div className="space-y-1.5 text-xs">
              {shifts.slice(0, 5).map((sh) => (
                <div key={sh.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
                  <span>
                    <strong className="font-mono-tabular">{sh.closedAt}</strong> · {sh.operator}
                  </span>
                  <span className="font-mono-tabular">
                    Fisik {formatRp(sh.closingCash || 0)} · Selisih{' '}
                    <strong className={(sh.diff || 0) === 0 ? 'text-emerald-500' : 'text-amber-500'}>
                      {formatRp(sh.diff || 0)}
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
