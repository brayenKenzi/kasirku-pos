import React, { useState } from 'react';
import { Gift, Plus, Trash2 } from 'lucide-react';
import { addDaysIso, formatRp, soundSuccess, todayIso } from '../lib/format';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from './UiFeedback';
import type { PromoRule } from '../types/pos';

export const PromoPointsManager: React.FC = () => {
  const { promos, settings, categories, addPromo, updatePromo, deletePromo, updateSettings } =
    useAppStore();
  const { toast } = useUiStore();

  const [nama, setNama] = useState('');
  const [tipe, setTipe] = useState<PromoRule['tipe']>('member_discount');
  const [target, setTarget] = useState('');
  const [minQty, setMinQty] = useState('2');
  const [bonusQty, setBonusQty] = useState('1');
  const [diskonPersen, setDiskonPersen] = useState('5');
  const [mulaiTanggal, setMulaiTanggal] = useState(() => todayIso());
  const [akhirTanggal, setAkhirTanggal] = useState(() => addDaysIso(90));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) return;
    addPromo({
      nama: nama.trim(),
      tipe,
      target: target.trim() || undefined,
      minQty: tipe === 'buy_x_get_y' ? Math.max(1, Number(minQty) || 1) : undefined,
      bonusQty: tipe === 'buy_x_get_y' ? Math.max(1, Number(bonusQty) || 1) : undefined,
      diskonPersen: tipe !== 'buy_x_get_y' ? Math.min(100, Math.max(1, Number(diskonPersen) || 1)) : undefined,
      mulaiTanggal,
      akhirTanggal,
      aktif: true,
    });
    setNama('');
    setTarget('');
    soundSuccess();
    toast('Promo baru berhasil ditambahkan!');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Gift className="h-5 w-5 text-[var(--accent-primary)]" /> Promo &amp; Diskon Otomatis
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Aturan promo aktif otomatis diterapkan di Kasir saat memenuhi syarat.
          </p>
        </div>

        <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">Nama Promo</label>
              <input
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Mis: Diskon Minuman 10%"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">Jenis Promo</label>
              <select
                value={tipe}
                onChange={(e) => setTipe(e.target.value as PromoRule['tipe'])}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
              >
                <option value="member_discount">Diskon Khusus Member (%)</option>
                <option value="percent_category">Diskon per Kategori (%)</option>
                <option value="percent_product">Diskon per Kode Barang (%)</option>
                <option value="buy_x_get_y">Beli X Gratis Y</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {tipe === 'percent_category' && (
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Kategori</label>
                <select
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  required
                >
                  <option value="">Pilih kategori</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
            {(tipe === 'percent_product' || tipe === 'buy_x_get_y') && (
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">
                  Kode Barang {tipe === 'buy_x_get_y' ? '(opsional)' : ''}
                </label>
                <input
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="Mis: 8991001004"
                  className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  required={tipe === 'percent_product'}
                />
              </div>
            )}

            {tipe === 'buy_x_get_y' ? (
              <>
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Beli Min (X)</label>
                  <input
                    type="number"
                    min={1}
                    value={minQty}
                    onChange={(e) => setMinQty(e.target.value)}
                    className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[var(--text-secondary)]">Gratis (Y)</label>
                  <input
                    type="number"
                    min={1}
                    value={bonusQty}
                    onChange={(e) => setBonusQty(e.target.value)}
                    className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Diskon (%)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={diskonPersen}
                  onChange={(e) => setDiskonPersen(e.target.value)}
                  className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">Mulai</label>
              <input
                type="date"
                value={mulaiTanggal}
                onChange={(e) => setMulaiTanggal(e.target.value)}
                className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-[var(--text-secondary)]">Berakhir</label>
              <input
                type="date"
                value={akhirTanggal}
                onChange={(e) => setAkhirTanggal(e.target.value)}
                className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
              />
            </div>
            <div className="flex items-end">
              <button type="submit" className="btn-primary flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-semibold">
                <Plus className="h-3.5 w-3.5" /> Tambah Promo
              </button>
            </div>
          </div>
        </form>

        <div className="space-y-2 text-xs">
          {promos.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">{p.nama}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.aktif ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-400'}`}>
                    {p.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {p.tipe === 'buy_x_get_y'
                    ? `Beli ${p.minQty} Gratis ${p.bonusQty}${p.target ? ` • Kode: ${p.target}` : ''}`
                    : `Diskon ${p.diskonPersen}%${p.target ? ` • Target: ${p.target}` : ' • Member'}`}
                  {' • '}
                  <span className="font-mono-tabular">{p.mulaiTanggal} s/d {p.akhirTanggal}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updatePromo(p.id, { aktif: !p.aktif })}
                  className="ui-btn rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-semibold hover:border-[var(--accent-border)]"
                >
                  {p.aktif ? 'Matikan' : 'Aktifkan'}
                </button>
                <button
                  onClick={() => deletePromo(p.id)}
                  className="ui-btn rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"
                  title="Hapus promo"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          {promos.length === 0 && (
            <p className="text-[var(--text-secondary)]">Belum ada aturan promo.</p>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-5 text-sm lg:col-span-5">
        <h3 className="text-base font-bold">Pengaturan Poin Loyalitas</h3>
        <p className="text-xs text-[var(--text-secondary)]">
          Pelanggan Member otomatis mendapat poin dari total belanja dan bisa menukarkannya langsung saat checkout di Kasir.
        </p>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs">
          <input
            type="checkbox"
            checked={settings.poinAktif !== false}
            onChange={(e) => updateSettings({ poinAktif: e.target.checked })}
            className="h-4 w-4"
          />
          <span className="font-semibold">Aktifkan Program Poin Member</span>
        </label>

        <div className="text-xs">
          <label className="mb-1 block text-[var(--text-secondary)]">Belanja per 1 Poin (Rp)</label>
          <input
            type="number"
            min={1000}
            step={1000}
            value={settings.poinPerRupiah ?? 10000}
            onChange={(e) => updateSettings({ poinPerRupiah: Math.max(1000, Number(e.target.value) || 10000) })}
            className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-bold"
          />
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Contoh: belanja {formatRp((settings.poinPerRupiah ?? 10000) * 5)} = 5 poin.
          </div>
        </div>

        <div className="text-xs">
          <label className="mb-1 block text-[var(--text-secondary)]">Nilai Tukar 1 Poin (Rp)</label>
          <input
            type="number"
            min={10}
            step={10}
            value={settings.nilaiTukarPoin ?? 100}
            onChange={(e) => updateSettings({ nilaiTukarPoin: Math.max(10, Number(e.target.value) || 100) })}
            className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-bold"
          />
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Contoh: 100 poin = potongan {formatRp((settings.nilaiTukarPoin ?? 100) * 100)}.
          </div>
        </div>
      </div>
    </div>
  );
};
