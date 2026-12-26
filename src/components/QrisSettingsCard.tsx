import React, { useMemo, useRef } from 'react';
import { CheckCircle2, QrCode, Trash2, Upload, AlertCircle } from 'lucide-react';
import { soundError, soundSuccess } from '../lib/format';
import { isValidQrisPayload, parseQrisMerchantName } from '../lib/qris';
import { useAppStore } from '../store/useAppStore';
import { QrisDisplay } from './QrisDisplay';
import { useUiStore } from './UiFeedback';

export const QrisSettingsCard: React.FC = () => {
  const { settings, updateSettings } = useAppStore();
  const { toast } = useUiStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const payload = settings.qrisPayload || '';
  const payloadValid = useMemo(() => (payload.trim() ? isValidQrisPayload(payload) : null), [payload]);
  const merchantName = useMemo(
    () => (payloadValid ? parseQrisMerchantName(payload) : null),
    [payload, payloadValid]
  );

  const handleUploadQris = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      soundError();
      toast('Pilih file gambar QRIS (PNG, JPG, WebP)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 512;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          updateSettings({
            qrisImageDataUrl: canvas.toDataURL('image/png', 0.92),
            qrisMode: settings.qrisMode || 'static_image',
          });
          soundSuccess();
          toast('Gambar QRIS Statis berhasil diunggah!');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-5 text-sm">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <QrCode className="h-5 w-5 text-[var(--accent-primary)]" /> Pengaturan QRIS (Statis &amp; Dinamis)
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Dukung upload gambar QRIS Statis maupun konversi otomatis ke <strong>QRIS Dinamis</strong> (EMVCo CRC-16) tanpa biaya gateway bulanan.
        </p>
      </div>

      <div>
        <label className="mb-1 block text-xs text-[var(--text-secondary)]">Mode Tampilan QRIS di Kasir</label>
        <select
          value={settings.qrisMode || (payloadValid ? 'dynamic_payload' : 'static_image')}
          onChange={(e) =>
            updateSettings({ qrisMode: e.target.value as 'static_image' | 'dynamic_payload' })
          }
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-semibold"
        >
          <option value="dynamic_payload">QRIS Dinamis (Nominal Otomatis dari Payload)</option>
          <option value="static_image">QRIS Statis (Gambar Upload)</option>
        </select>
      </div>

      {/* Static Image Upload */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs">
        <div className="font-bold">1. Upload Gambar QRIS Statis</div>
        <p className="text-[11px] text-[var(--text-secondary)]">
          Cocok untuk langsung pakai gambar QRIS dari bank/GoPay/OVO/Dana/ShopeePay/NMID toko Anda.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <input ref={fileRef} type="file" accept="image/*" onChange={handleUploadQris} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="ui-btn flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 font-semibold text-white"
          >
            <Upload className="h-3.5 w-3.5" /> {settings.qrisImageDataUrl ? 'Ganti Gambar QRIS' : 'Upload Gambar QRIS'}
          </button>
          {settings.qrisImageDataUrl && (
            <button
              type="button"
              onClick={() => {
                updateSettings({ qrisImageDataUrl: undefined });
                toast('Gambar QRIS dihapus', 'info');
              }}
              className="ui-btn flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-2 font-semibold text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" /> Hapus
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Payload Converter */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-xs">
        <div className="font-bold">2. Payload QRIS Dinamis (Otomatis Isi Nominal)</div>
        <p className="text-[11px] text-[var(--text-secondary)]">
          Scan gambar QRIS statis toko Anda memakai <strong>scanner 2D</strong> atau aplikasi pembaca QR di HP, lalu tempel teks yang diawali <code className="font-mono-tabular font-semibold">000201...</code> di bawah. KasirKu otomatis menyisipkan nominal transaksi &amp; menghitung ulang CRC-16 EMVCo.
        </p>
        <textarea
          value={payload}
          onChange={(e) =>
            updateSettings({
              qrisPayload: e.target.value,
              qrisMode: e.target.value.trim() ? 'dynamic_payload' : settings.qrisMode,
            })
          }
          rows={3}
          placeholder="Tempel payload QRIS statis di sini (000201010211...6304XXXX)"
          className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-[11px] outline-none focus:border-[var(--accent-primary)]"
        />
        {payloadValid === true && (
          <div className="flex items-center gap-1.5 font-semibold text-emerald-500">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Payload valid{merchantName ? ` — Merchant: ${merchantName}` : ''}
          </div>
        )}
        {payloadValid === false && (
          <div className="flex items-center gap-1.5 font-semibold text-rose-500">
            <AlertCircle className="h-3.5 w-3.5" />
            Format payload tidak valid atau checksum CRC-16 salah.
          </div>
        )}
      </div>

      {/* Live Preview */}
      <div>
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Preview QRIS di Layar Kasir (Contoh Rp 25.000)
        </div>
        <QrisDisplay settings={settings} amount={25000} size={156} />
      </div>
    </div>
  );
};
