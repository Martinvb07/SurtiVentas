import { PaymentMethod } from '../../billing/models/invoice.model';
import { OrderStatus } from '../../orders/models/order.model';

export interface DeliveryStop {
  orderId: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  ownerName: string | null;
  phone: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  totalAmount: number;
  invoiceNumber: string | null;
  /** What the store still owes on this order's invoice: what to collect. */
  balance: number;
}

export interface DeliveryResult {
  orderId: number;
  orderNumber: string;
  status: OrderStatus;
  collected: number;
  method: PaymentMethod | null;
  pendingBalance: number;
}

export interface DeliveryProof {
  orderId: number;
  receivedByName: string | null;
  hasPhoto: boolean;
  hasSignature: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  note: string | null;
  deliveredByName: string;
  deliveredAt: string;
}

export interface CompleteDelivery {
  receivedByName?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  note?: string;
  paymentAmount?: number;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  photo?: Blob | null;
  signature?: Blob | null;
}

export interface CollectionLine {
  paymentId: number;
  orderNumber: string;
  invoiceNumber: string;
  customerName: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  paidAt: string;
}

export interface MethodTotal {
  method: PaymentMethod;
  count: number;
  amount: number;
}

export interface OpenCash {
  payments: CollectionLine[];
  byMethod: MethodTotal[];
  cashTotal: number;
  digitalTotal: number;
  total: number;
}

export type CashCloseStatus = 'PENDIENTE' | 'RECIBIDO';

export interface CashClose {
  id: number;
  driverId: number;
  driverName: string;
  closeDate: string;
  paymentsCount: number;
  cashTotal: number;
  digitalTotal: number;
  total: number;
  declaredCash: number;
  difference: number;
  note: string | null;
  status: CashCloseStatus;
  receivedByName: string | null;
  receivedAt: string | null;
  receivedNote: string | null;
  createdAt: string;
  byMethod: MethodTotal[] | null;
  payments: CollectionLine[] | null;
}

/** Label + icon + colour for each way a store can pay. */
export const PAYMENT_LOOK: Record<PaymentMethod, { label: string; icon: string; color: string }> = {
  EFECTIVO: { label: 'Efectivo', icon: 'payments', color: '#2f855a' },
  NEQUI: { label: 'Nequi', icon: 'smartphone', color: '#a0287a' },
  DAVIPLATA: { label: 'Daviplata', icon: 'smartphone', color: '#d62d2d' },
  TRANSFERENCIA: { label: 'Transferencia', icon: 'account_balance', color: '#2b6cb0' },
  TARJETA: { label: 'Tarjeta', icon: 'credit_card', color: '#6b46c1' },
  OTRO: { label: 'Otro', icon: 'more_horiz', color: '#718096' },
};
