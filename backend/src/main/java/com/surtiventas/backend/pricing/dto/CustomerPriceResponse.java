package com.surtiventas.backend.pricing.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record CustomerPriceResponse(
        Long productId,
        String sku,
        String productName,
        String unit,
        BigDecimal listPrice,
        BigDecimal price,
        /** How far below (positive) or above (negative) the list price, in %. */
        BigDecimal discountPercent,
        Instant updatedAt) {
}
