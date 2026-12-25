import { create } from 'zustand';
import type { CartItem, CheckoutResponse, HoldBill, Product, Shift, User } from '../types';
import { soundBeep } from '../lib/audio';

interface PosState {
  currentUser: User | null;
  activeShift: Shift | null;
  theme: 'dark' | 'light';
  activeScreen: 'pos' | 'products' | 'reports' | 'history';

  cart: CartItem[];
  customerName: string;
  globalDiscount: number;
  taxEnabled: boolean;
  holdBills: HoldBill[];
  lastReceipt: {
    response: CheckoutResponse;
    items: CartItem[];
    customerName: string;
    paymentMethod: string;
    paidAmount: number;
  } | null;

  setUser: (user: User | null) => void;
  setShift: (shift: Shift | null) => void;
  toggleTheme: () => void;
  setScreen: (screen: 'pos' | 'products' | 'reports' | 'history') => void;

  addToCart: (product: Product) => void;
  updateQty: (productId: string, delta: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  setCustomerName: (name: string) => void;
  setGlobalDiscount: (amount: number) => void;
  toggleTax: () => void;

  holdCurrentBill: (label?: string) => void;
  resumeHoldBill: (id: string) => void;
  setLastReceipt: (receipt: PosState['lastReceipt']) => void;
}

export const usePosStore = create<PosState>((set, get) => ({
  currentUser: null,
  activeShift: null,
  theme: 'dark',
  activeScreen: 'pos',

  cart: [],
  customerName: 'Umum',
  globalDiscount: 0,
  taxEnabled: false,
  holdBills: [],
  lastReceipt: null,

  setUser: (user) => set({ currentUser: user }),
  setShift: (shift) => set({ activeShift: shift }),
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'dark' ? 'light' : 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      return { theme: next };
    }),
  setScreen: (screen) => set({ activeScreen: screen }),

  addToCart: (product) => {
    if (product.stock_qty <= 0) return;
    soundBeep();
    set((s) => {
      const existing = s.cart.find((c) => c.product.id === product.id);
      const now = Date.now();
      if (existing) {
        if (existing.qty >= product.stock_qty) return s;
        return {
          cart: s.cart.map((c) =>
            c.product.id === product.id ? { ...c, qty: c.qty + 1, lastUpdated: now } : c
          ),
        };
      }
      return {
        cart: [...s.cart, { product, qty: 1, discount: 0, note: '', lastUpdated: now }],
      };
    });
  },

  updateQty: (productId, delta) => {
    set((s) => ({
      cart: s.cart
        .map((c) => {
          if (c.product.id !== productId) return c;
          const nextQty = Math.min(c.product.stock_qty, c.qty + delta);
          return nextQty <= 0 ? null : { ...c, qty: nextQty, lastUpdated: Date.now() };
        })
        .filter((c): c is CartItem => c !== null),
    }));
  },

  removeFromCart: (productId) =>
    set((s) => ({ cart: s.cart.filter((c) => c.product.id !== productId) })),

  clearCart: () => set({ cart: [], customerName: 'Umum', globalDiscount: 0 }),

  setCustomerName: (name) => set({ customerName: name || 'Umum' }),
  setGlobalDiscount: (amount) => set({ globalDiscount: Math.max(0, amount) }),
  toggleTax: () => set((s) => ({ taxEnabled: !s.taxEnabled })),

  holdCurrentBill: (label) => {
    const { cart, customerName, globalDiscount, holdBills } = get();
    if (cart.length === 0) return;
    const bill: HoldBill = {
      id: `hold-${Date.now()}`,
      label: label || `Antrean #${holdBills.length + 1}`,
      customerName,
      items: cart,
      globalDiscount,
      createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
    set({
      holdBills: [bill, ...holdBills],
      cart: [],
      customerName: 'Umum',
      globalDiscount: 0,
    });
  },

  resumeHoldBill: (id) => {
    const { holdBills } = get();
    const target = holdBills.find((b) => b.id === id);
    if (!target) return;
    set({
      cart: target.items,
      customerName: target.customerName,
      globalDiscount: target.globalDiscount,
      holdBills: holdBills.filter((b) => b.id !== id),
    });
  },

  setLastReceipt: (lastReceipt) => set({ lastReceipt }),
}));
