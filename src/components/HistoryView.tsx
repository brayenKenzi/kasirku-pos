import React, { useEffect, useState } from 'react';
import { Ban, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { formatRp, soundError, soundSuccess } from '../lib/audio';
import type { TransactionSummary } from '../types';

export const HistoryView: React.FC<{ onVoided: () => void }> = ({ onVoided }) => {
  const [txs, setTxs] = useState<TransactionSummary[]>([]);

  const load = () => {
    api.listTransactions(50).then(setTxs).catch(console.error);
  };

  useEffect(() => {
    load();
  }, []);

  const handleVoid = async (tx: TransactionSummary) => {
    const pin = window.prompt(`Masukkan PIN Supervisor/Admin untuk Void ${tx.invoice_no}:`);
    if (!pin) return;
    const reason = window.prompt('Alasan Void:') || 'Dibatalkan kasir';
    try {
      await api.voidTransaction(tx.id, pin, reason);
      soundSuccess();
      load();
      onVoided();
    } catch (err) {
      soundError();
      alert(String(err));
    }
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Riwayat Transaksi</h1>
          <p className="text-xs text-[var(--text-secondary)]">50 transaksi terakhir</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm hover:bg-[var(--bg-elevated)]"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="flex-1 overflow-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs uppercase text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Waktu</th>
              <th className="px-4 py-3">Pelanggan</th>
              <th className="px-4 py-3">Metode</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {txs.map((t) => (
              <tr key={t.id} className="hover:bg-[var(--bg-elevated)]/60">
                <td className="font-mono-tabular px-4 py-3 font-semibold">{t.invoice_no}</td>
                <td className="font-mono-tabular px-4 py-3 text-xs text-[var(--text-secondary)]">
                  {new Date(t.created_at).toLocaleString('id-ID')}
                </td>
                <td className="px-4 py-3">{t.customer_name}</td>
                <td className="px-4 py-3 text-xs">{t.payment_methods}</td>
                <td className="font-mono-tabular px-4 py-3 text-right font-bold">{formatRp(t.total)}</td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      t.status === 'PAID'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {t.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  {t.status === 'PAID' && (
                    <button
                      onClick={() => handleVoid(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1 text-xs text-rose-400 hover:bg-rose-500/10"
                    >
                      <Ban className="h-3 w-3" /> Void
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
