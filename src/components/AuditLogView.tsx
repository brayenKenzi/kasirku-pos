import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Search, ShieldAlert } from 'lucide-react';
import { exportStyledExcel } from '../lib/excel';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from './UiFeedback';

export const AuditLogView: React.FC = () => {
  const { auditLogs, settings } = useAppStore();
  const { toast } = useUiStore();

  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState<'all' | 'info' | 'warning' | 'critical'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      if (severity !== 'all' && entry.severity !== severity) return false;
      if (!q) return true;
      return (
        entry.operator.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, query, severity]);

  const handleExport = async () => {
    await exportStyledExcel({
      filename: 'audit_log_kasirku',
      storeName: settings.namaToko,
      reportTitle: 'Log Audit Aktivitas Operator',
      sheetName: 'Audit Log',
      columns: [
        { header: 'Tanggal', key: 'tanggal', type: 'text', minWidth: 12 },
        { header: 'Waktu', key: 'waktu', type: 'text', minWidth: 8 },
        { header: 'Operator', key: 'operator', type: 'text', minWidth: 18 },
        { header: 'Role', key: 'role', type: 'text', minWidth: 12 },
        { header: 'Aksi', key: 'action', type: 'text', minWidth: 20 },
        { header: 'Target', key: 'target', type: 'text', minWidth: 22 },
        { header: 'Detail', key: 'detail', type: 'text', minWidth: 36 },
        { header: 'Level', key: 'severity', type: 'text', minWidth: 10 },
      ],
      rows: filtered.map((e) => ({
        tanggal: e.tanggal,
        waktu: e.waktu,
        operator: e.operator,
        role: e.role,
        action: e.action,
        target: e.target,
        detail: e.detail,
        severity: e.severity.toUpperCase(),
      })),
    });
    toast('Audit Log berhasil diexport ke Excel!');
  };

  const badgeClass = (sev: string) =>
    sev === 'critical'
      ? 'bg-rose-500/15 text-rose-500'
      : sev === 'warning'
        ? 'bg-amber-500/15 text-amber-500'
        : 'bg-sky-500/15 text-sky-500';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ShieldAlert className="h-5 w-5 text-[var(--accent-primary)]" /> Audit Log Aktivitas
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Mencatat login, perubahan harga, retur, hapus faktur, edit operator, tutup kasir, dan restore backup (maks. 1.000 entri terbaru).
          </p>
        </div>
        <button
          onClick={() => void handleExport()}
          disabled={filtered.length === 0}
          className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
        >
          <FileSpreadsheet className="h-4 w-4" /> Export Excel
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari operator, aksi, target, atau detail..."
            className="w-full bg-transparent outline-none"
          />
        </div>
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value as 'all' | 'info' | 'warning' | 'critical')}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-medium"
        >
          <option value="all">Semua Level</option>
          <option value="info">Info</option>
          <option value="warning">Warning</option>
          <option value="critical">Critical</option>
        </select>
      </div>

      <div className="max-h-[460px] overflow-auto rounded-xl border border-[var(--border-subtle)]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
            <tr>
              <th className="px-3 py-2.5">Waktu</th>
              <th className="px-3 py-2.5">Operator</th>
              <th className="px-3 py-2.5">Aksi</th>
              <th className="px-3 py-2.5">Target</th>
              <th className="px-3 py-2.5">Detail</th>
              <th className="px-3 py-2.5 text-center">Level</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((entry) => (
              <tr key={entry.id} className="hover:bg-[var(--bg-elevated)]/50">
                <td className="font-mono-tabular whitespace-nowrap px-3 py-2 text-[var(--text-secondary)]">
                  {entry.tanggal} {entry.waktu}
                </td>
                <td className="px-3 py-2">
                  <div className="font-semibold">{entry.operator}</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">{entry.role}</div>
                </td>
                <td className="font-mono-tabular px-3 py-2 font-semibold">{entry.action}</td>
                <td className="px-3 py-2">{entry.target}</td>
                <td className="px-3 py-2 text-[var(--text-secondary)]">{entry.detail}</td>
                <td className="px-3 py-2 text-center">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badgeClass(entry.severity)}`}>
                    {entry.severity}
                  </span>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[var(--text-secondary)]">
                  Belum ada catatan audit yang cocok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
