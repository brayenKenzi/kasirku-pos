import React from 'react';
import { formatRp } from '../lib/audio';
import { usePosStore } from '../store/usePosStore';

export const ReceiptPrint: React.FC = () => {
  const { lastReceipt, currentUser } = usePosStore();
  if (!lastReceipt) return null;

  const { response, items, customerName, paymentMethod, paidAmount } = lastReceipt;

  return (
    <div id="thermal-receipt" className="hidden p-4 font-mono text-xs text-black print:block">
      <div className="mb-2 text-center">
        <div className="text-sm font-bold">POS KASIR MODERN</div>
        <div>Jl. Contoh Toko No. 123</div>
        <div>Telp: 0812-3456-7890</div>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between">
        <span>No: {response.invoice_no}</span>
        <span>{new Date(response.created_at).toLocaleTimeString('id-ID')}</span>
      </div>
      <div>Kasir: {currentUser?.name}</div>
      <div>Pelanggan: {customerName}</div>
      <div className="my-2 border-t border-dashed border-black" />

      <div className="space-y-1">
        {items.map((item) => (
          <div key={item.product.id}>
            <div>{item.product.name}</div>
            <div className="flex justify-between">
              <span>
                {item.qty} x {formatRp(item.product.base_price)}
              </span>
              <span>{formatRp(item.qty * item.product.base_price)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="my-2 border-t border-dashed border-black" />
      <div className="flex justify-between font-bold">
        <span>TOTAL</span>
        <span>{formatRp(response.total)}</span>
      </div>
      <div className="flex justify-between">
        <span>Bayar ({paymentMethod})</span>
        <span>{formatRp(paidAmount)}</span>
      </div>
      <div className="flex justify-between">
        <span>Kembali</span>
        <span>{formatRp(response.change_amount)}</span>
      </div>
      <div className="my-2 border-t border-dashed border-black" />
      <div className="text-center">Terima kasih atas kunjungan Anda!</div>
    </div>
  );
};
