export interface User {
  id: string;
  name: string;
  role: 'Kasir' | 'Supervisor' | 'Gudang' | 'Admin' | string;
  is_active: boolean;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  base_price: number;
  cost_price: number;
  stock_qty: number;
  min_stock: number;
  is_active: boolean;
}

export interface CartItem {
  product: Product;
  qty: number;
  discount: number;
  note: string;
  lastUpdated?: number;
}

export interface HoldBill {
  id: string;
  label: string;
  customerName: string;
  items: CartItem[];
  globalDiscount: number;
  createdAt: string;
}

export interface Shift {
  id: string;
  user_id: string;
  user_name: string;
  opening_cash: number;
  closing_cash?: number | null;
  expected_cash?: number | null;
  diff?: number | null;
  status: 'OPEN' | 'CLOSED' | string;
  opened_at: string;
  closed_at?: string | null;
}

export interface PaymentInput {
  method: 'TUNAI' | 'QRIS' | 'DEBIT' | 'TRANSFER' | 'KASBON';
  amount: number;
  reference_no: string;
}

export interface CheckoutResponse {
  transaction_id: string;
  invoice_no: string;
  created_at: string;
  total: number;
  change_amount: number;
}

export interface TransactionSummary {
  id: string;
  invoice_no: string;
  customer_name: string;
  total: number;
  status: string;
  payment_methods: string;
  created_at: string;
}

export interface DailyReport {
  date: string;
  gross_sales: number;
  net_sales: number;
  total_cogs: number;
  gross_profit: number;
  transaction_count: number;
  avg_basket: number;
  cash_sales: number;
  non_cash_sales: number;
  hourly_sales: { hour: string; total: number; count: number }[];
  top_products: { product_name: string; qty_sold: number; revenue: number }[];
}
