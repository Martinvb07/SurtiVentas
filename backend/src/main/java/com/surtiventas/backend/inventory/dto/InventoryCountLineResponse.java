package com.surtiventas.backend.inventory.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** {@code expected}, {@code difference} and {@code differenceValue} are null in a blind count. */
public record InventoryCountLineResponse(
        Long productId,
        String sku,
        String barcode,
        String productName,
        String categoryName,
        Integer expected,
        Integer counted,
        Integer difference,
        BigDecimal unitPrice,
        BigDecimal differenceValue,
        Instant countedAt
) {
}
