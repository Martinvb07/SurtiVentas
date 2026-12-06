package com.surtiventas.backend.product.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** A lot with units left that is expired ({@code daysLeft < 0}) or close to expiring. */
public record ExpiringBatchResponse(
        Long batchId,
        Long productId,
        String sku,
        String productName,
        String batchNumber,
        int quantity,
        LocalDate expirationDate,
        long daysLeft,
        BigDecimal value
) {
}
