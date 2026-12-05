export type InvoiceStatus = 'PENDIENTE' | 'PARCIAL' | 'PAGADA';

export type PaymentMethod = 'EFECTIVO' | 'NEQUI' | 'DAVIPLATA' | 'TRANSFERENCIA' | 'TARJETA' | 'OTRO';

export interface Payment {
  id: number;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  registeredByName: string;
  paidAt: string;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  orderId: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  /** Value of returned goods (credit notes) taken off the balance. */
  creditedAmount: number;
  balance: number;
  status: InvoiceStatus;
  overdue: boolean;
  issuedAt: string;
  payments: Payment[];
}

export interface BillableOrder {
  orderId: number;
  orderNumber: string;
  customerId: number;
  customerName: string;
  totalAmount: number;
  createdAt: string;
}

export interface InvoiceLineReview {
  productId: number;
  productName: string;
  sku: string;
  quantity: number;
  stock: number;
  sufficient: boolean;
}

export interface GenerateInvoiceRequest {
  orderId: number;
  dueDate: string;
}

export interface RegisterPaymentRequest {
  amount: number;
  method: PaymentMethod;
  reference: string | null;
}

/** The scanned proof of payment (comprobante) + its OCR reconciliation. */
export interface PaymentReceipt {
  id: number;
  paymentId: number;
  fileName: string;
  contentType: string;
  extractedText: string | null;
  detectedAmount: number | null;
  detectedReference: string | null;
  paymentAmount: number;
  difference: number | null;
  matched: boolean;
  uploadedByName: string | null;
  createdAt: string;
}

export interface ReturnableLine {
  productId: number;
  sku: string;
  productName: string;
  sold: number;
  returned: number;
  available: number;
  /** Net price charged per unit: what each returned unit credits. */
  unitPrice: number;
}

export interface CreditNoteLine {
  productId: number;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  restocked: boolean;
}

/** Goods a store returned against an invoice (nota crédito). */
export interface CreditNote {
  id: number;
  noteNumber: string;
  invoiceId: number;
  invoiceNumber: string;
  customerId: number;
  customerName: string;
  reason: string;
  totalAmount: number;
  /** Taken off the invoice balance. */
  appliedAmount: number;
  /** Exceeded the balance (already paid): to give back to the store. */
  refundAmount: number;
  createdByName: string;
  createdAt: string;
  lines: CreditNoteLine[];
}

export interface CreditNoteRequest {
  reason: string;
  lines: { productId: number; quantity: number; restock: boolean }[];
}
