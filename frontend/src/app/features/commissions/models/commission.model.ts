/** A salesperson's commission for a month (computed from their sales + goal). */
export interface Commission {
  sellerId: number;
  sellerName: string;
  month: string;
  targetAmount: number | null;
  commissionRate: number | null;
  bonusRate: number | null;
  achievedSales: number;
  attainmentPct: number | null;
  hasGoal: boolean;
  goalMet: boolean;
  appliedRate: number | null;
  commission: number;
  /** Orders the salesperson took on visits, paid at the base (+bonus) rate. */
  visitSales: number;
  visitCommission: number;
  /** Orders the stores placed from the catalog, paid at the catalog rate. */
  portalSales: number;
  portalCommissionRate: number | null;
  portalCommission: number;
}

export interface SalesGoal {
  id: number;
  sellerId: number;
  sellerName: string;
  month: string;
  targetAmount: number;
  commissionRate: number;
  bonusRate: number;
  portalCommissionRate: number;
}

export interface SalesGoalRequest {
  sellerId: number;
  month: string;
  targetAmount: number;
  commissionRate: number;
  bonusRate: number;
  portalCommissionRate: number;
}
