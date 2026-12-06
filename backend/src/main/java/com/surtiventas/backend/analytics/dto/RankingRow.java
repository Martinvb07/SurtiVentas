package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;

public record RankingRow(
        int position,
        Long sellerId,
        String sellerName,
        BigDecimal sales,
        long orders,
        long customers,
        BigDecimal targetAmount,
        BigDecimal attainmentPct,
        boolean goalMet,
        boolean me
) {
}
