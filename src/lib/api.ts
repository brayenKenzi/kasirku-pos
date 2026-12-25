import { invoke } from '@tauri-apps/api/core';
import type {
  CheckoutResponse,
  DailyReport,
  PaymentInput,
  Product,
  Shift,
  TransactionSummary,
  User,
} from '../types';

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const mockProducts: Product[] = [
  { id: 'p-1', sku: 'SKU-001', barcode: '8991001001', name: 'Kopi Susu Gula Aren', category: 'Minuman', unit: 'cup', base_price: 18000, cost_price: 7500, stock_qty: 48, min_stock: 10, is_active: true },
  { id: 'p-2', sku: 'SKU-002', barcode: '8991001002', name: 'Americano Iced', category: 'Minuman', unit: 'cup', base_price: 15000, cost_price: 5000, stock_qty: 60, min_stock: 10, is_active: true },
  { id: 'p-3', sku: 'SKU-003', barcode: '8991001003', name: 'Matcha Latte', category: 'Minuman', unit: 'cup', base_price: 22000, cost_price: 9500, stock_qty: 25, min_stock: 8, is_active: true },
  { id: 'p-4', sku: 'SKU-004', barcode: '8991001004', name: 'Croissant Butter', category: 'Makanan', unit: 'pcs', base_price: 20000, cost_price: 9000, stock_qty: 18, min_stock: 5, is_active: true },
  { id: 'p-5', sku: 'SKU-005', barcode: '8991001005', name: 'Roti Bakar Cokelat Keju', category: 'Makanan', unit: 'porsi', base_price: 18000, cost_price: 7000, stock_qty: 30, min_stock: 5, is_active: true },
  { id: 'p-6', sku: 'SKU-006', barcode: '8991001006', name: 'Indomie Goreng Spesial', category: 'Makanan', unit: 'porsi', base_price: 14000, cost_price: 5500, stock_qty: 4, min_stock: 10, is_active: true },
  { id: 'p-7', sku: 'SKU-007', barcode: '8991001007', name: 'Air Mineral 600ml', category: 'Minuman', unit: 'btl', base_price: 5000, cost_price: 2200, stock_qty: 120, min_stock: 24, is_active: true },
  { id: 'p-8', sku: 'SKU-008', barcode: '8991001008', name: 'Teh Botol Sosro 350ml', category: 'Minuman', unit: 'btl', base_price: 6000, cost_price: 3200, stock_qty: 72, min_stock: 12, is_active: true },
];
const mockTransactions: TransactionSummary[] = [];

export const api = {
  listUsers: async (): Promise<User[]> => {
    if (!isTauri()) {
      return [
        { id: 'u-admin', name: 'Owner / Admin', role: 'Admin', is_active: true },
        { id: 'u-spv', name: 'Rina (Supervisor)', role: 'Supervisor', is_active: true },
        { id: 'u-kasir', name: 'Budi (Kasir)', role: 'Kasir', is_active: true },
      ];
    }
    return invoke('list_users');
  },

  loginWithPin: async (userId: string, pin: string): Promise<User> => {
    if (!isTauri()) {
      if (pin === '123456' || pin === '111111' || pin === '000000') {
        const users = await api.listUsers();
        return users.find((u) => u.id === userId) || users[0];
      }
      throw new Error('PIN salah');
    }
    return invoke('login_with_pin', { userId, pin });
  },

  getActiveShift: async (): Promise<Shift | null> => {
    if (!isTauri()) return null;
    return invoke('get_active_shift');
  },

  openShift: async (userId: string, openingCash: number): Promise<Shift> => {
    if (!isTauri()) {
      return {
        id: 'shift-demo',
        user_id: userId,
        user_name: 'Kasir Demo',
        opening_cash: openingCash,
        status: 'OPEN',
        opened_at: new Date().toISOString(),
      };
    }
    return invoke('open_shift', { userId, openingCash });
  },

  closeShift: async (shiftId: string, closingCash: number, notes: string): Promise<Shift> => {
    if (!isTauri()) {
      return {
        id: shiftId,
        user_id: 'u-kasir',
        user_name: 'Kasir Demo',
        opening_cash: 200000,
        closing_cash: closingCash,
        expected_cash: 200000,
        diff: closingCash - 200000,
        status: 'CLOSED',
        opened_at: new Date().toISOString(),
        closed_at: new Date().toISOString(),
      };
    }
    return invoke('close_shift', { shiftId, closingCash, notes });
  },

  listProducts: async (search = '', category = 'Semua'): Promise<Product[]> => {
    if (!isTauri()) {
      return mockProducts.filter(
        (p) =>
          (category === 'Semua' || p.category === category) &&
          (!search || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase()))
      );
    }
    return invoke('list_products', { search, category });
  },

  createProduct: async (req: Omit<Product, 'id' | 'is_active'>): Promise<Product> => {
    if (!isTauri()) {
      const p: Product = { ...req, id: `p-${Date.now()}`, is_active: true };
      mockProducts.push(p);
      return p;
    }
    return invoke('create_product', { req });
  },

  updateProduct: async (req: Omit<Product, 'stock_qty' | 'is_active'>): Promise<void> => {
    if (!isTauri()) return;
    return invoke('update_product', { req });
  },

  adjustStock: async (
    productId: string,
    qtyDelta: number,
    movementType: string,
    note: string
  ): Promise<number> => {
    if (!isTauri()) {
      const p = mockProducts.find((x) => x.id === productId);
      if (p) p.stock_qty = Math.max(0, p.stock_qty + qtyDelta);
      return p?.stock_qty || 0;
    }
    return invoke('adjust_stock', { productId, qtyDelta, movementType, note });
  },

  checkout: async (payload: {
    shift_id: string;
    user_id: string;
    customer_name: string;
    items: {
      product_id: string;
      product_name: string;
      qty: number;
      unit_price: number;
      cost_price: number;
      discount: number;
      note: string;
    }[];
    subtotal: number;
    global_discount: number;
    tax_amount: number;
    total: number;
    payments: PaymentInput[];
    change_amount: number;
  }): Promise<CheckoutResponse> => {
    if (!isTauri()) {
      const now = new Date().toISOString();
      const invoice_no = `INV-DEMO-${Date.now().toString().slice(-4)}`;
      for (const item of payload.items) {
        const p = mockProducts.find((x) => x.id === item.product_id);
        if (p) p.stock_qty = Math.max(0, p.stock_qty - item.qty);
      }
      mockTransactions.unshift({
        id: `tx-${Date.now()}`,
        invoice_no,
        customer_name: payload.customer_name,
        total: payload.total,
        status: 'PAID',
        payment_methods: payload.payments.map((p) => p.method).join(', '),
        created_at: now,
      });
      return { transaction_id: `tx-${Date.now()}`, invoice_no, created_at: now, total: payload.total, change_amount: payload.change_amount };
    }
    return invoke('checkout', { req: payload });
  },

  listTransactions: async (limit = 50): Promise<TransactionSummary[]> => {
    if (!isTauri()) return mockTransactions.slice(0, limit);
    return invoke('list_transactions', { limit });
  },

  voidTransaction: async (transactionId: string, supervisorPin: string, reason: string): Promise<void> => {
    if (!isTauri()) return;
    return invoke('void_transaction', { transactionId, supervisorPin, reason });
  },

  getDailyReport: async (date: string): Promise<DailyReport> => {
    if (!isTauri()) {
      const net = mockTransactions.reduce((s, t) => s + t.total, 0);
      const count = mockTransactions.length;
      return {
        date,
        gross_sales: net,
        net_sales: net,
        total_cogs: Math.round(net * 0.45),
        gross_profit: Math.round(net * 0.55),
        transaction_count: count,
        avg_basket: count ? Math.round(net / count) : 0,
        cash_sales: net,
        non_cash_sales: 0,
        hourly_sales: [],
        top_products: [],
      };
    }
    return invoke('get_daily_report', { date });
  },
};
