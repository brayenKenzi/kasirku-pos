import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CashflowEntry,
  Customer,
  Employee,
  Expense,
  OpnameRecord,
  PendingBill,
  Product,
  Purchase,
  Sale,
  SalesPerson,
  ShiftRecord,
  StockMovement,
  StoreSettings,
  Supplier,
} from '../types/pos';
import { addDaysIso, genFaktur, nowTime, todayIso } from '../lib/format';

interface AppState {
  theme: 'dark' | 'light';
  currentUser: Employee | null;
  activeShift: ShiftRecord | null;
  shifts: ShiftRecord[];

  settings: StoreSettings;
  categories: string[];
  products: Product[];
  suppliers: Supplier[];
  customers: Customer[];
  salesPeople: SalesPerson[];
  employees: Employee[];

  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  cashflows: CashflowEntry[];
  stockMovements: StockMovement[];
  opnameRecords: OpnameRecord[];
  pendingBills: PendingBill[];
  lastPrintedSale: Sale | null;

  toggleTheme: () => void;
  login: (userId: string, pin: string) => Employee | null;
  logout: () => void;
  verifySupervisorPin: (pin: string) => Employee | null;
  openShift: (openingCash: number) => void;
  closeShift: (closingCash: number) => ShiftRecord | null;

  updateSettings: (patch: Partial<StoreSettings>) => void;

  addCategory: (name: string) => void;
  deleteCategory: (name: string) => void;

  addProduct: (p: Omit<Product, 'id'>) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  importProductsBulk: (rows: Omit<Product, 'id'>[]) => number;
  opnameStock: (productId: string, physicalQty: number, reason?: string) => void;

  addSupplier: (s: Omit<Supplier, 'id'>) => void;
  updateSupplier: (id: string, patch: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;
  addCustomer: (c: Omit<Customer, 'id'>) => void;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  addSalesPerson: (s: Omit<SalesPerson, 'id'>) => void;
  updateSalesPerson: (id: string, patch: Partial<SalesPerson>) => void;
  deleteSalesPerson: (id: string) => void;
  addEmployee: (e: Omit<Employee, 'id'>) => void;
  updateEmployee: (id: string, patch: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;

  createSale: (payload: Omit<Sale, 'id' | 'tanggal' | 'waktu' | 'operator'> & { faktur?: string }) => Sale;
  returnSale: (saleId: string) => void;
  deleteSale: (saleId: string) => void;
  setLastPrintedSale: (sale: Sale | null) => void;

  createPurchase: (payload: Omit<Purchase, 'id' | 'faktur' | 'tanggal' | 'waktu' | 'operator'>) => Purchase;
  returnPurchase: (purchaseId: string) => void;
  deletePurchase: (purchaseId: string) => void;

  payHutang: (purchaseId: string, amount: number, metode?: string) => void;
  payPiutang: (saleId: string, amount: number, metode?: string) => void;

  addExpense: (payload: Omit<Expense, 'id' | 'faktur' | 'tanggal' | 'waktu' | 'operator'>) => void;
  deleteExpense: (id: string) => void;

  addCashflow: (payload: { jenis: 'Masuk' | 'Keluar'; kategori: string; amount: number; keterangan: string }) => void;

  savePendingBill: (bill: Omit<PendingBill, 'id' | 'tanggal' | 'waktu'>) => void;
  deletePendingBill: (id: string) => void;

  exportBackupJson: () => string;
  importBackupJson: (jsonStr: string) => boolean;

  autoBackups: { id: string; date: string; time: string; sizeKb: number; json: string }[];
  lastAutoBackupDate: string | null;
  runAutoBackup: (force?: boolean) => boolean;
  restoreAutoBackup: (id: string) => boolean;
  deleteAutoBackup: (id: string) => void;
}

const seedProducts: Product[] = [
  { id: 'pr-1', kode: 'BRG0002', nama: 'KABEL DATA TYPE-C FAST', kategori: 'AKSESORIS', satuan: 'PCS', hargaBeli: 50000, hargaJual: 60000, hargaGrosir: 55000, minQtyGrosir: 5, stok: 24, stokMin: 5, diskonPersen: 0, suplier: 'PT Sumber Jaya', lokasi: 'Rak A-1', expired: '' },
  { id: 'pr-2', kode: 'BRG0003', nama: 'CHARGER MOBIL CARS 20W', kategori: 'AKSESORIS', satuan: 'PCS', hargaBeli: 15000, hargaJual: 23100, stok: 3, stokMin: 5, diskonPersen: 0, suplier: 'PT Sumber Jaya', lokasi: 'Rak A-2', expired: '' },
  { id: 'pr-3', kode: 'BRG0004', nama: 'VOUCHER WIFI 1 HARI', kategori: 'KARTU PERDANA', satuan: 'PCS', hargaBeli: 2000, hargaJual: 5000, stok: 45, stokMin: 10, diskonPersen: 0, suplier: 'CV Telkom Mitra', lokasi: 'Etalase Kasir', expired: '' },
  { id: 'pr-4', kode: 'BRG0005', nama: 'PERDANA TELKOMSEL 15GB', kategori: 'KARTU PERDANA', satuan: 'PCS', hargaBeli: 15000, hargaJual: 18000, stok: 10, stokMin: 5, diskonPersen: 0, suplier: 'CV Telkom Mitra', lokasi: 'Etalase Kasir', expired: addDaysIso(120) },
  { id: 'pr-5', kode: '8991001001', nama: 'INDOMIE GORENG SPESIAL 85G', kategori: 'MAKANAN', satuan: 'PCS', hargaBeli: 2700, hargaJual: 3500, hargaGrosir: 3100, minQtyGrosir: 10, satuanBesar: 'DUS', isiSatuanBesar: 40, stok: 120, stokMin: 24, diskonPersen: 0, suplier: 'PT Indofood Distribusi', lokasi: 'Rak B-1', expired: addDaysIso(180) },
  { id: 'pr-6', kode: '8991001002', nama: 'AQUA BOTOL 600ML', kategori: 'MINUMAN', satuan: 'BTL', hargaBeli: 2300, hargaJual: 4000, hargaGrosir: 3200, minQtyGrosir: 12, satuanBesar: 'DUS', isiSatuanBesar: 24, stok: 72, stokMin: 24, diskonPersen: 0, suplier: 'PT Tirta Investama', lokasi: 'Chiller 1', expired: addDaysIso(300) },
  { id: 'pr-7', kode: '8991001003', nama: 'TEH BOTOL SOSRO KOTAK 350ML', kategori: 'MINUMAN', satuan: 'PCS', hargaBeli: 3200, hargaJual: 5500, stok: 48, stokMin: 12, diskonPersen: 0, suplier: 'PT Sinar Sosro', lokasi: 'Chiller 2', expired: addDaysIso(20) },
  { id: 'pr-8', kode: '8991001004', nama: 'KOPI SUSU GULA AREN', kategori: 'MINUMAN', satuan: 'CUP', hargaBeli: 7500, hargaJual: 18000, stok: 30, stokMin: 8, diskonPersen: 10, suplier: 'Internal Kitchen', lokasi: 'Bar Kasir', expired: '' },
];

const seedEmployees: Employee[] = [
  { id: 'emp-1', username: 'Master', nama: 'Master / Owner', pin: '123456', role: 'Master', aktif: true },
  { id: 'emp-2', username: 'Rina', nama: 'Rina (Supervisor)', pin: '111111', role: 'Supervisor', aktif: true },
  { id: 'emp-3', username: 'Budi', nama: 'Budi (Kasir)', pin: '000000', role: 'Kasir', aktif: true },
];

const seedSuppliers: Supplier[] = [
  { id: 'sup-1', kode: 'SUP-01', nama: 'PT Sumber Jaya', telepon: '0812-3344-5566', alamat: 'Jl. Merdeka No. 12', keterangan: 'Distributor Aksesoris' },
  { id: 'sup-2', kode: 'SUP-02', nama: 'PT Indofood Distribusi', telepon: '0813-9988-7766', alamat: 'Kawasan Industri Blok C', keterangan: 'Sembako & Mie' },
];

const seedCustomers: Customer[] = [
  { id: 'cus-1', kode: 'PLG-01', nama: 'Umum', telepon: '-', alamat: '-', poin: 0, kategori: 'Umum' },
  { id: 'cus-2', kode: 'PLG-02', nama: 'Toko Berkah (Member)', telepon: '0852-1122-3344', alamat: 'Jl. Melati No. 8', poin: 145, kategori: 'Member' },
];

const seedSalesPeople: SalesPerson[] = [
  { id: 'sls-1', kode: 'SLS-01', nama: 'Andi Saputra', telepon: '0811-2233-4455', komisiPersen: 2 },
  { id: 'sls-2', kode: 'SLS-02', nama: 'Dewi Lestari', telepon: '0819-8877-6655', komisiPersen: 2.5 },
];

const today = todayIso();

const seedSales: Sale[] = [
  {
    id: 'sale-seed-1',
    faktur: 'PJL161226-210451',
    tanggal: today,
    waktu: '09:15',
    jenisBayar: 'Tunai',
    metodeBayar: 'Tunai',
    nhari: 0,
    jatuhTempo: today,
    pelanggan: 'Umum',
    sales: '-',
    items: [
      { productId: 'pr-1', kode: 'BRG0002', nama: 'KABEL DATA TYPE-C FAST', satuan: 'PCS', qty: 6, hargaBeli: 50000, hargaJual: 60000, diskonPersen: 0, total: 360000 },
    ],
    subtotal: 360000,
    diskonPersen: 0,
    diskonNominal: 0,
    pajakNominal: 0,
    total: 360000,
    bayar: 400000,
    kembali: 40000,
    terbayar: 360000,
    status: 'Lunas',
    operator: 'Master / Owner',
  },
];

const seedCashflows: CashflowEntry[] = [
  {
    id: 'cf-seed-1',
    faktur: 'PJL161226-210451',
    tanggal: today,
    waktu: '09:15',
    jenis: 'Masuk',
    kategori: 'Penjualan Tunai',
    pemasukan: 360000,
    pengeluaran: 0,
    keterangan: 'Penjualan ke Umum',
    operator: 'Master / Owner',
  },
];

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      currentUser: null,
      activeShift: null,
      shifts: [],

      settings: {
        namaToko: 'Nama Minimarket',
        alamat: 'Jl. Raya Utama No. 88, Jakarta',
        telepon: '0812-3456-7890',
        footerStruk: 'Terima kasih telah berbelanja! Barang yang sudah dibeli tidak dapat ditukar.',
        ukuranKertas: '58mm',
        pajakAktif: false,
        pajakPersen: 11,
      },
      categories: [
        'MAKANAN',
        'MINUMAN',
        'SNACK & CEMILAN',
        'SEMBAKO',
        'AKSESORIS',
        'KARTU PERDANA',
        'ELEKTRONIK',
        'KEBUTUHAN RUMAH',
        'PERAWATAN DIRI',
        'OBAT & KESEHATAN',
        'ALAT TULIS',
        'ROKOK',
        'LAINNYA',
      ],
      products: seedProducts,
      suppliers: seedSuppliers,
      customers: seedCustomers,
      salesPeople: seedSalesPeople,
      employees: seedEmployees,

      sales: seedSales,
      purchases: [],
      expenses: [],
      cashflows: seedCashflows,
      stockMovements: [],
      opnameRecords: [],
      pendingBills: [],
      lastPrintedSale: seedSales[0],
      autoBackups: [],
      lastAutoBackupDate: null,

      toggleTheme: () =>
        set((s) => {
          const next = s.theme === 'dark' ? 'light' : 'dark';
          if (typeof document !== 'undefined') {
            document.documentElement.classList.toggle('dark', next === 'dark');
          }
          return { theme: next };
        }),

      login: (userId, pin) => {
        const user = get().employees.find((e) => e.id === userId && e.pin === pin && e.aktif);
        if (!user) return null;
        set({ currentUser: user });
        return user;
      },

      logout: () => set({ currentUser: null }),

      verifySupervisorPin: (pin) => {
        const found = get().employees.find(
          (e) => e.pin === pin && e.aktif && (e.role === 'Master' || e.role === 'Supervisor')
        );
        return found || null;
      },

      openShift: (openingCash) => {
        const user = get().currentUser;
        if (!user) return;
        const shift: ShiftRecord = {
          id: `sh-${Date.now()}`,
          operator: user.nama,
          openedAt: `${todayIso()} ${nowTime()}`,
          openingCash,
          status: 'OPEN',
        };
        set({ activeShift: shift });
      },

      closeShift: (closingCash) => {
        const { activeShift, cashflows, shifts } = get();
        if (!activeShift) return null;
        const todayStr = todayIso();
        const todayIn = cashflows.filter((c) => c.tanggal === todayStr).reduce((a, b) => a + b.pemasukan, 0);
        const todayOut = cashflows.filter((c) => c.tanggal === todayStr).reduce((a, b) => a + b.pengeluaran, 0);
        const expectedCash = activeShift.openingCash + todayIn - todayOut;
        const closed: ShiftRecord = {
          ...activeShift,
          closedAt: `${todayStr} ${nowTime()}`,
          closingCash,
          expectedCash,
          diff: closingCash - expectedCash,
          status: 'CLOSED',
        };
        set({ activeShift: null, shifts: [closed, ...shifts], currentUser: null });
        return closed;
      },

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      addCategory: (name) =>
        set((s) => {
          const clean = name.trim().toUpperCase();
          if (!clean || s.categories.includes(clean)) return s;
          return { categories: [...s.categories, clean] };
        }),

      deleteCategory: (name) =>
        set((s) => ({
          categories: s.categories.filter((c) => c !== name),
        })),

      addProduct: (p) => {
        const created: Product = { ...p, id: `pr-${Date.now()}` };
        set((s) => ({ products: [created, ...s.products] }));
        return created;
      },

      updateProduct: (id, patch) =>
        set((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),

      deleteProduct: (id) => set((s) => ({ products: s.products.filter((p) => p.id !== id) })),

      importProductsBulk: (rows) => {
        const existingCodes = new Set(get().products.map((p) => p.kode.toLowerCase()));
        const toAdd = rows
          .filter((r) => r.kode && r.nama && !existingCodes.has(r.kode.toLowerCase()))
          .map((r, idx) => ({ ...r, id: `pr-imp-${Date.now()}-${idx}` }));
        if (toAdd.length > 0) {
          set((s) => ({ products: [...toAdd, ...s.products] }));
        }
        return toAdd.length;
      },

      opnameStock: (productId, physicalQty, reason = 'Penyesuaian Opname') =>
        set((s) => {
          const target = s.products.find((p) => p.id === productId);
          if (!target) return s;
          const nextQty = Math.max(0, physicalQty);
          const selisih = nextQty - target.stok;
          const tanggal = todayIso();
          const waktu = nowTime();
          const operator = s.currentUser?.nama || 'Master';
          const opRec: OpnameRecord = {
            id: `opn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tanggal,
            waktu,
            productId: target.id,
            kode: target.kode,
            nama: target.nama,
            stokSistem: target.stok,
            stokFisik: nextQty,
            selisih,
            nilaiSelisih: selisih * target.hargaBeli,
            alasan: reason,
            operator,
          };
          const mov: StockMovement = {
            id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tanggal,
            waktu,
            productId: target.id,
            kode: target.kode,
            nama: target.nama,
            tipe: 'Opname',
            qtyDelta: selisih,
            stokAkhir: nextQty,
            faktur: `OPN-${tanggal.replace(/-/g, '')}`,
            keterangan: reason,
            operator,
          };
          return {
            products: s.products.map((p) => (p.id === productId ? { ...p, stok: nextQty } : p)),
            opnameRecords: [opRec, ...s.opnameRecords],
            stockMovements: [mov, ...s.stockMovements],
          };
        }),

      addSupplier: (sup) => set((s) => ({ suppliers: [{ ...sup, id: `sup-${Date.now()}` }, ...s.suppliers] })),
      updateSupplier: (id, patch) =>
        set((s) => ({ suppliers: s.suppliers.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteSupplier: (id) => set((s) => ({ suppliers: s.suppliers.filter((x) => x.id !== id) })),

      addCustomer: (cus) => set((s) => ({ customers: [{ ...cus, id: `cus-${Date.now()}` }, ...s.customers] })),
      updateCustomer: (id, patch) =>
        set((s) => ({ customers: s.customers.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteCustomer: (id) => set((s) => ({ customers: s.customers.filter((x) => x.id !== id) })),

      addSalesPerson: (sp) => set((s) => ({ salesPeople: [{ ...sp, id: `sls-${Date.now()}` }, ...s.salesPeople] })),
      updateSalesPerson: (id, patch) =>
        set((s) => ({ salesPeople: s.salesPeople.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteSalesPerson: (id) => set((s) => ({ salesPeople: s.salesPeople.filter((x) => x.id !== id) })),

      addEmployee: (emp) => set((s) => ({ employees: [...s.employees, { ...emp, id: `emp-${Date.now()}` }] })),
      updateEmployee: (id, patch) =>
        set((s) => ({ employees: s.employees.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
      deleteEmployee: (id) => set((s) => ({ employees: s.employees.filter((x) => x.id !== id) })),

      createSale: (payload) => {
        const operator = get().currentUser?.nama || 'Master';
        const tanggal = todayIso();
        const waktu = nowTime();
        const sale: Sale = {
          ...payload,
          id: `sale-${Date.now()}`,
          faktur: payload.faktur || genFaktur('PJL'),
          tanggal,
          waktu,
          operator,
        };

        set((s) => {
          const newMovements: StockMovement[] = [];
          const updatedProducts = s.products.map((p) => {
            const found = sale.items.find((i) => i.productId === p.id);
            if (!found) return p;
            const stokAkhir = Math.max(0, p.stok - found.qty);
            newMovements.push({
              id: `sm-${Date.now()}-${p.id}`,
              tanggal,
              waktu,
              productId: p.id,
              kode: p.kode,
              nama: p.nama,
              tipe: 'Penjualan',
              qtyDelta: -found.qty,
              stokAkhir,
              faktur: sale.faktur,
              keterangan: `Pelanggan: ${sale.pelanggan}`,
              operator,
            });
            return { ...p, stok: stokAkhir };
          });

          const newCashflows =
            sale.jenisBayar === 'Tunai'
              ? [
                  {
                    id: `cf-${Date.now()}`,
                    faktur: sale.faktur,
                    tanggal,
                    waktu,
                    jenis: 'Masuk' as const,
                    kategori: `Penjualan (${sale.metodeBayar})`,
                    pemasukan: sale.total,
                    pengeluaran: 0,
                    keterangan: `Pelanggan: ${sale.pelanggan}`,
                    operator,
                  },
                  ...s.cashflows,
                ]
              : s.cashflows;

          const updatedCustomers = s.customers.map((c) =>
            c.nama === sale.pelanggan && c.kategori !== 'Umum'
              ? { ...c, poin: c.poin + Math.floor(sale.total / 10000) }
              : c
          );

          return {
            products: updatedProducts,
            sales: [sale, ...s.sales],
            cashflows: newCashflows,
            stockMovements: [...newMovements, ...s.stockMovements],
            customers: updatedCustomers,
            lastPrintedSale: sale,
          };
        });

        return sale;
      },

      returnSale: (saleId) =>
        set((s) => {
          const target = s.sales.find((x) => x.id === saleId);
          if (!target || target.status === 'Retur') return s;
          const operator = s.currentUser?.nama || 'Master';
          const tanggal = todayIso();
          const waktu = nowTime();
          const newMovements: StockMovement[] = [];
          const updatedProducts = s.products.map((p) => {
            const item = target.items.find((i) => i.productId === p.id);
            if (!item) return p;
            const stokAkhir = p.stok + item.qty;
            newMovements.push({
              id: `sm-${Date.now()}-${p.id}`,
              tanggal,
              waktu,
              productId: p.id,
              kode: p.kode,
              nama: p.nama,
              tipe: 'Retur Jual',
              qtyDelta: item.qty,
              stokAkhir,
              faktur: target.faktur,
              keterangan: 'Retur Penjualan',
              operator,
            });
            return { ...p, stok: stokAkhir };
          });
          return {
            products: updatedProducts,
            sales: s.sales.map((x) => (x.id === saleId ? { ...x, status: 'Retur' } : x)),
            stockMovements: [...newMovements, ...s.stockMovements],
            cashflows: [
              {
                id: `cf-${Date.now()}`,
                faktur: target.faktur,
                tanggal,
                waktu,
                jenis: 'Keluar',
                kategori: 'Retur Penjualan',
                pemasukan: 0,
                pengeluaran: target.terbayar,
                keterangan: `Retur ${target.faktur}`,
                operator,
              },
              ...s.cashflows,
            ],
          };
        }),

      deleteSale: (saleId) => set((s) => ({ sales: s.sales.filter((x) => x.id !== saleId) })),
      setLastPrintedSale: (sale) => set({ lastPrintedSale: sale }),

      createPurchase: (payload) => {
        const operator = get().currentUser?.nama || 'Master';
        const tanggal = todayIso();
        const waktu = nowTime();
        const purchase: Purchase = {
          ...payload,
          id: `pur-${Date.now()}`,
          faktur: genFaktur('PBL'),
          tanggal,
          waktu,
          operator,
        };

        set((s) => {
          const newMovements: StockMovement[] = [];
          const updatedProducts = s.products.map((p) => {
            const item = purchase.items.find((i) => i.productId === p.id);
            if (!item) return p;
            const stokAkhir = p.stok + item.qty;
            newMovements.push({
              id: `sm-${Date.now()}-${p.id}`,
              tanggal,
              waktu,
              productId: p.id,
              kode: p.kode,
              nama: p.nama,
              tipe: 'Pembelian',
              qtyDelta: item.qty,
              stokAkhir,
              faktur: purchase.faktur,
              keterangan: `Suplier: ${purchase.suplier}`,
              operator,
            });
            return { ...p, stok: stokAkhir, hargaBeli: item.hargaBeli };
          });

          const newCashflows =
            purchase.jenisBayar === 'Tunai'
              ? [
                  {
                    id: `cf-${Date.now()}`,
                    faktur: purchase.faktur,
                    tanggal,
                    waktu,
                    jenis: 'Keluar' as const,
                    kategori: 'Pembelian Tunai',
                    pemasukan: 0,
                    pengeluaran: purchase.total,
                    keterangan: `Suplier: ${purchase.suplier}`,
                    operator,
                  },
                  ...s.cashflows,
                ]
              : s.cashflows;

          return {
            products: updatedProducts,
            purchases: [purchase, ...s.purchases],
            cashflows: newCashflows,
            stockMovements: [...newMovements, ...s.stockMovements],
          };
        });

        return purchase;
      },

      returnPurchase: (purchaseId) =>
        set((s) => {
          const target = s.purchases.find((x) => x.id === purchaseId);
          if (!target || target.status === 'Retur') return s;
          const operator = s.currentUser?.nama || 'Master';
          const tanggal = todayIso();
          const waktu = nowTime();
          const newMovements: StockMovement[] = [];
          const updatedProducts = s.products.map((p) => {
            const item = target.items.find((i) => i.productId === p.id);
            if (!item) return p;
            const stokAkhir = Math.max(0, p.stok - item.qty);
            newMovements.push({
              id: `sm-${Date.now()}-${p.id}`,
              tanggal,
              waktu,
              productId: p.id,
              kode: p.kode,
              nama: p.nama,
              tipe: 'Retur Beli',
              qtyDelta: -item.qty,
              stokAkhir,
              faktur: target.faktur,
              keterangan: 'Retur Pembelian',
              operator,
            });
            return { ...p, stok: stokAkhir };
          });
          return {
            products: updatedProducts,
            purchases: s.purchases.map((x) => (x.id === purchaseId ? { ...x, status: 'Retur' } : x)),
            stockMovements: [...newMovements, ...s.stockMovements],
          };
        }),

      deletePurchase: (purchaseId) => set((s) => ({ purchases: s.purchases.filter((x) => x.id !== purchaseId) })),

      payHutang: (purchaseId, amount, metode = 'Tunai') =>
        set((s) => {
          const target = s.purchases.find((p) => p.id === purchaseId);
          if (!target) return s;
          const nextPaid = Math.min(target.total, target.terbayar + amount);
          const status = nextPaid >= target.total ? 'Lunas' : 'Belum Lunas';
          const operator = s.currentUser?.nama || 'Master';
          const tanggal = todayIso();
          const waktu = nowTime();
          const cicilan = [
            ...(target.cicilan || []),
            { id: `cic-${Date.now()}`, tanggal, waktu, nominal: amount, metode, operator },
          ];
          return {
            purchases: s.purchases.map((p) =>
              p.id === purchaseId ? { ...p, terbayar: nextPaid, status, cicilan } : p
            ),
            cashflows: [
              {
                id: `cf-${Date.now()}`,
                faktur: target.faktur,
                tanggal,
                waktu,
                jenis: 'Keluar',
                kategori: 'Pembayaran Hutang',
                pemasukan: 0,
                pengeluaran: amount,
                keterangan: `Bayar hutang ${target.faktur} (${target.suplier})`,
                operator,
              },
              ...s.cashflows,
            ],
          };
        }),

      payPiutang: (saleId, amount, metode = 'Tunai') =>
        set((s) => {
          const target = s.sales.find((x) => x.id === saleId);
          if (!target) return s;
          const nextPaid = Math.min(target.total, target.terbayar + amount);
          const status = nextPaid >= target.total ? 'Lunas' : 'Belum Lunas';
          const operator = s.currentUser?.nama || 'Master';
          const tanggal = todayIso();
          const waktu = nowTime();
          const cicilan = [
            ...(target.cicilan || []),
            { id: `cic-${Date.now()}`, tanggal, waktu, nominal: amount, metode, operator },
          ];
          return {
            sales: s.sales.map((x) =>
              x.id === saleId ? { ...x, terbayar: nextPaid, status, cicilan } : x
            ),
            cashflows: [
              {
                id: `cf-${Date.now()}`,
                faktur: target.faktur,
                tanggal,
                waktu,
                jenis: 'Masuk',
                kategori: 'Pelunasan Piutang',
                pemasukan: amount,
                pengeluaran: 0,
                keterangan: `Terima piutang ${target.faktur} (${target.pelanggan})`,
                operator,
              },
              ...s.cashflows,
            ],
          };
        }),

      addExpense: (payload) =>
        set((s) => {
          const operator = s.currentUser?.nama || 'Master';
          const tanggal = todayIso();
          const waktu = nowTime();
          const faktur = genFaktur('BYA');
          return {
            expenses: [{ ...payload, id: `exp-${Date.now()}`, faktur, tanggal, waktu, operator }, ...s.expenses],
            cashflows: [
              {
                id: `cf-${Date.now()}`,
                faktur,
                tanggal,
                waktu,
                jenis: 'Keluar',
                kategori: `Biaya: ${payload.kategori}`,
                pemasukan: 0,
                pengeluaran: payload.total,
                keterangan: payload.keterangan,
                operator,
              },
              ...s.cashflows,
            ],
          };
        }),

      deleteExpense: (id) => set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) })),

      addCashflow: ({ jenis, kategori, amount, keterangan }) =>
        set((s) => ({
          cashflows: [
            {
              id: `cf-${Date.now()}`,
              faktur: genFaktur('CSH'),
              tanggal: todayIso(),
              waktu: nowTime(),
              jenis,
              kategori,
              pemasukan: jenis === 'Masuk' ? amount : 0,
              pengeluaran: jenis === 'Keluar' ? amount : 0,
              keterangan,
              operator: s.currentUser?.nama || 'Master',
            },
            ...s.cashflows,
          ],
        })),

      savePendingBill: (bill) =>
        set((s) => ({
          pendingBills: [
            { ...bill, id: `pend-${Date.now()}`, tanggal: todayIso(), waktu: nowTime() },
            ...s.pendingBills,
          ],
        })),

      deletePendingBill: (id) => set((s) => ({ pendingBills: s.pendingBills.filter((b) => b.id !== id) })),

      exportBackupJson: () => {
        const s = get();
        return JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            settings: s.settings,
            products: s.products,
            suppliers: s.suppliers,
            customers: s.customers,
            salesPeople: s.salesPeople,
            employees: s.employees,
            sales: s.sales,
            purchases: s.purchases,
            expenses: s.expenses,
            cashflows: s.cashflows,
            stockMovements: s.stockMovements,
            opnameRecords: s.opnameRecords,
            shifts: s.shifts,
          },
          null,
          2
        );
      },

      importBackupJson: (jsonStr) => {
        try {
          const data = JSON.parse(jsonStr);
          if (!data || !Array.isArray(data.products)) return false;
          set((s) => ({
            settings: data.settings || s.settings,
            products: data.products || s.products,
            suppliers: data.suppliers || s.suppliers,
            customers: data.customers || s.customers,
            salesPeople: data.salesPeople || s.salesPeople,
            employees: data.employees || s.employees,
            sales: data.sales || [],
            purchases: data.purchases || [],
            expenses: data.expenses || [],
            cashflows: data.cashflows || [],
            stockMovements: data.stockMovements || [],
            opnameRecords: data.opnameRecords || [],
            shifts: data.shifts || [],
          }));
          return true;
        } catch {
          return false;
        }
      },

      runAutoBackup: (force = false) => {
        const s = get();
        const todayStr = todayIso();
        if (!force && s.lastAutoBackupDate === todayStr) return false;
        const json = s.exportBackupJson();
        const entry = {
          id: `abk-${Date.now()}`,
          date: todayStr,
          time: nowTime(),
          sizeKb: Math.max(1, Math.round(json.length / 1024)),
          json,
        };
        const withoutSameDay = s.autoBackups.filter((b) => b.date !== todayStr);
        set({
          autoBackups: [entry, ...withoutSameDay].slice(0, 7),
          lastAutoBackupDate: todayStr,
        });
        return true;
      },

      restoreAutoBackup: (id) => {
        const found = get().autoBackups.find((b) => b.id === id);
        if (!found) return false;
        return get().importBackupJson(found.json);
      },

      deleteAutoBackup: (id) =>
        set((s) => ({ autoBackups: s.autoBackups.filter((b) => b.id !== id) })),
    }),
    { name: 'pos-kasir-modern-v1' }
  )
);
