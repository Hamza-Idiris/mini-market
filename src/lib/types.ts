export type Role = 'cashier' | 'supervisor';
export interface User { id: string; code: string; name: string; role: Role }
export interface Unit { name: string; ratio: number; price: number; decimal?: boolean }
export interface Product {
  id: string; name: string; sku: string; barcode: string; category: string; emoji: string; image?: string;
  baseUnit: string; stock: number; lowStock: number; quick?: boolean; units: Unit[];
}
export interface PaymentMethod { id: string; label: string; kind: 'cash' | 'mobile' | 'other'; needsRef: boolean }
export interface Settings {
  shopName: string; shopAddress: string; shopPhone: string; currency: string;
  maxDiscountPct: number; paymentMethods: PaymentMethod[];
  printer?: { mode: 'off' | 'network' | 'system'; autoPrint: boolean; openDrawer: boolean; paperWidth: 58 | 80 };
}
export interface CartLine { key: string; productId: string; unit: string; qty: number }
export interface SaleItem {
  productId: string; name: string; unit: string; ratio: number; unitPrice: number; qty: number; baseQty: number; subtotal: number;
}
export interface Sale {
  id: string; receiptNo: string; createdAt: number; cashierId: string; cashierName: string; sessionId: string | null;
  items: SaleItem[]; subtotal: number; discount: number; total: number;
  method: string; methodLabel: string; received: number; change: number; reference?: string;
  synced: boolean; syncError?: string; needsReview?: boolean;
  customerName?: string; balanceAfter?: number;
}
export interface Session {
  id: string; cashierId: string; cashierName: string; startedAt: number; openingCash: number;
  status: 'open' | 'closing_requested' | 'closed';
}
export interface Auth { token: string; user: User }
