import React from 'react';
import { formatRp } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

export const ReceiptThermal: React.FC = () => {
  const { lastPrintedSale, settings } = useAppStore();
  if (!lastPrintedSale) return null;

  const widthClass =
    settings.ukuranKertas === '58mm'
      ? 'w-[58mm] text-[10px]'
      : settings.ukuranKertas === '80mm'
        ? 'w-[80mm] text-xs'
        : 'w-full max-w-2xl text-sm';

  return (
    <div id="print-receipt" className={`hidden bg-white p-3 font-mono text-black ${widthClass}`}>
      <div className="mb-2 text-center">
        {settings.logoDataUrl && (
          <img
            src={settings.logoDataUrl}
            alt="Logo Toko"
            className="mx-auto mb-1.5 h-10 w-10 object-contain grayscale"
          />
        )}
        <div className="text-sm font-bold uppercase">{settings.namaToko}</div>
        <div>{settings.alamat}</div>
        <div>Telp: {settings.telepon}</div>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between">
        <span>{lastPrintedSale.faktur}</span>
        <span>{lastPrintedSale.tanggal} {lastPrintedSale.waktu}</span>
      </div>
      <div>Kasir: {lastPrintedSale.operator}</div>
      <div>Pelanggan: {lastPrintedSale.pelanggan}</div>
      <div className="my-2 border-t border-dashed border-black" />

      <div className="space-y-1">
        {lastPrintedSale.items.map((item) => (
          <div key={item.productId}>
            <div className="font-semibold">{item.nama}</div>
            <div className="flex justify-between">
              <span>
                {item.qty} {item.satuan} x {formatRp(item.hargaJual)}
                {item.diskonPersen > 0 ? ` (-${item.diskonPersen}%)` : ''}
              </span>
              <span>{formatRp(item.total)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between">
        <span>Sub Total</span>
        <span>{formatRp(lastPrintedSale.subtotal)}</span>
      </div>
      {lastPrintedSale.diskonNominal > 0 && (
        <div className="flex justify-between">
          <span>Diskon ({lastPrintedSale.diskonPersen}%)</span>
          <span>-{formatRp(lastPrintedSale.diskonNominal)}</span>
        </div>
      )}
      {lastPrintedSale.pajakNominal > 0 && (
        <div className="flex justify-between">
          <span>PPN</span>
          <span>{formatRp(lastPrintedSale.pajakNominal)}</span>
        </div>
      )}
      <div className="flex justify-between font-bold">
        <span>GRAND TOTAL</span>
        <span>{formatRp(lastPrintedSale.total)}</span>
      </div>
      {lastPrintedSale.splitPayments && lastPrintedSale.splitPayments.length > 0 ? (
        lastPrintedSale.splitPayments.map((sp, i) => (
          <div key={i} className="flex justify-between">
            <span>Bayar ({sp.method})</span>
            <span>{formatRp(sp.amount)}</span>
          </div>
        ))
      ) : (
        <div className="flex justify-between">
          <span>Bayar ({lastPrintedSale.metodeBayar})</span>
          <span>{formatRp(lastPrintedSale.bayar)}</span>
        </div>
      )}
      <div className="flex justify-between">
        <span>Kembali</span>
        <span>{formatRp(lastPrintedSale.kembali)}</span>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="text-center">{settings.footerStruk}</div>
    </div>
  );
};
