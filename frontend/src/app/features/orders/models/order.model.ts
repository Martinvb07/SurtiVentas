export type OrderStatus =
  | 'POR_CONFIRMAR'
  | 'CREADO'
  | 'PENDIENTE_APROBACION'
  | 'APROBADO'
  | 'EN_ALISTAMIENTO'
  | 'ALISTADO'
  | 'ASIGNADO_RUTA'
  | 'ENTREGADO'
  | 'NOVEDAD'
  | 'FACTURADO'
  | 'PAGADO'
  | 'CARTERA_PENDIENTE'
  | 'CANCELADO';

export type OrderOrigin = 'VISITA' | 'PORTAL';

export interface OrderLine {
  id: number;
  productId: number;
  productSku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  status: OrderStatus;
  /** VISITA: taken by the salesperson · PORTAL: placed by the store from the catalog. */
  origin: OrderOrigin;
  /** Salesperson credited with the sale (confirms the store's catalog orders). */
  sellerId: number | null;
  sellerName: string | null;
  createdById: number;
  assignedDriverId: number | null;
  assignedDriverName: string | null;
  totalAmount: number;
  lines: OrderLine[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderLineRequest {
  productId: number;
  quantity: number;
}

export interface OrderCreateRequest {
  customerId: number;
  lines: OrderLineRequest[];
  /** Client-generated UUID for offline-synced orders (idempotency key). */
  clientRequestId?: string;
}

export interface OrderTransitionRequest {
  targetStatus: OrderStatus;
  note: string | null;
  driverId?: number | null;
}

export interface OrderHistoryEntry {
  id: number;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  changedById: number;
  changedByName: string;
  note: string | null;
  changedAt: string;
}
