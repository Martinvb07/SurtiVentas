package com.surtiventas.backend.portal.dto;

import java.math.BigDecimal;

/**
 * A product as a store sees it in the catalog: price and whether it is
 * available, but never the exact warehouse stock.
 */
public record CatalogProductResponse(
        Long id,
        String sku,
        String name,
        String description,
        Long categoryId,
        String categoryName,
        String unit,
        BigDecimal price,
        boolean available,
        /** Units of this product the store bought in its recent orders (0 = never). */
        long usualQuantity
) {
}
