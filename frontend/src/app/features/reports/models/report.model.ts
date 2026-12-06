export interface ProfitRow {
  key: string;
  label: string;
  detail?: string;
  units: number;
  orders: number;
  revenue: number;
  cost: number;
  margin: number;
  /** Over the revenue with a known cost; missing when nothing could be costed. */
  marginPct?: number;
  revenueWithoutCost: number;
}

export type ProfitGroup = 'product' | 'category' | 'customer' | 'seller';

export interface ProfitabilityReport {
  from: string;
  to: string;
  groupBy: ProfitGroup;
  totals: ProfitRow;
  rows: ProfitRow[];
  productsWithoutCost: string[];
}

export interface PeriodStats {
  label: string;
  from: string;
  to: string;
  sales: number;
  orders: number;
  avgTicket: number;
  customers: number;
  units: number;
  margin: number;
}

export interface DeltaRow {
  label: string;
  current: number;
  previous: number;
  changePct?: number;
}

export interface CumulativePoint {
  day: number;
  current?: number;
  previous?: number;
}

export type ComparePeriod = 'day' | 'week' | 'month';

export interface ComparisonReport {
  period: ComparePeriod;
  current: PeriodStats;
  previous: PeriodStats;
  lastYear: PeriodStats;
  series: CumulativePoint[];
  bySeller: DeltaRow[];
  byCategory: DeltaRow[];
  risers: DeltaRow[];
  fallers: DeltaRow[];
}

export interface InactiveCustomer {
  customerId: number;
  storeName: string;
  ownerName?: string;
  phone?: string;
  address?: string;
  sellerId?: number;
  sellerName?: string;
  currentDebt: number;
  lastOrderAt?: string;
  daysInactive: number;
  orders: number;
  avgTicket: number;
  totalBought: number;
}

export interface RankingRow {
  position: number;
  sellerId: number;
  sellerName: string;
  sales: number;
  orders: number;
  customers: number;
  targetAmount?: number;
  attainmentPct?: number;
  goalMet: boolean;
  me: boolean;
}

export interface DailySummary {
  date: string;
  sales: number;
  salesPrev: number;
  orders: number;
  ordersPrev: number;
  avgTicket: number;
  margin: number;
  marginPct?: number;
  invoiced: number;
  collected: number;
  delivered: number;
  incidents: number;
  newCustomers: number;
  customersServed: number;
  monthSales: number;
  overdueDebt: number;
  lowStockProducts: number;
  expiringLots: number;
  topProducts: ProfitRow[];
  sellers: ProfitRow[];
}

/** % change, or null when there is nothing to compare with. */
export function pctChange(now: number, before: number): number | null {
  if (!before) return null;
  return ((now - before) / before) * 100;
}
