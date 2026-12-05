import { OrderLineRequest } from '../orders/models/order.model';

export type PromotionType = 'VOLUMEN' | 'COMBO';

export interface PromotionItem {
  productId: number;
  sku: string;
  productName: string;
  quantity: number;
  listPrice: number;
}

export interface Promotion {
  id: number;
  name: string;
  type: PromotionType;
  productId: number | null;
  productName: string | null;
  minQuantity: number | null;
  discountPercent: number | null;
  comboPrice: number | null;
  /** COMBO: what the set costs at list prices. */
  normalPrice: number | null;
  startsOn: string | null;
  endsOn: string | null;
  active: boolean;
  /** Active and within its dates today. */
  running: boolean;
  label: string;
  items: PromotionItem[];
}

export interface PromotionRequest {
  name: string;
  type: PromotionType;
  productId?: number | null;
  minQuantity?: number | null;
  discountPercent?: number | null;
  comboPrice?: number | null;
  startsOn?: string | null;
  endsOn?: string | null;
  items?: { productId: number; quantity: number }[];
}

export interface CustomerPrice {
  productId: number;
  sku: string;
  productName: string;
  unit: string | null;
  listPrice: number;
  price: number;
  /** % below the list price (negative: above it). */
  discountPercent: number;
  updatedAt: string;
}

export interface QuoteLine {
  productId: number;
  sku: string;
  productName: string;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  subtotal: number;
  /** Why the price is lower. */
  note: string | null;
  /** "Lleva 2 más y ahorra 8%". */
  hint: string | null;
}

export interface QuoteCombo {
  promotionId: number;
  name: string;
  times: number;
  discount: number;
}

/** An order priced exactly as the server will price it. */
export interface Quote {
  lines: QuoteLine[];
  combos: QuoteCombo[];
  subtotal: number;
  discount: number;
  total: number;
  savings: number;
}

export interface QuoteRequest {
  customerId: number | null;
  lines: OrderLineRequest[];
}
