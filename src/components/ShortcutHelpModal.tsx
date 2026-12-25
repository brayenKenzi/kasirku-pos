import React from 'react';
import { HelpCircle, X } from 'lucide-react';

interface ShortcutHelpModalProps {
  onClose: () => void;
}

export const ShortcutHelpModal: React.FC<ShortcutHelpModalProps> = ({ onClose }) => {
  const cashierKeys = [
    { k: 'F1', desc: 'Cari & pilih barang manual (↑/↓ auto-scroll + Enter)' },
    { k: 'F2', desc: 'Buka layar Kasir / Smart Checkout' },
    { k: 'F3', desc: 'Simpan transaksi tanpa cetak struk' },
    { k: 'F4', desc: 'Simpan & cetak struk (atau cetak ulang struk terakhir)' },
    { k: 'F5', desc: 'Reset / transaksi baru' },
    { k: 'F6', desc: 'Simpan transaksi ke Daftar Pending' },
    { k: 'F7', desc: 'Buka Daftar Transaksi Pending' },
    { k: 'Qty*Kode', desc: 'Input cepat jumlah, contoh: 3*BRG0002 lalu Enter' },
    { k: 'Esc', desc: 'Tutup modal / kembali ke menu utama' },
  ];

  const globalKeys = [
    { k: 'Ctrl + K', desc: 'Navigasi cepat antar halaman' },
    { k: '?', desc: 'Buka panduan & daftar shortcut ini' },
    { k: '0-9 / ↑↓ / Enter', desc: 'Input PIN & pilih operator di layar Login' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="surface-card animate-modal-enter w-full max-w-lg rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <HelpCircle className="h-5 w-5 text-[var(--accent-primary)]" /> Panduan &amp; Shortcut KasirKu
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <h4 className="mb-2 font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Shortcut Layar Kasir
            </h4>
            <div className="space-y-1.5">
              {cashierKeys.map((item) => (
                <div key={item.k} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
                  <span>{item.desc}</span>
                  <kbd className="font-mono-tabular shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold">
                    {item.k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-2 font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Navigasi Umum
            </h4>
            <div className="space-y-1.5">
              {globalKeys.map((item) => (
                <div key={item.k} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--bg-elevated)] px-3 py-2">
                  <span>{item.desc}</span>
                  <kbd className="font-mono-tabular shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold">
                    {item.k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
