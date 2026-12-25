import React, { useEffect, useState } from 'react';
import { Command, Lock, Printer, Search, LogOut } from 'lucide-react';
import { formatRp } from '../lib/audio';
import { usePosStore } from '../store/usePosStore';
import type { Product } from '../types';

interface CommandPaletteProps {
  products: Product[];
  onClose: () => void;
  onReprint: () => void;
  onCloseShift: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  products,
  onClose,
  onReprint,
  onCloseShift,
}) => {
  const { addToCart, setUser } = usePosStore();
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = products
    .filter(
      (p) =>
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.sku.toLowerCase().includes(query.toLowerCase()) ||
        p.barcode.includes(query)
    )
    .slice(0, 6);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-5 w-5 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari produk, SKU, atau jalankan perintah..."
            className="w-full bg-transparent text-sm outline-none"
            autoFocus
          />
          <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Aksi Cepat
          </div>
          <button
            onClick={() => {
              onReprint();
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--bg-elevated)]"
          >
            <Printer className="h-4 w-4 text-indigo-400" />
            <span>Cetak Ulang Struk Terakhir (F10)</span>
          </button>
          <button
            onClick={() => {
              setUser(null);
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--bg-elevated)]"
          >
            <Lock className="h-4 w-4 text-amber-400" />
            <span>Kunci Layar / Ganti Kasir</span>
          </button>
          <button
            onClick={() => {
              onCloseShift();
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[var(--bg-elevated)]"
          >
            <LogOut className="h-4 w-4 text-rose-400" />
            <span>Tutup Shift (Z-Report)</span>
          </button>

          {filtered.length > 0 && (
            <>
              <div className="mt-2 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Produk
              </div>
              {filtered.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    addToCart(p);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--bg-elevated)]"
                >
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {p.sku} • Stok: {p.stock_qty}
                    </div>
                  </div>
                  <div className="font-mono-tabular font-semibold">{formatRp(p.base_price)}</div>
                </button>
              ))}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <span className="flex items-center gap-1">
            <Command className="h-3 w-3" /> Command Palette
          </span>
          <span>POS Kasir Modern</span>
        </div>
      </div>
    </div>
  );
};
