package com.surtiventas.backend.analytics;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * A sold line with its share of the order-level discount already taken off
 * ({@code revenue}). {@code unitCost} is null when the product has no cost yet.
 */
public record SaleLine(
        Long orderId,
        LocalDate day,
        Long customerId,
        String customerName,
        Long sellerId,
        String sellerName,
        Long productId,
        String productName,
        String sku,
        Long categoryId,
        String categoryName,
        int quantity,
        BigDecimal revenue,
        BigDecimal unitCost
) {
    public boolean costKnown() {
        return unitCost != null;
    }

    public BigDecimal cost() {
        return unitCost == null ? BigDecimal.ZERO : unitCost.multiply(BigDecimal.valueOf(quantity));
    }
}
