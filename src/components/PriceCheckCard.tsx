import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Barcode, Maximize2, X } from 'lucide-react';
import { formatRp, soundBeep, soundError } from '../lib/format';
import { findProductByCode, formatStockBreakdown, getProductUnits } from '../lib/pricing';
import { useAppStore } from '../store/useAppStore';
import type { Product } from '../types/pos';

export const PriceCheckCard: React.FC = () => {
  const { products } = useAppStore();
  const [query, setQuery] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [selected, setSelected] = useState<Product | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [showBigDisplay, setShowBigDisplay] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return products
      .filter((p) => p.nama.toLowerCase().includes(q) || p.kode.toLowerCase().includes(q))
      .slice(0, 5);
  }, [products, query]);

  useEffect(() => {
    if (!showBigDisplay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowBigDisplay(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showBigDisplay]);

  const pickProduct = (p: Product) => {
    soundBeep();
    setSelected(p);
    setNotFound(null);
    setQuery('');
    setShowSuggest(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    const lower = q.toLowerCase();
    const exactMatch = findProductByCode(products, q);
    if (exactMatch) {
      pickProduct(exactMatch.product);
      return;
    }
    const partial = products.find((p) => p.nama.toLowerCase().includes(lower));
    if (partial) {
      pickProduct(partial);
      return;
    }
    soundError();
    setSelected(null);
    setNotFound(q);
    setShowSuggest(false);
  };

  const stockBadgeClass = (p: Product) =>
    p.stok <= 0
      ? 'bg-rose-500/15 text-rose-500'
      : p.stok <= p.stokMin
        ? 'bg-amber-500/15 text-amber-500'
        : 'bg-emerald-500/15 text-emerald-500';

  return (
    <>
      <div className="surface-card mb-6 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Barcode className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Cek Harga / Display Harga</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Scan barcode atau ketik nama/kode barang untuk cek harga &amp; sisa stok cepat
              </p>
            </div>
          </div>
          {selected && (
            <button
              type="button"
              onClick={() => setShowBigDisplay(true)}
              className="ui-btn flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Layar Besar
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
          <div className="relative lg:col-span-5">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowSuggest(true);
                  if (notFound) setNotFound(null);
                }}
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 160)}
                placeholder="Scan barcode atau ketik nama/kode barang lalu Enter..."
                className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs outline-none placeholder:font-sans focus:border-[var(--accent-primary)]"
              />
              <button
                type="submit"
                className="btn-primary shrink-0 rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                Cek
              </button>
            </form>

            {showSuggest && matches.length > 0 && (
              <div className="surface-card animate-modal-enter absolute left-0 right-0 top-[46px] z-30 overflow-hidden rounded-xl p-1">
                {matches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      pickProduct(p);
                    }}
                    className="ui-btn flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[var(--accent-soft)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{p.nama}</div>
                      <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                        {p.kode} · Stok {p.stok} {p.satuan}
                      </div>
                    </div>
                    <span className="font-mono-tabular ml-3 shrink-0 font-bold text-[var(--accent-primary)]">
                      {formatRp(p.hargaJual)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            {selected ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-[var(--text-primary)]">{selected.nama}</div>
                  <div className="font-mono-tabular mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span>{selected.kode}</span>
                    <span>· {selected.kategori}</span>
                    {selected.lokasi && <span>· Rak {selected.lokasi}</span>}
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${stockBadgeClass(selected)}`}>
                      Stok {selected.stok} {selected.satuan}
                      {(() => {
                        const bd = formatStockBreakdown(selected);
                        return bd ? ` (≈ ${bd})` : '';
                      })()}
                    </span>
                  </div>
                  {(() => {
                    const tiers = getProductUnits(selected).filter((u) => !u.isBase);
                    if (tiers.length === 0 && !(selected.hargaGrosir && selected.minQtyGrosir)) return null;
                    return (
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                        {selected.hargaGrosir && selected.minQtyGrosir && (
                          <span className="font-mono-tabular rounded-md bg-[var(--bg-surface)]/80 px-2 py-0.5 font-semibold text-[var(--accent-primary)]">
                            Grosir &ge;{selected.minQtyGrosir}: {formatRp(selected.hargaGrosir)}/{selected.satuan}
                          </span>
                        )}
                        {tiers.map((t) => (
                          <span
                            key={t.nama}
                            className="font-mono-tabular rounded-md bg-[var(--bg-surface)]/80 px-2 py-0.5 font-semibold text-[var(--text-primary)]"
                          >
                            {t.nama} (&times;{t.isi}): {formatRp(t.hargaJual)}
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                    Harga Jual
                  </div>
                  <div className="font-mono-tabular text-3xl font-bold text-emerald-500">
                    {formatRp(selected.hargaJual)}
                  </div>
                </div>
              </div>
            ) : notFound ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-500">
                Barang &ldquo;{notFound}&rdquo; tidak ditemukan.
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-4 py-3 text-xs text-[var(--text-secondary)]">
                Hasil cek harga, harga grosir, dan sisa stok akan tampil di sini.
              </div>
            )}
          </div>
        </div>
      </div>

      {showBigDisplay && selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
          onClick={() => setShowBigDisplay(false)}
        >
          <div
            className="surface-card animate-modal-enter relative w-full max-w-xl rounded-3xl p-10 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowBigDisplay(false)}
              className="absolute right-4 top-4 rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              aria-label="Tutup"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
              {selected.kode} · {selected.kategori} · Stok: {selected.stok} {selected.satuan}
            </div>
            <h3 className="mt-2 text-3xl font-bold tracking-tight">{selected.nama}</h3>
            <div className="font-mono-tabular mt-6 text-6xl font-bold text-emerald-500">
              {formatRp(selected.hargaJual)}
            </div>
            {selected.hargaGrosir && selected.minQtyGrosir && (
              <div className="font-mono-tabular mt-4 inline-block rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-1.5 text-sm font-bold text-[var(--accent-primary)]">
                Grosir &ge;{selected.minQtyGrosir} {selected.satuan}: {formatRp(selected.hargaGrosir)}
              </div>
            )}
            {getProductUnits(selected).filter((u) => !u.isBase).length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {getProductUnits(selected)
                  .filter((u) => !u.isBase)
                  .map((t) => (
                    <span
                      key={t.nama}
                      className="font-mono-tabular rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-bold"
                    >
                      {t.nama} (&times;{t.isi}): {formatRp(t.hargaJual)}
                    </span>
                  ))}
              </div>
            )}
            <div className="mt-6 text-[11px] text-[var(--text-secondary)]">
              Tekan <kbd className="font-mono-tabular rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5">Esc</kbd> atau klik di luar untuk menutup
            </div>
          </div>
        </div>
      )}
    </>
  );
};
