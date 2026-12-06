package com.surtiventas.backend.replenishment.dto;

import java.math.BigDecimal;

/** A draft purchase order created from the replenishment suggestions. */
public record GeneratedPurchaseOrder(
        Long id,
        String orderNumber,
        String supplierName,
        int units,
        int lines,
        BigDecimal total
) {
}
