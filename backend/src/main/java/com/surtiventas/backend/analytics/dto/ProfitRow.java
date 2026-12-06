package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;

/**
 * Margin of one product, category, customer or seller. {@code marginPct} is
 * over the revenue whose cost is known; {@code revenueWithoutCost} is the part
 * that couldn't be costed (products without a cost yet).
 */
public record ProfitRow(
        String key,
        String label,
        String detail,
        long units,
        long orders,
        BigDecimal revenue,
        BigDecimal cost,
        BigDecimal margin,
        BigDecimal marginPct,
        BigDecimal revenueWithoutCost
) {
}
