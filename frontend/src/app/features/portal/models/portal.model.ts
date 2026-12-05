export interface PortalSummary {
  customerId: number;
  storeName: string;
  ownerName: string;
  currentDebt: number;
  creditLimit: number;
  availableCredit: number;
  overLimit: boolean;
  totalOrders: number;
  pendingInvoices: number;
  overdueInvoices: number;
  nextDueDate: string | null;
  /** The store's salesperson, who confirms its catalog orders. */
  sellerName: string | null;
  ordersToConfirm: number;
}

/** A product as the store sees it in the catalog (never the exact stock). */
export interface CatalogProduct {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  categoryId: number | null;
  categoryName: string | null;
  unit: string | null;
  price: number;
  available: boolean;
  /** Units bought in the last 90 days (0 = never). */
  usualQuantity: number;
}
