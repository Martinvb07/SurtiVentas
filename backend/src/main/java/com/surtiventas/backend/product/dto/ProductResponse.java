package com.surtiventas.backend.product.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record ProductResponse(
        Long id,
        String sku,
        String barcode,
        String name,
        String description,
        CategoryResponse category,
        UnitOfMeasureResponse unitOfMeasure,
        BigDecimal price,
        /** Only sent to administrators. */
        BigDecimal cost,
        Integer stock,
        Integer minStock,
        boolean lowStock,
        boolean batchTracked,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {
}
