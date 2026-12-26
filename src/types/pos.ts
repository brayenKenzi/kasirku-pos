export type PaperSize = '58mm' | '80mm' | 'A4';
export type PayType = 'Tunai' | 'Kredit';
export type PayMethod = 'Tunai' | 'QRIS' | 'Debit' | 'Transfer' | 'Kredit' | 'Split';
export type UserRole = 'Master' | 'Supervisor' | 'Kasir' | 'Gudang';

export interface ProductUnit {
  nama: string; // e.g. 'RENCENG', 'PAK', 'LUSIN', 'SLOP', 'DUS', 'BAL', 'KARUNG'
  isi: number; // conversion factor to smallest base unit (e.g. 10 PCS, 40 PCS)
  hargaJual: number; // selling price for 1 unit of this tier
  barcode?: string; // optional distinct barcode on packaging
}

export interface Product {
  id: string;
  kode: string;
  nama: string;
  kategori: string;
  satuan: string;
  hargaBeli: number;
  hargaJual: number;
  hargaGrosir?: number;
  minQtyGrosir?: number;
  satuanBesar?: string;
  isiSatuanBesar?: number;
  satuanJual?: ProductUnit[];
  stok: number;
  stokMin: number;
  diskonPersen: number;
  suplier: string;
  lokasi: string;
  expired: string; // YYYY-MM-DD or ''
}

export interface Supplier {
  id: string;
  kode: string;
  nama: string;
  telepon: string;
  alamat: string;
  keterangan: string;
}

export interface Customer {
  id: string;
  kode: string;
  nama: string;
  telepon: string;
  alamat: string;
  poin: number;
  kategori: 'Umum' | 'Member' | 'Reseller';
}

export interface SalesPerson {
  id: string;
  kode: string;
  nama: string;
  telepon: string;
  komisiPersen: number;
}

export interface Employee {
  id: string;
  kode?: string;
  username: string;
  nama: string;
  pin: string;
  role: UserRole;
  aktif: boolean;
  permissions?: Record<string, boolean>;
}

export interface SaleItem {
  productId: string;
  kode: string;
  nama: string;
  satuan: string;
  qty: number;
  hargaBeli: number;
  hargaJual: number;
  diskonPersen: number;
  diskonNominal?: number;
  catatan?: string;
  isGrosir?: boolean;
  unitMode?: 'kecil' | 'besar';
  unitMultiplier?: number;
  promoLabel?: string;
  promoDiscount?: number;
  returnedQty?: number;
  total: number;
}

export interface SplitPaymentPart {
  method: Exclude<PayMethod, 'Split' | 'Kredit'>;
  amount: number;
}

export interface InstallmentPayment {
  id: string;
  tanggal: string;
  waktu: string;
  nominal: number;
  metode: string;
  operator: string;
}

export interface Sale {
  id: string;
  faktur: string;
  tanggal: string;
  waktu: string;
  jenisBayar: PayType;
  metodeBayar: PayMethod;
  splitPayments?: SplitPaymentPart[];
  nhari: number;
  jatuhTempo: string;
  pelanggan: string;
  sales: string;
  items: SaleItem[];
  subtotal: number;
  diskonPersen: number;
  diskonNominal: number;
  pajakNominal: number;
  total: number;
  bayar: number;
  kembali: number;
  terbayar: number;
  cicilan?: InstallmentPayment[];
  poinDipakai?: number;
  potonganPoin?: number;
  poinDidapat?: number;
  returnedAmount?: number;
  status: 'Lunas' | 'Belum Lunas' | 'Retur Sebagian' | 'Retur';
  operator: string;
}

export interface PurchaseItem {
  productId: string;
  kode: string;
  nama: string;
  satuan: string;
  unitMultiplier?: number;
  qty: number;
  hargaBeli: number;
  total: number;
}

export interface Purchase {
  id: string;
  faktur: string;
  tanggal: string;
  waktu: string;
  jenisBayar: PayType;
  nhari: number;
  jatuhTempo: string;
  suplier: string;
  items: PurchaseItem[];
  diskonNominal?: number;
  ongkir?: number;
  total: number;
  bayar: number;
  terbayar: number;
  cicilan?: InstallmentPayment[];
  status: 'Lunas' | 'Belum Lunas' | 'Retur';
  operator: string;
}

export interface Expense {
  id: string;
  faktur: string;
  tanggal: string;
  waktu: string;
  kategori: string;
  total: number;
  keterangan: string;
  operator: string;
}

export interface CashflowEntry {
  id: string;
  faktur: string;
  tanggal: string;
  waktu: string;
  jenis: 'Masuk' | 'Keluar';
  kategori: string;
  pemasukan: number;
  pengeluaran: number;
  keterangan: string;
  operator: string;
}

export interface StockMovement {
  id: string;
  tanggal: string;
  waktu: string;
  productId: string;
  kode: string;
  nama: string;
  tipe: 'Penjualan' | 'Pembelian' | 'Retur Jual' | 'Retur Beli' | 'Opname';
  qtyDelta: number;
  stokAkhir: number;
  faktur: string;
  keterangan: string;
  operator: string;
}

export interface OpnameRecord {
  id: string;
  tanggal: string;
  waktu: string;
  productId: string;
  kode: string;
  nama: string;
  stokSistem: number;
  stokFisik: number;
  selisih: number;
  nilaiSelisih: number;
  alasan: string;
  operator: string;
}

export interface PendingBill {
  id: string;
  label: string;
  tanggal: string;
  waktu: string;
  pelanggan: string;
  sales: string;
  items: SaleItem[];
  diskonPersen: number;
}

export interface ShiftRecord {
  id: string;
  operator: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  closingCash?: number;
  expectedCash?: number;
  diff?: number;
  status: 'OPEN' | 'CLOSED';
}

export interface AuditLogEntry {
  id: string;
  tanggal: string;
  waktu: string;
  operator: string;
  role: UserRole;
  action: string;
  target: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface PromoRule {
  id: string;
  nama: string;
  tipe: 'buy_x_get_y' | 'percent_product' | 'percent_category' | 'member_discount';
  target?: string;
  minQty?: number;
  bonusQty?: number;
  diskonPersen?: number;
  mulaiTanggal: string;
  akhirTanggal: string;
  aktif: boolean;
}

export interface StoreSettings {
  namaToko: string;
  alamat: string;
  telepon: string;
  footerStruk: string;
  ukuranKertas: PaperSize;
  pajakAktif: boolean;
  pajakPersen: number;
  logoDataUrl?: string;
  autoPrintSilent?: boolean;
  printerName?: string;
  printMode?: 'gdi' | 'escpos';
  autoCutPaper?: boolean;
  autoOpenDrawer?: boolean;
  backupFolder?: string;
  poinAktif?: boolean;
  poinPerRupiah?: number;
  nilaiTukarPoin?: number;
  qrisImageDataUrl?: string;
  qrisPayload?: string;
  qrisMode?: 'static_image' | 'dynamic_payload';
}
