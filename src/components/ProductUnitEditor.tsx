import React from 'react';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { formatRp } from '../lib/format';
import { MoneyInput } from './MoneyInput';
import type { ProductUnit } from '../types/pos';

interface ProductUnitEditorProps {
  baseUnitName: string;
  baseBuyPrice: number;
  baseSellPrice: number;
  units: ProductUnit[];
  onChange: (next: ProductUnit[]) => void;
}

const PRESETS = [
  { nama: 'RENCENG', isi: 10 },
  { nama: 'PAK', isi: 6 },
  { nama: 'LUSIN', isi: 12 },
  { nama: 'SLOP', isi: 10 },
  { nama: 'DUS', isi: 40 },
];

export const ProductUnitEditor: React.FC<ProductUnitEditorProps> = ({
  baseUnitName,
  baseBuyPrice,
  baseSellPrice,
  units,
  onChange,
}) => {
  const baseLabel = baseUnitName.trim().toUpperCase() || 'PCS';

  const addUnit = (nama: string, isi: number) => {
    const suggestedSell = baseSellPrice > 0 ? Math.round(baseSellPrice * isi * 0.95) : 0;
    onChange([...units, { nama, isi, hargaJual: suggestedSell, barcode: '' }]);
  };

  const updateRow = (idx: number, patch: Partial<ProductUnit>) => {
    onChange(units.map((u, i) => (i === idx ? { ...u, ...patch } : u)));
  };

  const removeRow = (idx: number) => {
    onChange(units.filter((_, i) => i !== idx));
  };

  return (
    <div className="mt-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 p-4 text-xs">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
            <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
            Satuan Grosir Kelontong (Renceng / Pak / Lusin / Dus)
          </h4>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Stok selalu dihitung dalam satuan terkecil (<strong>{baseLabel}</strong>). Saat dijual per Renceng/Dus, stok otomatis berkurang sesuai isinya.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.nama}
              type="button"
              onClick={() => addUnit(p.nama, p.isi)}
              className="ui-btn rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white"
            >
              + {p.nama} ({p.isi})
            </button>
          ))}
          <button
            type="button"
            onClick={() => addUnit('BAL', 20)}
            className="ui-btn flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--accent-border)]"
          >
            <Plus className="h-3 w-3" /> Custom
          </button>
        </div>
      </div>

      {units.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 px-3 py-3 text-center text-[11px] text-[var(--text-secondary)]">
          Belum ada satuan grosir tambahan. Klik tombol preset di atas bila barang ini bisa dijual per Renceng, Pak, Lusin, atau Dus.
        </div>
      ) : (
        <div className="space-y-2">
          {units.map((u, idx) => {
            const isi = Math.max(1, Number(u.isi) || 1);
            const perBase = u.hargaJual > 0 ? Math.round(u.hargaJual / isi) : 0;
            const unitHpp = Math.round(baseBuyPrice * isi);
            const isLoss = baseBuyPrice > 0 && u.hargaJual > 0 && u.hargaJual < unitHpp;

            return (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Nama Satuan
                  </label>
                  <input
                    value={u.nama}
                    onChange={(e) => updateRow(idx, { nama: e.target.value.toUpperCase() })}
                    placeholder="DUS / RENCENG"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-semibold outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Isi ({baseLabel})
                  </label>
                  <input
                    type="number"
                    min={2}
                    value={u.isi}
                    onChange={(e) => updateRow(idx, { isi: Math.max(1, Number(e.target.value) || 1) })}
                    className="font-mono-tabular w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-center font-bold outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Harga Jual / {u.nama || 'UNIT'}
                  </label>
                  <MoneyInput
                    value={u.hargaJual || ''}
                    onValueChange={(raw) => updateRow(idx, { hargaJual: Number(raw) || 0 })}
                    placeholder="0"
                    className="font-mono-tabular w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-bold outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                    Barcode Kemasan (Opsional)
                  </label>
                  <input
                    value={u.barcode || ''}
                    onChange={(e) => updateRow(idx, { barcode: e.target.value })}
                    placeholder="Scan barcode dus/renceng"
                    className="font-mono-tabular w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    className="ui-btn rounded-lg p-2 text-rose-400 hover:bg-rose-500/10"
                    title="Hapus satuan"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="font-mono-tabular flex flex-wrap items-center justify-between gap-2 text-[10px] sm:col-span-12">
                  <span className="text-[var(--text-secondary)]">
                    Setara <strong className="text-[var(--text-primary)]">{formatRp(perBase)}/{baseLabel}</strong>
                    {baseBuyPrice > 0 ? ` · Modal ${u.nama || 'unit'}: ${formatRp(unitHpp)}` : ''}
                  </span>
                  {isLoss && (
                    <span className="font-bold text-rose-500">
                      Peringatan: harga di bawah modal!
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
