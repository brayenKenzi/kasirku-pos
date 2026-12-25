import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, QrCode, Printer, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatRp, soundError, soundSuccess } from '../lib/audio';
import { usePosStore } from '../store/usePosStore';
import type { PaymentInput } from '../types';

interface CheckoutModalProps {
  total: number;
  subtotal: number;
  taxAmount: number;
  onClose: () => void;
  onSuccess: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  total,
  subtotal,
  taxAmount,
  onClose,
  onSuccess,
}) => {
  const { cart, customerName, globalDiscount, currentUser, activeShift, clearCart, setLastReceipt } =
    usePosStore();
  const [method, setMethod] = useState<PaymentInput['method']>('TUNAI');
  const [cashInput, setCashInput] = useState<string>(String(total));
  const [refNo, setRefNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const paidAmount = method === 'TUNAI' ? parseInt(cashInput.replace(/\D/g, ''), 10) || 0 : total;
  const changeAmount = Math.max(0, paidAmount - total);

  const smartSuggestions = useMemo(() => {
    const set = new Set<number>([total]);
    const steps = [10000, 20000, 50000, 100000];
    for (const s of steps) {
      const rounded = Math.ceil(total / s) * s;
      if (rounded > total) set.add(rounded);
    }
    return Array.from(set).slice(0, 4);
  }, [total]);

  const handlePay = async () => {
    if (method === 'TUNAI' && paidAmount < total) {
      soundError();
      return;
    }
    if (!currentUser || !activeShift) return;

    setLoading(true);
    try {
      const res = await api.checkout({
        shift_id: activeShift.id,
        user_id: currentUser.id,
        customer_name: customerName,
        items: cart.map((c) => ({
          product_id: c.product.id,
          product_name: c.product.name,
          qty: c.qty,
          unit_price: c.product.base_price,
          cost_price: c.product.cost_price,
          discount: c.discount,
          note: c.note,
        })),
        subtotal,
        global_discount: globalDiscount,
        tax_amount: taxAmount,
        total,
        payments: [{ method, amount: paidAmount, reference_no: refNo }],
        change_amount: changeAmount,
      });

      setLastReceipt({
        response: res,
        items: cart,
        customerName,
        paymentMethod: method,
        paidAmount,
      });

      soundSuccess();
      setDone(true);
      setTimeout(() => {
        clearCart();
        onSuccess();
        onClose();
      }, 700);
    } catch (err) {
      soundError();
      alert(String(err));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md">
        <div className="flex flex-col items-center rounded-2xl border border-emerald-500/30 bg-[var(--bg-surface)] p-8 text-center shadow-2xl">
          <CheckCircle2 className="mb-3 h-16 w-16 text-emerald-500" />
          <h3 className="text-xl font-bold">Pembayaran Lunas!</h3>
          {changeAmount > 0 && (
            <p className="font-mono-tabular mt-2 text-lg font-semibold text-emerald-400">
              Kembalian: {formatRp(changeAmount)}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-lg font-bold">Pembayaran (Smart Checkout)</h2>
            <p className="text-xs text-[var(--text-secondary)]">Pelanggan: {customerName}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-[var(--bg-elevated)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="space-y-2 border-b border-[var(--border-subtle)] p-5 md:col-span-5 md:border-r md:border-b-0">
            {[
              { id: 'TUNAI', label: 'Tunai (Cash)', icon: Banknote },
              { id: 'QRIS', label: 'QRIS Dinamis', icon: QrCode },
              { id: 'DEBIT', label: 'Kartu Debit / EDC', icon: CreditCard },
              { id: 'TRANSFER', label: 'Transfer Bank', icon: CreditCard },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => setMethod(m.id as PaymentInput['method'])}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                    method === m.id
                      ? 'border-[var(--accent-primary)] bg-indigo-500/15 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between p-6 md:col-span-7">
            <div>
              <div className="mb-4 rounded-xl bg-[var(--bg-elevated)] p-4">
                <div className="text-xs text-[var(--text-secondary)]">Total Tagihan</div>
                <div className="font-mono-tabular text-3xl font-bold text-[var(--text-primary)]">
                  {formatRp(total)}
                </div>
              </div>

              {method === 'TUNAI' ? (
                <>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    Uang Diterima (Rp)
                  </label>
                  <input
                    type="number"
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    className="font-mono-tabular mb-3 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-xl font-bold outline-none focus:border-[var(--accent-primary)]"
                    autoFocus
                  />
                  <div className="mb-4 grid grid-cols-2 gap-2">
                    {smartSuggestions.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCashInput(String(amt))}
                        className="font-mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
                      >
                        {amt === total ? `Uang Pas (${formatRp(amt)})` : formatRp(amt)}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-4 py-3">
                    <span className="text-sm text-[var(--text-secondary)]">Kembalian</span>
                    <span className="font-mono-tabular text-lg font-bold text-emerald-400">
                      {formatRp(changeAmount)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  {method === 'QRIS' && (
                    <div className="flex flex-col items-center rounded-xl border border-[var(--border-subtle)] bg-white p-4 text-slate-900">
                      <QrCode className="h-28 w-28" />
                      <span className="mt-2 text-xs font-semibold">Scan QRIS untuk membayar {formatRp(total)}</span>
                    </div>
                  )}
                  <input
                    type="text"
                    placeholder="Nomor Referensi / Approval Code (opsional)"
                    value={refNo}
                    onChange={(e) => setRefNo(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              )}
            </div>

            <div className="mt-6 flex gap-2">
              <button
                onClick={handlePay}
                disabled={loading || (method === 'TUNAI' && paidAmount < total)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-3.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-40"
              >
                <Printer className="h-4 w-4" />
                {loading ? 'Memproses...' : 'Selesaikan & Cetak Struk'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
