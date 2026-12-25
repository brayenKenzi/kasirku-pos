import React, { useState } from 'react';
import { PackagePlus, Plus, Minus, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatRp, soundSuccess } from '../lib/audio';
import type { Product } from '../types';

interface ProductsViewProps {
  products: Product[];
  onRefresh: () => void;
}

export const ProductsView: React.FC<ProductsViewProps> = ({ products, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    sku: '',
    barcode: '',
    name: '',
    category: 'Minuman',
    unit: 'pcs',
    base_price: '',
    cost_price: '',
    stock_qty: '10',
    min_stock: '5',
  });

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      p.barcode.includes(search)
  );

  const handleAdjustStock = async (id: string, delta: number) => {
    await api.adjustStock(id, delta, delta > 0 ? 'IN' : 'OPNAME', 'Penyesuaian cepat');
    soundSuccess();
    onRefresh();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createProduct({
      sku: form.sku || `SKU-${Date.now().toString().slice(-4)}`,
      barcode: form.barcode || `${Date.now()}`,
      name: form.name,
      category: form.category,
      unit: form.unit,
      base_price: parseInt(form.base_price, 10) || 0,
      cost_price: parseInt(form.cost_price, 10) || 0,
      stock_qty: parseInt(form.stock_qty, 10) || 0,
      min_stock: parseInt(form.min_stock, 10) || 5,
    });
    soundSuccess();
    setShowAdd(false);
    setForm({
      sku: '',
      barcode: '',
      name: '',
      category: 'Minuman',
      unit: 'pcs',
      base_price: '',
      cost_price: '',
      stock_qty: '10',
      min_stock: '5',
    });
    onRefresh();
  };

  return (
    <div className="flex h-full flex-col p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Manajemen Produk & Stok</h1>
          <p className="text-xs text-[var(--text-secondary)]">Total {products.length} SKU terdaftar</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <Search className="h-4 w-4 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk / SKU..."
              className="w-56 bg-transparent text-sm outline-none"
            />
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            <PackagePlus className="h-4 w-4" /> Tambah Produk
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs uppercase text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">SKU / Barcode</th>
              <th className="px-4 py-3">Nama Produk</th>
              <th className="px-4 py-3">Kategori</th>
              <th className="px-4 py-3 text-right">HPP</th>
              <th className="px-4 py-3 text-right">Harga Jual</th>
              <th className="px-4 py-3 text-center">Stok</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/60">
                <td className="font-mono-tabular px-4 py-3 text-xs text-[var(--text-secondary)]">
                  <div>{p.sku}</div>
                  <div>{p.barcode}</div>
                </td>
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-xs">
                    {p.category}
                  </span>
                </td>
                <td className="font-mono-tabular px-4 py-3 text-right text-[var(--text-secondary)]">
                  {formatRp(p.cost_price)}
                </td>
                <td className="font-mono-tabular px-4 py-3 text-right font-semibold">
                  {formatRp(p.base_price)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => handleAdjustStock(p.id, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-rose-500"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`font-mono-tabular w-12 text-center font-bold ${
                        p.stock_qty <= 0
                          ? 'text-rose-500'
                          : p.stock_qty <= p.min_stock
                            ? 'text-amber-500'
                            : 'text-emerald-400'
                      }`}
                    >
                      {p.stock_qty}
                    </span>
                    <button
                      onClick={() => handleAdjustStock(p.id, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-emerald-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Tambah Produk Baru</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <input
                required
                placeholder="Nama Produk"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                placeholder="SKU (opsional)"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                placeholder="Barcode (opsional)"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                placeholder="Kategori"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                placeholder="Satuan (pcs/cup/btl)"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                required
                type="number"
                placeholder="Harga Jual (Rp)"
                value={form.base_price}
                onChange={(e) => setForm({ ...form, base_price: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                type="number"
                placeholder="Harga Modal / HPP (Rp)"
                value={form.cost_price}
                onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                type="number"
                placeholder="Stok Awal"
                value={form.stock_qty}
                onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
              <input
                type="number"
                placeholder="Batas Stok Minimum"
                value={form.min_stock}
                onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none"
              />
            </div>
            <button
              type="submit"
              className="mt-5 w-full rounded-xl bg-[var(--accent-primary)] py-3 font-semibold text-white"
            >
              Simpan Produk
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
