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
        /** What this store pays: its special price when it has one. */
        BigDecimal price,
        /** The general list price (higher than price when the store has a special one). */
        BigDecimal listPrice,
        /** Volume promotion for this product, e.g. "−10% desde 12 und" (null = none). */
        String promo,
        boolean available,
        /** Units of this product the store bought in its recent orders (0 = never). */
        long usualQuantity
) {
}
