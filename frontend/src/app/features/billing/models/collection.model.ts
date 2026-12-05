import { InvoiceStatus } from './invoice.model';

export interface AgingBuckets {
  current: number;
  d1to30: number;
  d31to60: number;
  d61to90: number;
  over90: number;
  total: number;
}

export interface AgingCustomer {
  customerId: number;
  storeName: string;
  ownerName: string | null;
  phone: string | null;
  email: string | null;
  sellerName: string | null;
  openInvoices: number;
  maxDaysOverdue: number;
  oldestDueDate: string | null;
  buckets: AgingBuckets;
  lastReminderAt: string | null;
}

export interface AgingReport {
  asOf: string;
  totals: AgingBuckets;
  customersWithDebt: number;
  overdueCustomers: number;
  customers: AgingCustomer[];
}

export interface OpenInvoice {
  invoiceId: number;
  invoiceNumber: string;
  orderNumber: string;
  dueDate: string | null;
  daysOverdue: number;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status: InvoiceStatus;
}

export type ReminderChannel = 'WHATSAPP' | 'EMAIL';

export interface Reminder {
  id: number;
  channel: ReminderChannel;
  amountDue: number;
  invoices: number;
  recipient: string | null;
  sentByName: string | null;
  createdAt: string;
}

export interface CustomerStatement {
  customer: AgingCustomer;
  invoices: OpenInvoice[];
  reminders: Reminder[];
}

export interface WhatsappReminder {
  phone: string;
  text: string;
  reminder: Reminder;
}

export type BucketKey = keyof Omit<AgingBuckets, 'total'>;

/** Label + colour of each age bucket, from "por vencer" (calm) to "+90" (alarm). */
export const BUCKETS: { key: BucketKey; label: string; short: string; color: string }[] = [
  { key: 'current', label: 'Por vencer', short: 'Por vencer', color: '#3f8f6b' },
  { key: 'd1to30', label: '1 a 30 días', short: '1–30', color: '#d9a227' },
  { key: 'd31to60', label: '31 a 60 días', short: '31–60', color: '#e07b2a' },
  { key: 'd61to90', label: '61 a 90 días', short: '61–90', color: '#d0533b' },
  { key: 'over90', label: 'Más de 90 días', short: '+90', color: '#8f2d3a' },
];

export function bucketOfDays(days: number): BucketKey {
  if (days <= 0) return 'current';
  if (days <= 30) return 'd1to30';
  if (days <= 60) return 'd31to60';
  if (days <= 90) return 'd61to90';
  return 'over90';
}
