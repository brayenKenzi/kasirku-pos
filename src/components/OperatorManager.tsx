import React, { useState } from 'react';
import { Edit3, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useUiStore } from './UiFeedback';
import { soundSuccess } from '../lib/format';
import type { Employee, UserRole } from '../types/pos';

interface PermGroup {
  tab: 'transaksi' | 'master' | 'laporan';
  title: string;
  items: { key: string; label: string }[];
}

const PERM_GROUPS: PermGroup[] = [
  {
    tab: 'transaksi',
    title: 'Pembelian',
    items: [
      { key: 'trx.pembelian.view', label: 'Jendela Pembelian' },
      { key: 'trx.pembelian.add', label: 'Tambah pembelian' },
      { key: 'trx.pembelian.detail', label: 'Detail pembelian' },
      { key: 'trx.pembelian.delete', label: 'Hapus pembelian' },
      { key: 'trx.pembelian.export', label: 'Export pembelian' },
    ],
  },
  {
    tab: 'transaksi',
    title: 'Penjualan',
    items: [
      { key: 'trx.penjualan.view', label: 'Jendela Penjualan' },
      { key: 'trx.penjualan.add', label: 'Tambah penjualan' },
      { key: 'trx.penjualan.detail', label: 'Detail penjualan' },
      { key: 'trx.penjualan.delete', label: 'Hapus penjualan' },
      { key: 'trx.penjualan.print', label: 'Cetak penjualan' },
      { key: 'trx.penjualan.export', label: 'Export penjualan' },
    ],
  },
  {
    tab: 'transaksi',
    title: 'Hutang',
    items: [
      { key: 'trx.hutang.view', label: 'Jendela Hutang' },
      { key: 'trx.hutang.pay', label: 'Bayar hutang' },
      { key: 'trx.hutang.export', label: 'Export hutang' },
    ],
  },
  {
    tab: 'transaksi',
    title: 'Piutang',
    items: [
      { key: 'trx.piutang.view', label: 'Jendela Piutang' },
      { key: 'trx.piutang.pay', label: 'Bayar piutang' },
      { key: 'trx.piutang.export', label: 'Export piutang' },
    ],
  },
  {
    tab: 'transaksi',
    title: 'Biaya & Cashflow',
    items: [
      { key: 'trx.biaya.view', label: 'Jendela Biaya' },
      { key: 'trx.biaya.add', label: 'Tambah biaya' },
      { key: 'trx.biaya.delete', label: 'Hapus biaya' },
      { key: 'trx.cashflow.view', label: 'Jendela Cashflow' },
      { key: 'trx.cashflow.add', label: 'Tambah cashflow' },
    ],
  },
  {
    tab: 'transaksi',
    title: 'Retur',
    items: [
      { key: 'trx.retur.pembelian', label: 'Retur Pembelian' },
      { key: 'trx.retur.penjualan', label: 'Retur Penjualan' },
    ],
  },
  {
    tab: 'master',
    title: 'Barang',
    items: [
      { key: 'mst.barang.view', label: 'Jendela Barang' },
      { key: 'mst.barang.add', label: 'Tambah barang' },
      { key: 'mst.barang.edit', label: 'Edit barang' },
      { key: 'mst.barang.delete', label: 'Hapus barang' },
      { key: 'mst.barang.import', label: 'Import barang' },
      { key: 'mst.barang.export', label: 'Export barang' },
    ],
  },
  {
    tab: 'master',
    title: 'Suplier',
    items: [
      { key: 'mst.suplier.view', label: 'Jendela Suplier' },
      { key: 'mst.suplier.add', label: 'Tambah suplier' },
      { key: 'mst.suplier.edit', label: 'Edit suplier' },
      { key: 'mst.suplier.delete', label: 'Hapus suplier' },
    ],
  },
  {
    tab: 'master',
    title: 'Pelanggan & Sales',
    items: [
      { key: 'mst.pelanggan.view', label: 'Jendela Pelanggan' },
      { key: 'mst.pelanggan.edit', label: 'Tambah/Edit pelanggan' },
      { key: 'mst.sales.view', label: 'Jendela Sales' },
      { key: 'mst.sales.edit', label: 'Tambah/Edit sales' },
    ],
  },
  {
    tab: 'master',
    title: 'Karyawan & Stok Opname',
    items: [
      { key: 'mst.karyawan.view', label: 'Jendela Karyawan' },
      { key: 'mst.opname.view', label: 'Jendela Stok Opname' },
      { key: 'mst.opname.add', label: 'Tambah Stok Opname' },
    ],
  },
  {
    tab: 'laporan',
    title: 'Laporan',
    items: [
      { key: 'lap.keuangan', label: 'Laporan Keuangan (Laba Rugi)' },
      { key: 'lap.penjualan', label: 'Laporan Penjualan' },
      { key: 'lap.pembelian', label: 'Laporan Pembelian' },
      { key: 'lap.hutang', label: 'Laporan Hutang' },
      { key: 'lap.piutang', label: 'Laporan Piutang' },
      { key: 'lap.cashflow', label: 'Laporan Cashflow' },
      { key: 'lap.barang', label: 'Laporan Barang & Stok' },
      { key: 'lap.komisi', label: 'Laporan Komisi & Kasir' },
    ],
  },
  {
    tab: 'laporan',
    title: 'Pengaturan',
    items: [
      { key: 'cfg.aplikasi', label: 'Aplikasi & Backup' },
      { key: 'cfg.operator', label: 'Operator & Hak Akses' },
      { key: 'cfg.opname', label: 'Stok Opname' },
      { key: 'cfg.barcode', label: 'Cetak Barcode' },
      { key: 'cfg.printer', label: 'Printer & Pajak' },
      { key: 'cfg.display', label: 'Display Harga' },
    ],
  },
];

function buildRolePreset(role: UserRole): Record<string, boolean> {
  const perms: Record<string, boolean> = {};
  for (const g of PERM_GROUPS) {
    for (const item of g.items) {
      if (role === 'Master' || role === 'Supervisor') {
        perms[item.key] = true;
      } else if (role === 'Kasir') {
        perms[item.key] =
          item.key.startsWith('trx.penjualan') ||
          item.key.startsWith('trx.piutang') ||
          item.key === 'cfg.display';
      } else {
        perms[item.key] =
          item.key.startsWith('trx.pembelian') ||
          item.key.startsWith('mst.barang') ||
          item.key.startsWith('mst.opname') ||
          item.key === 'cfg.opname' ||
          item.key === 'cfg.barcode';
      }
    }
  }
  return perms;
}

export const OperatorManager: React.FC = () => {
  const { employees, addEmployee, updateEmployee, deleteEmployee } = useAppStore();
  const { toast, confirm } = useUiStore();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [permTab, setPermTab] = useState<'transaksi' | 'master' | 'laporan'>('transaksi');
  const [form, setForm] = useState({
    kode: '',
    username: '',
    nama: '',
    pin: '',
    role: 'Kasir' as UserRole,
    permissions: buildRolePreset('Kasir'),
  });

  const openNew = () => {
    setEditing(null);
    const nextNum = String(employees.length + 1).padStart(4, '0');
    setForm({
      kode: `OPT${nextNum}`,
      username: '',
      nama: '',
      pin: '000000',
      role: 'Kasir',
      permissions: buildRolePreset('Kasir'),
    });
    setPermTab('transaksi');
    setShowModal(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      kode: emp.kode || emp.username,
      username: emp.username,
      nama: emp.nama,
      pin: emp.pin,
      role: emp.role,
      permissions: emp.permissions || buildRolePreset(emp.role),
    });
    setPermTab('transaksi');
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.username.trim() || !form.pin.trim()) return;
    if (editing) {
      updateEmployee(editing.id, {
        kode: form.kode,
        username: form.username.trim(),
        nama: form.nama.trim() || form.username.trim(),
        pin: form.pin.trim(),
        role: form.role,
        permissions: form.permissions,
      });
      toast(`Operator "${form.username}" diperbarui`);
    } else {
      addEmployee({
        kode: form.kode,
        username: form.username.trim(),
        nama: form.nama.trim() || form.username.trim(),
        pin: form.pin.trim(),
        role: form.role,
        aktif: true,
        permissions: form.permissions,
      });
      toast(`Operator "${form.username}" ditambahkan`);
    }
    soundSuccess();
    setShowModal(false);
  };

  const toggleGroupAll = (group: PermGroup) => {
    const allChecked = group.items.every((i) => form.permissions[i.key]);
    setForm((prev) => {
      const next = { ...prev.permissions };
      for (const i of group.items) next[i.key] = !allChecked;
      return { ...prev, permissions: next };
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" /> Operator &amp; Wewenang Akses
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Atur akun operator, PIN 6-digit, dan hak akses detail untuk Transaksi, Master, Laporan &amp; Pengaturan.
          </p>
        </div>
        <button onClick={openNew} className="btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold">
          <Plus className="h-4 w-4" /> Tambah Operator
        </button>
      </div>

      <div className="overflow-auto rounded-xl border border-[var(--border-subtle)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] uppercase text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Username</th>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">PIN</th>
              <th className="px-4 py-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {employees.map((emp, idx) => (
              <tr key={emp.id} className="hover:bg-[var(--bg-elevated)]/50">
                <td className="font-mono-tabular px-4 py-2.5 text-[var(--text-secondary)]">
                  {emp.kode || (emp.username === 'Master' ? 'Master' : `OPT${String(idx + 1).padStart(4, '0')}`)}
                </td>
                <td className="font-mono-tabular px-4 py-2.5 font-semibold">{emp.username}</td>
                <td className="px-4 py-2.5">{emp.nama}</td>
                <td className="px-4 py-2.5">
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                    {emp.role}
                  </span>
                </td>
                <td className="font-mono-tabular px-4 py-2.5 text-[var(--text-secondary)]">••••••</td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-center gap-2">
                    <button onClick={() => openEdit(emp)} className="text-[var(--accent-primary)] hover:opacity-80" title="Edit Operator & Wewenang">
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {emp.username !== 'Master' && (
                      <button
                        onClick={async () => {
                          if (await confirm({ title: 'Hapus Operator', message: `Hapus operator ${emp.username}?`, danger: true })) {
                            deleteEmployee(emp.id);
                            toast('Operator dihapus');
                          }
                        }}
                        className="text-rose-400 hover:text-rose-300"
                        title="Hapus Operator"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowModal(false)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="surface-card animate-modal-enter w-full max-w-3xl rounded-2xl p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">{editing ? 'Edit Operator' : 'Tambah Operator'}</h3>
              <button type="button" onClick={() => setShowModal(false)}><X className="h-5 w-5" /></button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Kode (auto)</label>
                <input value={form.kode} onChange={(e) => setForm({ ...form, kode: e.target.value })} className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Username *</label>
                <input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="contoh: Budi" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">PIN / Password *</label>
                <input required value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} maxLength={12} placeholder="6 digit" className="font-mono-tabular w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block text-[var(--text-secondary)]">Role Preset</label>
                <select
                  value={form.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setForm({ ...form, role: nextRole, permissions: buildRolePreset(nextRole) });
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                >
                  <option value="Master">Master</option>
                  <option value="Supervisor">Supervisor</option>
                  <option value="Kasir">Kasir</option>
                  <option value="Gudang">Gudang</option>
                </select>
              </div>
            </div>

            <div className="mb-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  {[
                    { id: 'transaksi', label: 'Transaksi' },
                    { id: 'master', label: 'Master' },
                    { id: 'laporan', label: 'Laporan & Pengaturan' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPermTab(t.id as typeof permTab)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        permTab === t.id ? 'bg-[var(--accent-primary)] text-white' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-medium text-[var(--accent-primary)]">Wewenang Operator</span>
              </div>

              <div className="grid max-h-64 grid-cols-1 gap-4 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {PERM_GROUPS.filter((g) => g.tab === permTab).map((group) => {
                  const allChecked = group.items.every((i) => form.permissions[i.key]);
                  return (
                    <div key={group.title} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                      <label className="mb-2 flex cursor-pointer items-center gap-2 border-b border-[var(--border-subtle)] pb-1.5 font-bold">
                        <input
                          type="checkbox"
                          checked={allChecked}
                          onChange={() => toggleGroupAll(group)}
                        />
                        <span>{group.title}</span>
                      </label>
                      <div className="space-y-1.5">
                        {group.items.map((item) => (
                          <label key={item.key} className="flex cursor-pointer items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={Boolean(form.permissions[item.key])}
                              onChange={(e) =>
                                setForm((prev) => ({
                                  ...prev,
                                  permissions: { ...prev.permissions, [item.key]: e.target.checked },
                                }))
                              }
                            />
                            <span>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs font-semibold">
                Batal
              </button>
              <button type="submit" className="btn-primary rounded-xl px-6 py-2.5 text-xs font-bold">
                Simpan Operator
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
