import React from 'react';
import { formatRp } from '../lib/format';
import { useAppStore } from '../store/useAppStore';

export const ReceiptThermal: React.FC = () => {
  const { lastPrintedSale, lastPrintedPurchase, printDocMode, settings } = useAppStore();

  // Formal A4 Purchase Note / PO
  if (printDocMode === 'a4_purchase' && lastPrintedPurchase) {
    const p = lastPrintedPurchase;
    const subTotal = p.items.reduce((a, b) => a + b.total, 0);
    return (
      <div id="print-receipt" className="hidden w-full max-w-3xl bg-white p-8 font-sans text-xs text-black">
        <div className="mb-6 flex items-start justify-between border-b-2 border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            {settings.logoDataUrl && (
              <img src={settings.logoDataUrl} alt="Logo" className="h-14 w-14 object-contain" />
            )}
            <div>
              <div className="text-xl font-bold uppercase tracking-wide">{settings.namaToko}</div>
              <div className="text-slate-600">{settings.alamat}</div>
              <div className="text-slate-600">Telp: {settings.telepon}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold uppercase text-teal-800">Nota Pembelian / PO</div>
            <div className="font-mono text-sm font-bold">{p.faktur}</div>
            <div className="text-slate-600">{p.tanggal} {p.waktu}</div>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-4 text-xs">
          <div className="rounded border border-slate-300 p-3">
            <div className="font-bold uppercase text-slate-500">Suplier</div>
            <div className="mt-0.5 text-sm font-bold">{p.suplier || '-'}</div>
          </div>
          <div className="rounded border border-slate-300 p-3">
            <div className="font-bold uppercase text-slate-500">Pembayaran</div>
            <div className="mt-0.5 font-semibold">
              {p.jenisBayar} {p.jenisBayar === 'Kredit' ? `(Jatuh Tempo: ${p.jatuhTempo})` : ''}
            </div>
            <div>Status: <strong>{p.status}</strong> · Admin: {p.operator}</div>
          </div>
        </div>

        <table className="mb-5 w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-2 py-2 text-center">No</th>
              <th className="border border-slate-400 px-2 py-2 text-left">Kode</th>
              <th className="border border-slate-400 px-2 py-2 text-left">Nama Barang</th>
              <th className="border border-slate-400 px-2 py-2 text-center">Qty</th>
              <th className="border border-slate-400 px-2 py-2 text-center">Satuan</th>
              <th className="border border-slate-400 px-2 py-2 text-right">Harga Beli</th>
              <th className="border border-slate-400 px-2 py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {p.items.map((item, idx) => (
              <tr key={`${item.productId}-${item.satuan}-${idx}`}>
                <td className="border border-slate-400 px-2 py-1.5 text-center">{idx + 1}</td>
                <td className="border border-slate-400 px-2 py-1.5 font-mono">{item.kode}</td>
                <td className="border border-slate-400 px-2 py-1.5 font-medium">{item.nama}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">{item.qty}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-center">{item.satuan}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatRp(item.hargaBeli)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono font-bold">{formatRp(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mb-10 flex justify-end">
          <div className="w-64 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-mono">{formatRp(subTotal)}</span>
            </div>
            {(p.diskonNominal || 0) > 0 && (
              <div className="flex justify-between">
                <span>Diskon Nota</span>
                <span className="font-mono">-{formatRp(p.diskonNominal || 0)}</span>
              </div>
            )}
            {(p.ongkir || 0) > 0 && (
              <div className="flex justify-between">
                <span>Ongkos Kirim</span>
                <span className="font-mono">{formatRp(p.ongkir || 0)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-800 pt-1 text-sm font-bold">
              <span>TOTAL</span>
              <span className="font-mono">{formatRp(p.total)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
          <div>
            <div className="mb-14">Dibuat Oleh (Admin / Gudang),</div>
            <div className="mx-auto w-44 border-t border-slate-800 pt-1 font-semibold">{p.operator}</div>
          </div>
          <div>
            <div className="mb-14">Diserahkan Oleh (Suplier),</div>
            <div className="mx-auto w-44 border-t border-slate-800 pt-1 font-semibold">{p.suplier || '...................'}</div>
          </div>
        </div>
      </div>
    );
  }

  if (!lastPrintedSale) return null;

  // Formal A4 Wholesale Sales Invoice
  if (printDocMode === 'a4_sale' || settings.ukuranKertas === 'A4') {
    const s = lastPrintedSale;
    return (
      <div id="print-receipt" className="hidden w-full max-w-3xl bg-white p-8 font-sans text-xs text-black">
        <div className="mb-6 flex items-start justify-between border-b-2 border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            {settings.logoDataUrl && (
              <img src={settings.logoDataUrl} alt="Logo" className="h-14 w-14 object-contain" />
            )}
            <div>
              <div className="text-xl font-bold uppercase tracking-wide">{settings.namaToko}</div>
              <div className="text-slate-600">{settings.alamat}</div>
              <div className="text-slate-600">Telp: {settings.telepon}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold uppercase text-teal-800">Faktur Penjualan</div>
            <div className="font-mono text-sm font-bold">{s.faktur}</div>
            <div className="text-slate-600">{s.tanggal} {s.waktu}</div>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-4 text-xs">
          <div className="rounded border border-slate-300 p-3">
            <div className="font-bold uppercase text-slate-500">Kepada Yth.</div>
            <div className="mt-0.5 text-sm font-bold">{s.pelanggan}</div>
            {s.sales && s.sales !== '-' && <div className="text-slate-600">Sales: {s.sales}</div>}
          </div>
          <div className="rounded border border-slate-300 p-3">
            <div className="font-bold uppercase text-slate-500">Detail Pembayaran</div>
            <div className="mt-0.5 font-semibold">
              {s.metodeBayar} {s.jenisBayar === 'Kredit' ? `(Jatuh Tempo: ${s.jatuhTempo})` : ''}
            </div>
            <div>Status: <strong>{s.status}</strong> · Kasir: {s.operator}</div>
          </div>
        </div>

        <table className="mb-5 w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-2 py-2 text-center">No</th>
              <th className="border border-slate-400 px-2 py-2 text-left">Kode</th>
              <th className="border border-slate-400 px-2 py-2 text-left">Nama Barang</th>
              <th className="border border-slate-400 px-2 py-2 text-center">Qty</th>
              <th className="border border-slate-400 px-2 py-2 text-center">Satuan</th>
              <th className="border border-slate-400 px-2 py-2 text-right">Harga</th>
              <th className="border border-slate-400 px-2 py-2 text-center">Disc</th>
              <th className="border border-slate-400 px-2 py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {s.items.map((item, idx) => (
              <tr key={`${item.productId}-${item.satuan}-${idx}`}>
                <td className="border border-slate-400 px-2 py-1.5 text-center">{idx + 1}</td>
                <td className="border border-slate-400 px-2 py-1.5 font-mono">{item.kode}</td>
                <td className="border border-slate-400 px-2 py-1.5 font-medium">{item.nama}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">{item.qty}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-center">{item.satuan}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">{formatRp(item.hargaJual)}</td>
                <td className="border border-slate-400 px-2 py-1.5 text-center font-mono">
                  {item.diskonPersen > 0 ? `${item.diskonPersen}%` : '-'}
                </td>
                <td className="border border-slate-400 px-2 py-1.5 text-right font-mono font-bold">{formatRp(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mb-8 flex items-start justify-between gap-6">
          <div className="max-w-xs text-[11px] text-slate-600">
            <div className="font-bold text-slate-800">Catatan:</div>
            <div>{settings.footerStruk}</div>
          </div>
          <div className="w-64 space-y-1 text-xs">
            <div className="flex justify-between">
              <span>Sub Total</span>
              <span className="font-mono">{formatRp(s.subtotal)}</span>
            </div>
            {s.diskonNominal > 0 && (
              <div className="flex justify-between">
                <span>Diskon ({s.diskonPersen}%)</span>
                <span className="font-mono">-{formatRp(s.diskonNominal)}</span>
              </div>
            )}
            {(s.potonganPoin || 0) > 0 && (
              <div className="flex justify-between">
                <span>Potongan Poin</span>
                <span className="font-mono">-{formatRp(s.potonganPoin || 0)}</span>
              </div>
            )}
            {s.pajakNominal > 0 && (
              <div className="flex justify-between">
                <span>PPN</span>
                <span className="font-mono">{formatRp(s.pajakNominal)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-800 pt-1 text-sm font-bold">
              <span>GRAND TOTAL</span>
              <span className="font-mono">{formatRp(s.total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Bayar ({s.metodeBayar})</span>
              <span className="font-mono">{formatRp(s.bayar)}</span>
            </div>
            <div className="flex justify-between">
              <span>Kembali</span>
              <span className="font-mono">{formatRp(s.kembali)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 pt-4 text-center text-xs">
          <div>
            <div className="mb-14">Penerima / Pelanggan,</div>
            <div className="mx-auto w-44 border-t border-slate-800 pt-1 font-semibold">{s.pelanggan}</div>
          </div>
          <div>
            <div className="mb-14">Hormat Kami / Kasir,</div>
            <div className="mx-auto w-44 border-t border-slate-800 pt-1 font-semibold">{s.operator}</div>
          </div>
        </div>
      </div>
    );
  }

  // Thermal Receipt (58mm / 80mm)
  const widthClass = settings.ukuranKertas === '58mm' ? 'w-[58mm] text-[10px]' : 'w-[80mm] text-xs';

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
        {lastPrintedSale.items.map((item, i) => (
          <div key={`${item.productId}-${item.satuan}-${i}`}>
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
      {(lastPrintedSale.potonganPoin || 0) > 0 && (
        <div className="flex justify-between">
          <span>Potongan Poin</span>
          <span>-{formatRp(lastPrintedSale.potonganPoin || 0)}</span>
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
