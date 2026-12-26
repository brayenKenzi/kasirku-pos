import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';
import { formatRp } from '../lib/format';
import { buildDynamicQris, isValidQrisPayload, parseQrisMerchantName } from '../lib/qris';
import type { StoreSettings } from '../types/pos';

interface QrisDisplayProps {
  settings: StoreSettings;
  amount: number;
  size?: number;
}

export const QrisDisplay: React.FC<QrisDisplayProps> = ({ settings, amount, size = 196 }) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  const canUseDynamic = Boolean(
    settings.qrisPayload &&
      isValidQrisPayload(settings.qrisPayload) &&
      (settings.qrisMode === 'dynamic_payload' || !settings.qrisImageDataUrl)
  );

  const dynamicPayload = useMemo(() => {
    if (!canUseDynamic || !settings.qrisPayload) return '';
    return buildDynamicQris(settings.qrisPayload, amount);
  }, [canUseDynamic, settings.qrisPayload, amount]);

  const merchantName = useMemo(
    () => (settings.qrisPayload ? parseQrisMerchantName(settings.qrisPayload) : null),
    [settings.qrisPayload]
  );

  useEffect(() => {
    let active = true;
    if (!dynamicPayload) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(dynamicPayload, {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [dynamicPayload, size]);

  if (canUseDynamic && dataUrl) {
    return (
      <div className="mb-4 flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
        <div className="mb-2 flex items-center gap-2">
          <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            QRIS Dinamis
          </span>
          {merchantName && <span className="text-xs font-bold">{merchantName}</span>}
        </div>
        <img src={dataUrl} alt="QRIS Dinamis" style={{ width: size, height: size }} className="rounded-lg" />
        <div className="mt-2 text-center">
          <div className="font-mono text-base font-bold text-slate-900">{formatRp(amount)}</div>
          <div className="text-[11px] text-slate-500">Nominal otomatis terisi saat pelanggan scan</div>
        </div>
      </div>
    );
  }

  if (settings.qrisImageDataUrl) {
    return (
      <div className="mb-4 flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
        <span className="mb-2 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          QRIS Statis
        </span>
        <img
          src={settings.qrisImageDataUrl}
          alt="QRIS Statis"
          style={{ maxWidth: size, maxHeight: size }}
          className="rounded-lg object-contain"
        />
        <div className="mt-2 text-center">
          <div className="font-mono text-base font-bold text-slate-900">{formatRp(amount)}</div>
          <div className="text-[11px] text-slate-500">Minta pelanggan memasukkan nominal secara manual</div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-col items-center rounded-2xl bg-white p-4 text-center text-slate-900">
      <QrCode className="h-24 w-24 text-slate-400" />
      <span className="mt-2 text-xs font-bold">Scan QRIS senilai {formatRp(amount)}</span>
      <span className="mt-1 text-[11px] text-slate-500">
        Belum dikonfigurasi — atur QRIS Statis / Dinamis di <strong>Pengaturan &rarr; Printer, QRIS &amp; Pajak</strong>.
      </span>
    </div>
  );
};
