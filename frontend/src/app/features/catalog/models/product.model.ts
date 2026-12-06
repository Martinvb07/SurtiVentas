import { Category } from './category.model';
import { UnitOfMeasure } from './unit-of-measure.model';

export interface Product {
  id: number;
  sku: string;
  barcode?: string | null;
  name: string;
  description: string | null;
  category: Category;
  unitOfMeasure: UnitOfMeasure;
  price: number;
  stock: number;
  minStock: number;
  lowStock: boolean;
  batchTracked: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCreateRequest {
  sku: string;
  barcode: string | null;
  name: string;
  description: string | null;
  categoryId: number;
  unitOfMeasureId: number;
  price: number;
  initialStock: number;
  minStock: number;
  batchTracked: boolean;
}

export interface ProductUpdateRequest {
  name: string;
  barcode: string | null;
  description: string | null;
  categoryId: number;
  unitOfMeasureId: number;
  price: number;
  minStock: number;
  batchTracked: boolean;
  active: boolean;
}

export interface StockMovementRequest {
  quantityDelta: number;
  reason: string;
}

export interface StockMovement {
  id: number;
  quantityDelta: number;
  reason: string;
  createdById: number;
  createdByName: string;
  createdAt: string;
}

/** A lot of a batch-tracked product: {@code quantity} is what is left of it. */
export interface ProductBatch {
  id: number;
  batchNumber: string;
  quantity: number;
  receivedQuantity: number;
  expirationDate: string;
}

export interface ProductBatchRequest {
  batchNumber: string;
  quantity: number;
  expirationDate: string;
}

/** A lot with units left that is expired (daysLeft < 0) or about to expire. */
export interface ExpiringBatch {
  batchId: number;
  productId: number;
  sku: string;
  productName: string;
  batchNumber: string;
  quantity: number;
  expirationDate: string;
  daysLeft: number;
  value: number;
}

/** FEFO picking hint: take {@code quantity} units from this lot. */
export interface FefoPick {
  batchNumber: string;
  expirationDate: string;
  quantity: number;
}

export type InventoryCountStatus = 'EN_CURSO' | 'CERRADO' | 'ANULADO';

/** In a blind count (the warehouse while counting) expected/difference come empty. */
export interface InventoryCountLine {
  productId: number;
  sku: string;
  barcode?: string | null;
  productName: string;
  categoryName?: string | null;
  expected?: number | null;
  counted?: number | null;
  difference?: number | null;
  unitPrice: number;
  differenceValue?: number | null;
  countedAt?: string | null;
}

export interface InventoryCount {
  id: number;
  countNumber: string;
  status: InventoryCountStatus;
  scope: string;
  note?: string | null;
  createdByName: string;
  closedByName?: string | null;
  createdAt: string;
  closedAt?: string | null;
  totalLines: number;
  countedLines: number;
  linesWithDifference?: number | null;
  shortageUnits?: number | null;
  shortageValue?: number | null;
  surplusUnits?: number | null;
  surplusValue?: number | null;
  blind: boolean;
  lines: InventoryCountLine[];
}
