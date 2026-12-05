package com.surtiventas.backend.commission.dto;

import java.math.BigDecimal;

/**
 * A salesperson's commission for a month: their achieved sales against the
 * target (if any), whether the goal was met, the rate applied, and the
 * resulting commission. Goal-related fields are null when no goal is set.
 *
 * Visit orders pay the base rate (+ bonus when the goal is met); catalog
 * (portal) orders pay the separate portal rate. Both count toward the goal.
 */
public record CommissionResponse(
        Long sellerId,
        String sellerName,
        String month,
        BigDecimal targetAmount,
        BigDecimal commissionRate,
        BigDecimal bonusRate,
        BigDecimal achievedSales,
        BigDecimal attainmentPct,
        boolean hasGoal,
        boolean goalMet,
        BigDecimal appliedRate,
        BigDecimal commission,
        /** Sales the seller took on visits, and their commission at the visit rate. */
        BigDecimal visitSales,
        BigDecimal visitCommission,
        /** Sales the seller's stores placed from the catalog, at the portal rate. */
        BigDecimal portalSales,
        BigDecimal portalCommissionRate,
        BigDecimal portalCommission
) {
}
