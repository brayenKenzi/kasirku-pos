import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Building2,
  Check,
  ClipboardCheck,
  Database,
  Download,
  Gift,
  Image as ImageIcon,
  MessageCircle,
  Monitor,
  Printer,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatRp, soundBeep, soundError, soundSuccess, todayIso, triggerPrint } from '../lib/format';
import { openWhatsApp } from '../lib/whatsapp';
import { isTauriDesktop, listInstalledPrinters, openCashDrawer, printSaleReceipt } from '../lib/receipt';
import {
  getDesktopStorageInfo,
  readDesktopBackupFile,
  type StorageInfo,
  writeDesktopBackupFile,
} from '../lib/storage';
import { useAppStore } from '../store/useAppStore';
import { BarcodeSvg } from '../components/BarcodeSvg';
import { OperatorManager } from '../components/OperatorManager';
import { PromoPointsManager } from '../components/PromoPointsManager';
import { AuditLogView } from '../components/AuditLogView';
import { QrisSettingsCard } from '../components/QrisSettingsCard';
import { useUiStore } from '../components/UiFeedback';
import type { PaperSize, Product } from '../types/pos';

type SetSub = 'aplikasi' | 'opname' | 'barcode' | 'printer' | 'promo' | 'audit' | 'display' | 'shift';
type LabelTemplate = '33x15mm' | '50x30mm' | 'A4';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    currentUser,
    products,
    sales,
    opnameRecords,
    updateSettings,
    opnameStock,
    exportBackupJson,
    importBackupJson,
    autoBackups,
    runAutoBackup,
    restoreAutoBackup,
    deleteAutoBackup,
  } = useAppStore();
  const { toast } = useUiStore();

  const [sub, setSub] = useState<SetSub>('aplikasi');
  const [saved, setSaved] = useState(false);
  const [printers, setPrinters] = useState<string[]>([]);
  const [testingPrint, setTestingPrint] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);

  useEffect(() => {
    if (sub === 'printer') {
      void listInstalledPrinters().then(setPrinters);
    }
    if (sub === 'aplikasi' && isTauriDesktop()) {
      void getDesktopStorageInfo(settings.backupFolder).then(setStorageInfo);
    }
  }, [sub, settings.backupFolder]);

  // Display Harga
  const [displayCode, setDisplayCode] = useState('');
  const [displayProd, setDisplayProd] = useState<Product | null>(products[0] || null);

  // Logo upload
  const logoInputRef = useRef<HTMLInputElement>(null);
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      soundError();
      toast('Pilih file gambar (PNG, JPG, WebP)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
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
          const dataUrl = canvas.toDataURL('image/png', 0.9);
          updateSettings({ logoDataUrl: dataUrl });
          soundSuccess();
          toast('Logo toko berhasil diperbarui!');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Opname
  const [opnameQty, setOpnameQty] = useState<Record<string, string>>({});
  const [opnameReason, setOpnameReason] = useState<Record<string, string>>({});
  const [opnameScan, setOpnameScan] = useState('');
  const [opnameScanMode, setOpnameScanMode] = useState<'count' | 'find'>('count');
  const [lastOpnameScanId, setLastOpnameScanId] = useState<string | null>(null);
  const [lastOpnameScanTs, setLastOpnameScanTs] = useState(0);
  const opnameRowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const opnameInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Barcode Print State
  const [bcSearch, setBcSearch] = useState('');
  const [bulkBcQty, setBulkBcQty] = useState('1');
  const [bcCopies, setBcCopies] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    products.slice(0, 4).forEach((p) => {
      init[p.id] = 2;
    });
    return init;
  });
  const [bcTemplate, setBcTemplate] = useState<LabelTemplate>('50x30mm');
  const [bcOpts, setBcOpts] = useState({ showStore: true, showName: true, showPrice: true, showCode: true });

  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleCheckPrice = (e: React.FormEvent) => {
    e.preventDefault();
    const found = products.find(
      (p) =>
        p.kode.toLowerCase() === displayCode.trim().toLowerCase() ||
        p.nama.toLowerCase().includes(displayCode.trim().toLowerCase())
    );
    if (found) {
      soundBeep();
      setDisplayProd(found);
      setDisplayCode('');
    } else {
      soundError();
      setDisplayProd(null);
    }
  };

  const handleOpnameScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = opnameScan.trim();
    if (!raw) return;
    let addQty = 1;
    let kode = raw;
    if (raw.includes('*')) {
      const [qStr, kStr] = raw.split('*');
      const parsed = parseInt(qStr, 10);
      if (!isNaN(parsed) && parsed > 0 && kStr) {
        addQty = parsed;
        kode = kStr.trim();
      }
    }
    const found = products.find(
      (p) => p.kode.toLowerCase() === kode.toLowerCase() || p.nama.toLowerCase() === kode.toLowerCase()
    );
    if (!found) {
      soundError();
      toast(`Barang "${kode}" tidak ditemukan`, 'error');
      setOpnameScan('');
      return;
    }
    soundBeep();
    setLastOpnameScanId(found.id);
    setLastOpnameScanTs(Date.now());
    if (opnameScanMode === 'count') {
      const current = opnameQty[found.id] !== undefined ? Number(opnameQty[found.id]) || 0 : 0;
      const next = current + addQty;
      setOpnameQty((prev) => ({ ...prev, [found.id]: String(next) }));
      toast(`${found.nama} → hitungan fisik: ${next} ${found.satuan}`, 'info');
    } else {
      setTimeout(() => opnameInputRefs.current[found.id]?.focus(), 50);
    }
    setTimeout(() => {
      opnameRowRefs.current[found.id]?.scrollIntoView({ block: 'nearest' });
    }, 30);
    setOpnameScan('');
  };

  const barcodeFilteredProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          p.nama.toLowerCase().includes(bcSearch.toLowerCase()) ||
          p.kode.toLowerCase().includes(bcSearch.toLowerCase())
      ),
    [products, bcSearch]
  );

  const barcodeLabelsToPrint = useMemo(() => {
    const list: Product[] = [];
    for (const p of products) {
      const qty = bcCopies[p.id] || 0;
      for (let i = 0; i < qty; i++) list.push(p);
    }
    return list;
  }, [products, bcCopies]);

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_pos_kasir_${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    soundSuccess();
    toast('Backup JSON berhasil diunduh');
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importBackupJson(String(reader.result || ''));
      if (ok) {
        soundSuccess();
        toast('Data berhasil di-restore!');
      } else {
        soundError();
        toast('File backup tidak valid!', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="tab-rail mb-4 flex flex-wrap gap-1">
        {[
          { id: 'aplikasi', label: 'Aplikasi & Backup', icon: Building2 },
          { id: 'opname', label: 'Stok Opname', icon: ClipboardCheck },
          { id: 'barcode', label: 'Cetak Barcode', icon: Barcode },
          { id: 'printer', label: 'Printer, QRIS & Pajak', icon: Printer },
          { id: 'promo', label: 'Promo & Poin', icon: Gift },
          ...(currentUser?.role === 'Master' || currentUser?.role === 'Supervisor'
            ? [{ id: 'audit', label: 'Audit Log', icon: ShieldAlert }]
            : []),
          { id: 'display', label: 'Display Harga', icon: Monitor },
          { id: 'shift', label: 'Operator & Akses', icon: Shield },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSub(t.id as SetSub)}
              className={`tab-pill flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold ${
                sub === t.id ? 'bg-[var(--accent-primary)] text-white shadow-sm' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="surface-card flex-1 overflow-auto p-6">
        {sub === 'aplikasi' && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div className="space-y-4 text-sm">
              <h2 className="text-lg font-bold">Profil Minimarket / Toko</h2>

              {/* Store Logo Uploader */}
              <div className="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
                {settings.logoDataUrl ? (
                  <img
                    src={settings.logoDataUrl}
                    alt="Logo Toko"
                    className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-bold">Logo Aplikasi &amp; Struk</div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Otomatis diperkecil ke 256×256 px agar ringan. Tampil di Login, Sidebar &amp; Struk.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="ui-btn flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Upload className="h-3.5 w-3.5" /> {settings.logoDataUrl ? 'Ganti Logo' : 'Upload Logo'}
                    </button>
                    {settings.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings({ logoDataUrl: undefined });
                          toast('Logo dikembalikan ke default', 'info');
                        }}
                        className="ui-btn flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Hapus Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Nama Toko</label>
                <input value={settings.namaToko} onChange={(e) => updateSettings({ namaToko: e.target.value })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Alamat Toko</label>
                <input value={settings.alamat} onChange={(e) => updateSettings({ alamat: e.target.value })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">No. Telepon</label>
                <input value={settings.telepon} onChange={(e) => updateSettings({ telepon: e.target.value })} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5" />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Footer Struk</label>
                <textarea value={settings.footerStruk} onChange={(e) => updateSettings({ footerStruk: e.target.value })} rows={2} className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5" />
              </div>
              <button
                onClick={() => {
                  soundSuccess();
                  setSaved(true);
                  toast('Profil toko tersimpan');
                  setTimeout(() => setSaved(false), 1500);
                }}
                className="flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-semibold text-white"
              >
                <Check className="h-4 w-4" /> {saved ? 'Tersimpan!' : 'Simpan Pengaturan'}
              </button>

              {/* Developer / About Card */}
              <div className="mt-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/60 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      Tentang &amp; Pembuat Software
                    </div>
                    <div className="mt-1 text-sm font-bold text-[var(--text-primary)]">
                      Mototanoban Smart Services
                    </div>
                    <div className="mt-0.5 text-[var(--text-secondary)]">
                      Kotamobagu, Sulawesi Utara
                    </div>
                    <div className="font-mono-tabular mt-0.5 font-semibold text-[var(--text-primary)]">
                      Telp / WA: 0851-5652-5848
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openWhatsApp(
                        '085156525848',
                        'Halo Mototanoban Smart Services, saya ingin berkonsultasi terkait aplikasi KasirKu POS.'
                      )
                    }
                    className="ui-btn flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-500"
                  >
                    <MessageCircle className="h-4 w-4" /> Hubungi WA
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-5">
              <h2 className="text-lg font-bold">Backup &amp; Restore Database</h2>
              <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-[var(--accent-primary)]">
                  <Database className="h-4 w-4" />
                  Storage Engine: {isTauriDesktop() ? 'SQLite WAL (Desktop Persistent)' : 'LocalStorage (Browser Mode)'}
                </div>
                {storageInfo && (
                  <div className="font-mono-tabular mt-1.5 space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                    <div className="truncate" title={storageInfo.db_path}>DB: {storageInfo.db_path} ({storageInfo.db_size_kb} KB)</div>
                    <div className="truncate" title={storageInfo.backup_dir}>Backup: {storageInfo.backup_dir}</div>
                  </div>
                )}
              </div>
              {isTauriDesktop() && (
                <div className="text-xs">
                  <label className="mb-1 block text-[var(--text-secondary)]">Folder Backup Disk (kosong = Documents\KasirKu Backups)</label>
                  <input
                    value={settings.backupFolder || ''}
                    onChange={(e) => updateSettings({ backupFolder: e.target.value })}
                    placeholder="Contoh: D:\BackupKasir"
                    className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={async () => {
                    runAutoBackup(true);
                    if (isTauriDesktop()) {
                      try {
                        const savedPath = await writeDesktopBackupFile(
                          `KasirKu-auto-${todayIso()}.json`,
                          exportBackupJson(),
                          settings.backupFolder
                        );
                        void getDesktopStorageInfo(settings.backupFolder).then(setStorageInfo);
                        soundSuccess();
                        toast(`Backup tersimpan ke disk: ${savedPath}`);
                        return;
                      } catch (err) {
                        soundError();
                        toast(`Gagal backup disk: ${String(err)}`, 'error');
                        return;
                      }
                    }
                    soundSuccess();
                    toast('Backup harian berhasil dibuat!');
                  }}
                  className="btn-primary flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
                >
                  <Shield className="h-4 w-4" /> Backup ke Disk Sekarang
                </button>
                <button onClick={handleDownloadBackup} className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500">
                  <Download className="h-4 w-4" /> Download Backup (.json)
                </button>
                <input ref={backupInputRef} type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
                <button onClick={() => backupInputRef.current?.click()} className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold hover:border-[var(--accent-primary)]">
                  <Upload className="h-4 w-4" /> Restore dari File (.json)
                </button>
              </div>

              <div className="pt-2">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Backup Otomatis Harian (7 Hari Terakhir)
                </h3>
                <div className="space-y-1.5 text-xs">
                  {autoBackups.map((bk) => (
                    <div key={bk.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                      <div>
                        <span className="font-mono-tabular font-semibold">{bk.date}</span>
                        <span className="ml-2 text-[var(--text-secondary)]">{bk.time} · {bk.sizeKb} KB</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            const blob = new Blob([bk.json], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `autobackup_${bk.date}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="text-emerald-500 hover:underline"
                        >
                          Unduh
                        </button>
                        <button
                          onClick={() => {
                            if (restoreAutoBackup(bk.id)) {
                              soundSuccess();
                              toast(`Data dipulihkan dari backup ${bk.date}`);
                            }
                          }}
                          className="text-[var(--accent-primary)] hover:underline"
                        >
                          Restore
                        </button>
                        <button onClick={() => deleteAutoBackup(bk.id)} className="text-rose-400 hover:underline">
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                  {autoBackups.length === 0 && (
                    <p className="text-[var(--text-secondary)]">Belum ada riwayat backup otomatis.</p>
                  )}
                </div>
              </div>

              {isTauriDesktop() && storageInfo && storageInfo.backup_files.length > 0 && (
                <div className="pt-2">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    File Backup di Disk ({storageInfo.backup_files.length})
                  </h3>
                  <div className="space-y-1.5 text-xs">
                    {storageInfo.backup_files.slice(0, 8).map((f) => (
                      <div key={f.path} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                        <div className="min-w-0">
                          <span className="font-mono-tabular block truncate font-semibold">{f.filename}</span>
                          <span className="text-[11px] text-[var(--text-secondary)]">{f.modified} · {f.size_kb} KB</span>
                        </div>
                        <button
                          onClick={async () => {
                            try {
                              const content = await readDesktopBackupFile(f.path);
                              if (importBackupJson(content)) {
                                soundSuccess();
                                toast(`Data dipulihkan dari ${f.filename}`);
                              } else {
                                soundError();
                                toast('Format file backup tidak valid', 'error');
                              }
                            } catch (err) {
                              soundError();
                              toast(`Gagal membaca backup: ${String(err)}`, 'error');
                            }
                          }}
                          className="ml-2 shrink-0 font-semibold text-[var(--accent-primary)] hover:underline"
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {sub === 'opname' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Stok Opname &amp; Berita Acara Selisih</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Scan barcode tiap barang untuk audit cepat, atau ubah angka fisik secara manual.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOpnameQty({});
                    setOpnameReason({});
                    setLastOpnameScanId(null);
                    toast('Hitungan opname direset ke stok sistem', 'info');
                  }}
                  className="ui-btn rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-semibold hover:border-[var(--accent-border)]"
                >
                  Reset Hitungan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    let count = 0;
                    for (const p of products) {
                      if (opnameQty[p.id] === undefined) continue;
                      const fisikVal = Number(opnameQty[p.id]);
                      if (!isNaN(fisikVal) && fisikVal !== p.stok) {
                        opnameStock(p.id, fisikVal, opnameReason[p.id] || 'Audit Stok Opname');
                        count++;
                      }
                    }
                    if (count > 0) {
                      setOpnameQty({});
                      setOpnameReason({});
                      soundSuccess();
                      toast(`${count} barang berhasil disesuaikan stoknya!`);
                    } else {
                      toast('Tidak ada selisih stok untuk disimpan.', 'info');
                    }
                  }}
                  className="btn-primary rounded-xl px-3.5 py-2 font-semibold"
                >
                  Simpan Semua Selisih
                </button>
              </div>
            </div>

            {/* Barcode Scanner Bar for Opname Audit */}
            <form
              onSubmit={handleOpnameScanSubmit}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3"
            >
              <Barcode className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
              <input
                value={opnameScan}
                onChange={(e) => setOpnameScan(e.target.value)}
                placeholder="Scan barcode atau ketik Qty*Kode (mis: 5*BRG0002) lalu Enter..."
                className="font-mono-tabular min-w-[220px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
                autoFocus
              />
              <select
                value={opnameScanMode}
                onChange={(e) => setOpnameScanMode(e.target.value as 'count' | 'find')}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold"
              >
                <option value="count">Mode Hitung (+1 per scan)</option>
                <option value="find">Mode Cari &amp; Edit Manual</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white"
              >
                Scan / Audit
              </button>
            </form>

            <div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2">Kode</th>
                    <th className="py-2">Nama Barang</th>
                    <th className="py-2 text-center">Stok Sistem</th>
                    <th className="py-2 text-center">Stok Fisik</th>
                    <th className="py-2 text-center">Selisih</th>
                    <th className="py-2">Alasan</th>
                    <th className="py-2 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {products.map((p) => {
                    const fisikVal = opnameQty[p.id] !== undefined ? Number(opnameQty[p.id]) : p.stok;
                    const diff = fisikVal - p.stok;
                    const isLastScanned = lastOpnameScanId === p.id;
                    return (
                      <tr
                        key={`${p.id}-${isLastScanned ? lastOpnameScanTs : 'row'}`}
                        ref={(el) => {
                          opnameRowRefs.current[p.id] = el;
                        }}
                        className={isLastScanned ? 'animate-flash-green bg-[var(--accent-soft)]/60' : ''}
                      >
                        <td className="font-mono-tabular py-2.5">{p.kode}</td>
                        <td className="py-2.5 font-medium">{p.nama}</td>
                        <td className="font-mono-tabular py-2.5 text-center font-bold">{p.stok}</td>
                        <td className="py-2.5 text-center">
                          <input
                            ref={(el) => {
                              opnameInputRefs.current[p.id] = el;
                            }}
                            type="number"
                            value={opnameQty[p.id] ?? String(p.stok)}
                            onChange={(e) => setOpnameQty({ ...opnameQty, [p.id]: e.target.value })}
                            className="font-mono-tabular w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-center"
                          />
                        </td>
                        <td className={`font-mono-tabular py-2.5 text-center font-bold ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-[var(--text-secondary)]'}`}>
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td className="py-2.5">
                          <input
                            value={opnameReason[p.id] || ''}
                            onChange={(e) => setOpnameReason({ ...opnameReason, [p.id]: e.target.value })}
                            placeholder="Rusak / Hilang / Hitung ulang"
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1"
                          />
                        </td>
                        <td className="py-2.5 text-center">
                          <button
                            disabled={diff === 0}
                            onClick={() => {
                              opnameStock(p.id, fisikVal, opnameReason[p.id] || 'Penyesuaian Opname');
                              setOpnameQty((prev) => {
                                const next = { ...prev };
                                delete next[p.id];
                                return next;
                              });
                              setOpnameReason((prev) => {
                                const next = { ...prev };
                                delete next[p.id];
                                return next;
                              });
                              soundSuccess();
                              toast(`Stok ${p.nama} disesuaikan (${p.stok} → ${fisikVal})`);
                            }}
                            className="rounded-lg bg-[var(--accent-primary)] px-3 py-1 font-semibold text-white disabled:opacity-30"
                          >
                            Simpan
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {opnameRecords.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-bold">Riwayat Opname Terakhir</h3>
                <div className="space-y-1.5 text-xs">
                  {opnameRecords.slice(0, 8).map((r) => (
                    <div key={r.id} className="flex justify-between rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2">
                      <span>{r.tanggal} {r.waktu} • <strong>{r.nama}</strong> ({r.alasan})</span>
                      <span className="font-mono-tabular">
                        {r.stokSistem} &rarr; {r.stokFisik} ({r.selisih >= 0 ? `+${r.selisih}` : r.selisih} | {formatRp(r.nilaiSelisih)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {sub === 'barcode' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Cetak Label Barcode Asli (Code128 / EAN-13)</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Pilih jumlah stiker per barang, atur template kertas, lalu klik Cetak ({barcodeLabelsToPrint.length} label siap cetak)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={bcTemplate}
                  onChange={(e) => setBcTemplate(e.target.value as LabelTemplate)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-medium"
                >
                  <option value="33x15mm">Thermal 33x15mm (2 Kolom)</option>
                  <option value="50x30mm">Thermal 50x30mm (1 Kolom)</option>
                  <option value="A4">Kertas Stiker A4 (Grid 4 Kolom)</option>
                </select>
                <button
                  disabled={barcodeLabelsToPrint.length === 0}
                  onClick={() => triggerPrint('barcode')}
                  className="flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-semibold text-white disabled:opacity-40"
                >
                  <Printer className="h-4 w-4" /> Cetak {barcodeLabelsToPrint.length} Label
                </button>
              </div>
            </div>

            {/* Label Display Options & Bulk Quantity */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs">
              {[
                { key: 'showStore', label: 'Nama Toko' },
                { key: 'showName', label: 'Nama Barang' },
                { key: 'showPrice', label: 'Harga Jual' },
                { key: 'showCode', label: 'Angka Kode' },
              ].map((opt) => (
                <label key={opt.key} className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={bcOpts[opt.key as keyof typeof bcOpts]}
                    onChange={(e) => setBcOpts({ ...bcOpts, [opt.key]: e.target.checked })}
                  />
                  {opt.label}
                </label>
              ))}
              <div className="h-4 w-px bg-[var(--border-subtle)]" />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[var(--text-secondary)]">Set Semua:</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={bulkBcQty}
                  onChange={(e) => setBulkBcQty(e.target.value)}
                  className="font-mono-tabular w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-center font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const qty = Math.min(100, Math.max(0, Number(bulkBcQty) || 0));
                    const next: Record<string, number> = { ...bcCopies };
                    for (const p of barcodeFilteredProducts) next[p.id] = qty;
                    setBcCopies(next);
                    toast(`Jumlah cetak ${barcodeFilteredProducts.length} barang diset ke ${qty}`, 'info');
                  }}
                  className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 font-semibold text-white"
                >
                  Terapkan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, number> = { ...bcCopies };
                    for (const p of barcodeFilteredProducts) next[p.id] = Math.min(100, Math.max(0, p.stok));
                    setBcCopies(next);
                    toast('Jumlah cetak disesuaikan dengan stok masing-masing barang', 'info');
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-semibold hover:border-[var(--accent-border)]"
                >
                  Sesuai Stok
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBcCopies({});
                    toast('Semua jumlah cetak direset ke 0', 'info');
                  }}
                  className="rounded-lg border border-rose-500/30 px-2.5 py-1 font-semibold text-rose-400 hover:bg-rose-500/10"
                >
                  Reset (0)
                </button>
              </div>
              <input
                value={bcSearch}
                onChange={(e) => setBcSearch(e.target.value)}
                placeholder="Filter barang..."
                className="ml-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 outline-none"
              />
            </div>

            {/* Product Selector + Qty Copies */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="max-h-80 overflow-auto rounded-xl border border-[var(--border-subtle)] lg:col-span-5">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                    <tr><th className="px-3 py-2">Barang</th><th className="px-3 py-2 text-center">Jumlah Cetak</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {barcodeFilteredProducts.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2">
                            <div className="font-semibold">{p.nama}</div>
                            <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">{p.kode}</div>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={bcCopies[p.id] ?? 0}
                              onChange={(e) => setBcCopies({ ...bcCopies, [p.id]: Math.max(0, Number(e.target.value) || 0) })}
                              className="font-mono-tabular w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-center"
                            />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {/* Live Print Preview + Actual #print-barcode target */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-100 p-4 lg:col-span-7">
                <div className="mb-2 text-xs font-semibold text-slate-600">Preview Label Siap Scan ({bcTemplate})</div>
                <div
                  id="print-barcode"
                  className={`grid gap-2 ${
                    bcTemplate === '33x15mm'
                      ? 'grid-cols-2'
                      : bcTemplate === '50x30mm'
                        ? 'grid-cols-2 sm:grid-cols-3'
                        : 'grid-cols-4'
                  }`}
                >
                  {barcodeLabelsToPrint.map((p, idx) => (
                    <div
                      key={`${p.id}-${idx}`}
                      className="flex flex-col items-center justify-center rounded border border-dashed border-slate-300 bg-white p-2 text-center text-black"
                    >
                      {bcOpts.showStore && <div className="text-[8px] font-bold uppercase tracking-wider text-slate-600">{settings.namaToko}</div>}
                      {bcOpts.showName && <div className="w-full truncate text-[10px] font-bold">{p.nama}</div>}
                      <BarcodeSvg
                        value={p.kode}
                        height={bcTemplate === '33x15mm' ? 24 : 34}
                        width={bcTemplate === '33x15mm' ? 1.1 : 1.3}
                        displayValue={bcOpts.showCode}
                        fontSize={9}
                      />
                      {bcOpts.showPrice && <div className="font-mono text-xs font-bold">{formatRp(p.hargaJual)}</div>}
                    </div>
                  ))}
                  {barcodeLabelsToPrint.length === 0 && (
                    <div className="col-span-full py-12 text-center text-xs text-slate-500">
                      Isi jumlah cetak (&gt; 0) pada daftar barang di sebelah kiri.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {sub === 'printer' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 text-sm">
            <h2 className="text-lg font-bold">Pengaturan Printer &amp; Pajak (PPN)</h2>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Ukuran Kertas Struk Default</label>
              <select
                value={settings.ukuranKertas}
                onChange={(e) => updateSettings({ ukuranKertas: e.target.value as PaperSize })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
              >
                <option value="58mm">Thermal Kecil (58mm)</option>
                <option value="80mm">Thermal Sedang (80mm)</option>
                <option value="A4">Faktur Besar (A4)</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5">
              <input
                type="checkbox"
                checked={settings.autoPrintSilent !== false}
                onChange={(e) => updateSettings({ autoPrintSilent: e.target.checked })}
                className="mt-0.5 h-4 w-4"
              />
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Cetak Otomatis Tanpa Dialog (Silent Print)
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Saat aktif di aplikasi desktop <strong>KasirKu.exe</strong>, struk langsung tercetak ke printer default tanpa membuka form pilih printer.
                  {!isTauriDesktop() && ' (Di mode browser web, dialog print browser tetap dipakai.)'}
                </div>
              </div>
            </label>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs text-[var(--text-secondary)]">Printer Tujuan</label>
                {isTauriDesktop() && (
                  <button
                    type="button"
                    onClick={() => void listInstalledPrinters().then(setPrinters)}
                    className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Refresh Daftar Printer
                  </button>
                )}
              </div>
              <select
                value={settings.printerName || ''}
                onChange={(e) => updateSettings({ printerName: e.target.value })}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
              >
                <option value="">Default Printer Windows</option>
                {printers.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Mode Cetak Desktop</label>
                <select
                  value={settings.printMode || 'gdi'}
                  onChange={(e) => updateSettings({ printMode: e.target.value as 'gdi' | 'escpos' })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-semibold"
                >
                  <option value="gdi">Standard Windows GDI (Driver)</option>
                  <option value="escpos">Thermal ESC/POS Raw (USB/Laci Kas)</option>
                </select>
              </div>
              <div className="flex flex-col justify-center gap-2 pt-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings.autoCutPaper !== false}
                    onChange={(e) => updateSettings({ autoCutPaper: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span>Auto-Cut Kertas (ESC/POS)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.autoOpenDrawer)}
                    onChange={(e) => updateSettings({ autoOpenDrawer: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span>Buka Laci Kas saat Tunai</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={testingPrint}
                onClick={async () => {
                  setTestingPrint(true);
                  try {
                    const sample = sales[0] || {
                      id: 'test',
                      faktur: 'TEST-PRINT',
                      tanggal: todayIso(),
                      waktu: '12:00',
                      jenisBayar: 'Tunai' as const,
                      metodeBayar: 'Tunai' as const,
                      nhari: 0,
                      jatuhTempo: todayIso(),
                      pelanggan: 'Test Print',
                      sales: '-',
                      items: [
                        {
                          productId: 't1',
                          kode: 'TEST',
                          nama: 'CONTOH BARANG TEST',
                          satuan: 'PCS',
                          qty: 1,
                          hargaBeli: 5000,
                          hargaJual: 10000,
                          diskonPersen: 0,
                          total: 10000,
                        },
                      ],
                      subtotal: 10000,
                      diskonPersen: 0,
                      diskonNominal: 0,
                      pajakNominal: 0,
                      total: 10000,
                      bayar: 10000,
                      kembali: 0,
                      terbayar: 10000,
                      status: 'Lunas' as const,
                      operator: 'System Test',
                    };
                    const res = await printSaleReceipt(sample, settings);
                    soundSuccess();
                    toast(
                      res.mode === 'silent'
                        ? `Test print dikirim ke ${res.printer || 'Default Printer'}`
                        : 'Dialog test print browser dibuka'
                    );
                  } catch (err) {
                    soundError();
                    toast(`Test print gagal: ${String(err)}`, 'error');
                  } finally {
                    setTestingPrint(false);
                  }
                }}
                className="ui-btn flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold hover:border-[var(--accent-border)] disabled:opacity-50"
              >
                <Printer className="h-4 w-4" /> {testingPrint ? 'Mencetak...' : 'Test Print Struk'}
              </button>
              {isTauriDesktop() && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const pr = await openCashDrawer(settings);
                      soundSuccess();
                      toast(`Perintah buka laci kas dikirim ke ${pr}`);
                    } catch (err) {
                      soundError();
                      toast(`Gagal buka laci kas: ${String(err)}`, 'error');
                    }
                  }}
                  className="ui-btn flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold hover:border-[var(--accent-border)]"
                >
                  Test Buka Laci Kas
                </button>
              )}
            </div>

            <div className="h-px bg-[var(--border-subtle)]" />

            <label className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <input
                type="checkbox"
                checked={settings.pajakAktif}
                onChange={(e) => updateSettings({ pajakAktif: e.target.checked })}
                className="h-4 w-4"
              />
              <span>Aktifkan PPN otomatis ({settings.pajakPersen}%) di Kasir</span>
            </label>
          </div>
          <QrisSettingsCard />
          </div>
        )}

        {sub === 'display' && (
          <div className="mx-auto max-w-xl text-center">
            <h2 className="mb-2 text-xl font-bold">Display Cek Harga</h2>
            <p className="mb-4 text-xs text-[var(--text-secondary)]">Scan barcode barang untuk menampilkan harga ke pelanggan</p>
            <form onSubmit={handleCheckPrice} className="mb-6">
              <input
                value={displayCode}
                onChange={(e) => setDisplayCode(e.target.value)}
                placeholder="Scan barcode atau ketik kode/nama barang..."
                className="font-mono-tabular w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-4 text-center text-lg outline-none focus:border-[var(--accent-primary)]"
                autoFocus
              />
            </form>
            {displayProd ? (
              <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-8">
                <div className="text-xs text-[var(--text-secondary)]">{displayProd.kode} • Stok: {displayProd.stok} {displayProd.satuan}</div>
                <div className="mt-2 text-2xl font-bold">{displayProd.nama}</div>
                <div className="font-mono-tabular mt-4 text-5xl font-bold text-emerald-400">{formatRp(displayProd.hargaJual)}</div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-subtle)] p-8 text-sm text-rose-400">Barang tidak ditemukan.</div>
            )}
          </div>
        )}

        {sub === 'promo' && <PromoPointsManager />}
        {sub === 'audit' && <AuditLogView />}
        {sub === 'shift' && <OperatorManager />}
      </div>
    </div>
  );
};
